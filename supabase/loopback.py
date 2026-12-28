"""Loopback-only runtime for private previews and integration tests.
The web gateway never reaches a remote URL. Auth and PostgREST are supplied
separately by the operator. Each test database lives in a disposable directory.
"""

import contextlib
import hashlib
import http.client
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import secrets
import socket
import subprocess
import tempfile
import threading
import time
from urllib.parse import urlencode

repo = Path(__file__).resolve().parents[1]
pg_dir = Path(os.environ.get("PG17_BIN", "/opt/homebrew/opt/postgresql@17/bin")).resolve()
loop = "127.0.0.1"


def check(bin_dir, ports):
    if os.geteuid() == 0:
        raise SystemExit("Use an unprivileged user.")
    if not (bin_dir / "migrations").is_dir() or not all(
        os.access(bin_dir / file, os.X_OK) for file in ("auth", "postgrest")
    ):
        raise SystemExit("Missing Auth, migrations/ or PostgREST. See supabase/README.md.")
    if not (pg_dir / "initdb").is_file():
        raise SystemExit("Install PostgreSQL 17 and set PG17_BIN.")
    for number in ports:
        with socket.socket() as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            s.bind((loop, number))
            s.listen()


def status(port, path):
    with contextlib.closing(http.client.HTTPConnection(loop, port, timeout=2)) as client:
        client.request("GET", path)
        with client.getresponse() as response:
            response.read()
            return response.status


def stop(proc):
    if proc.poll() is not None:
        return
    proc.terminate()
    try:
        proc.wait(8)
    except subprocess.TimeoutExpired:
        proc.kill()
        proc.wait()


def serve(stack, cmd, directory, env, port, path, log, timeout=25):
    proc = subprocess.Popen(cmd, cwd=directory, env=env, stderr=log, stdout=log, stdin=subprocess.DEVNULL)
    stack.callback(stop, proc)
    started = time.monotonic()
    while time.monotonic() - started < timeout and proc.poll() is None:
        try:
            expected = (200,) if port in (4783, 4789) else (200, 401, 404)
            if status(port, path) in expected:
                return proc
        except OSError:
            pass
        time.sleep(0.1)
    raise RuntimeError("Could not start " + str(cmd[0]) + " on " + str(port))


# Keep the gateway deliberately small. No directory listing, email links or generic proxy.
class Gateway(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def cors(self):
        self.send_header("Access-Control-Allow-Origin", self.origin)
        self.send_header(
            "Access-Control-Allow-Headers",
            "authorization,apikey,x-client-info,x-supabase-api-version,content-type,prefer,content-profile,accept-profile",
        )
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Connection", "close")

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors()
        self.end_headers()

    def do_POST(self):
        self.do_GET()

    def do_GET(self):
        if (
            self.headers.get("Origin", self.origin) != self.origin
            or self.headers.get("apikey") != self.public_key
        ):
            self.send_error(403)
            return
        prefix = self.path.split("?")[0]
        if prefix in ("/auth/v1/signup", "/auth/v1/token", "/auth/v1/user", "/auth/v1/logout"):
            port = self.auth_port
            path = self.path[len("/auth/v1") :]
        elif prefix in ("/rest/v1/rpc/tracker_v1", "/rest/v1/rpc/purrgress_templates") or (
            self.sandbox and prefix == "/rest/v1/rpc/tracker_sandbox_tier"
        ):
            port = self.rest_port
            path = self.path[len("/rest/v1") :]
        else:
            self.send_error(404)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_error(400)
            return
        if size < 0 or size > 3 * 1024 * 1024:
            self.send_error(413)
            return
        data = self.rfile.read(size) if size else None
        headers = {
            k: v
            for k, v in self.headers.items()
            if k.lower()
            in (
                "accept",
                "authorization",
                "content-type",
                "x-supabase-api-version",
                "prefer",
                "content-profile",
                "accept-profile",
            )
        }
        if self.headers.get("Authorization") == "Bearer " + self.public_key:
            headers = {k: v for k, v in headers.items() if k.lower() != "authorization"}
        with contextlib.closing(http.client.HTTPConnection(loop, port, timeout=20)) as client:
            client.request(self.command, path, body=data, headers=headers)
            with client.getresponse() as result:
                out = result.read()
                # A tab reload can abort the response after PostgREST finishes.
                # Do not retry a write or print a traceback for a closed client.
                with contextlib.suppress(BrokenPipeError, ConnectionResetError):
                    self.send_response(result.status)
                    self.send_header("Content-Type", result.getheader("Content-Type", "application/json"))
                    self.send_header("Content-Length", str(len(out)))
                    self.cors()
                    self.end_headers()
                    self.wfile.write(out)


def runtime_base():
    # Keep the preview socket out of /tmp. A cleanup there can disconnect
    # PostgREST while the project database is still running. The whole
    # socket path must also fit a Unix-domain address on macOS.
    for base in (repo / ".local", Path(tempfile.gettempdir()), Path("/tmp")):
        if "'" in str(base) or len(os.fsencode(base / "pt-12345678/s/.s.PGSQL.55432")) >= 104:
            continue
        base.mkdir(mode=0o700, parents=True, exist_ok=True)
        return base
    raise RuntimeError("No suitable directory for the PostgreSQL socket.")


@contextlib.contextmanager
def backend(bin_dir, *, sandbox=False, persistent=None):
    os.umask(0o077)
    auth_port, rest_port, web_port, app_port = (
        (4790, 4791, 4792, 4783) if sandbox else (4786, 4787, 4788, 4789)
    )
    check(bin_dir, [auth_port, rest_port, web_port] + ([] if sandbox else [app_port]))
    origin = f"http://{loop}:{app_port}"
    gateway = f"http://{loop}:{web_port}"
    public_key = "sb_publishable_progress_tracker_" + (
        "local_sandbox" if sandbox else "disposable_integration_test"
    )
    if persistent and not sandbox:
        raise ValueError("The test stack is disposable")
    with tempfile.TemporaryDirectory(
        prefix="pt-", dir=runtime_base()
    ) as temp, contextlib.ExitStack() as stack:
        root = Path(temp)
        storage = persistent or root
        if persistent:
            storage.mkdir(parents=True, exist_ok=True, mode=0o700)
            if (
                storage.is_symlink()
                or storage.stat().st_uid != os.getuid()
                or storage.stat().st_mode & 0o077
            ):
                raise SystemExit("Expected a private local sandbox directory.")
        data = storage / "pg"
        sock = root / "s"
        sock.mkdir()
        env = {
            "HOME": temp,
            "LANG": "C",
            "LC_ALL": "C",
            "TMPDIR": temp,
            "PATH": str(pg_dir) + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin",
        }
        log = stack.enter_context(open(root / "services.log", "wb"))

        def pg(*cmd, **kwargs):
            return subprocess.run(
                [str(pg_dir / cmd[0]), *map(str, cmd[1:])],
                env=env,
                check=True,
                stdout=log,
                stderr=log,
                **kwargs,
            )

        def sql(stmt):
            pg(
                "psql",
                "-X",
                "-U",
                "postgres",
                "-h",
                sock,
                "-p",
                "55432",
                "-d",
                "postgres",
                "-v",
                "ON_ERROR_STOP=1",
                "-q",
                input=stmt.encode(),
            )

        files = sorted((repo / "supabase/migrations").glob("*.sql"))
        # The original preview file is part of historical upgrade hashes.
        # Apply current hosted quotas only after the extended plan schema.
        quota_release = "20261228000600_included.sql"
        def extras(chain):
            if not sandbox:
                return []
            tiers = [repo / "supabase/preview/tiers.sql"]
            if any(script.name == quota_release for script in chain):
                tiers.append(repo / "supabase/hosted/quotas.sql")
            return tiers
        chain = files
        files = chain + extras(chain)
        signature = hashlib.sha256(b"\0".join(f.read_bytes() for f in files)).hexdigest()
        # Authorized upgrades are exact prefixes of this project's migration
        # chain, plus the sandbox's own tier setup. Never infer a version from
        # filenames in a user's database directory.
        upgrades = {}
        if sandbox:
            for count in range(2, len(chain)):
                prior = chain[:count] + extras(chain[:count])
                prior_hash = hashlib.sha256(b"\0".join(f.read_bytes() for f in prior)).hexdigest()
                upgrades[prior_hash] = chain[count:]
        fresh = not data.exists()
        pending_migrations = []
        marker = storage / "schema"
        key = storage / "auth-secret"
        if fresh:
            secret = secrets.token_hex(44)
            key.write_text(secret)
        else:
            if marker.is_file() and marker.read_text() in upgrades:
                pending_migrations = upgrades[marker.read_text()]
            elif not marker.exists() or marker.read_text() != signature:
                raise SystemExit("Unknown database version. The existing sandbox was left unchanged.")
            secret = key.read_text().strip()
            if data.is_symlink() or len(secret) != 88:
                raise SystemExit("Invalid sandbox directory")
        try:
            if fresh:
                pg(
                    "initdb",
                    "-D",
                    data,
                    "-U",
                    "postgres",
                    "--auth-local=trust",
                    "--auth-host=reject",
                    "--no-locale",
                    "-E",
                    "UTF8",
                )
            pg(
                "pg_ctl",
                "-D",
                data,
                "-l",
                root / "pg.log",
                "-o",
                f"-c listen_addresses='' -c unix_socket_directories='{sock}' -c port=55432",
                "-w",
                "start",
            )
            stack.callback(pg, "pg_ctl", "-D", data, "-m", "fast", "-w", "stop")
            if fresh:
                sql(
                    """create role anon nologin;create role authenticated nologin; create role authenticator login noinherit;
                   grant anon,authenticated to authenticator;
                   create role supabase_auth_admin login;
                   create schema auth authorization supabase_auth_admin;
                   alter role supabase_auth_admin set search_path='auth';
                   grant usage on schema auth to authenticated,anon;
                   create extension if not exists pgcrypto;"""
                )

            def url(user):
                return (
                    "postgres://"
                    + user
                    + "@/postgres?"
                    + urlencode(dict(host=str(sock), port=55432, sslmode="disable"))
                )

            auth = dict(
                env,
                PORT=str(auth_port),
                GOTRUE_API_PORT=str(auth_port),
                GOTRUE_API_HOST=loop,
                API_EXTERNAL_URL=gateway + "/auth/v1",
                GOTRUE_SITE_URL=origin,
                GOTRUE_EXTERNAL_EMAIL_ENABLED="true",
                GOTRUE_MAILER_AUTOCONFIRM="true",
                GOTRUE_SMTP_HOST=loop,
                GOTRUE_SMTP_PORT="9",
                GOTRUE_DB_DRIVER="postgres",
                DB_NAMESPACE="auth",
                GOTRUE_DB_NAMESPACE="auth",
                DATABASE_URL=url("supabase_auth_admin"),
                GOTRUE_JWT_SECRET=secret,
                GOTRUE_JWT_AUD="authenticated",
                GOTRUE_JWT_DEFAULT_GROUP_NAME="authenticated",
                GOTRUE_DISABLE_SIGNUP="false",
                GOTRUE_LOG_LEVEL="warn",
            )
            serve(stack, [str(bin_dir / "auth")], bin_dir, auth, auth_port, "/health", log)
            if fresh:
                for file in files:
                    prefix = (
                        "set tracker.preview='local';\n" if sandbox and file.name == "tiers.sql" else ""
                    )
                    sql(prefix + file.read_text())
            elif pending_migrations:
                # Only a known release signature may take this path. User data and
                # auth are never reinitialized, even if the upgrade fails.
                stamp = storage / f"before-{pending_migrations[-1].name.split('_')[0]}.dump"
                if not stamp.exists():
                    with tempfile.NamedTemporaryFile(dir=storage, prefix="backup-", delete=False) as temp:
                        backup = Path(temp.name)
                    try:
                        pg("pg_dump", "-Fc", "-U", "postgres", "-h", sock, "-p", "55432",
                           "-d", "postgres", "-f", backup)
                        pg("pg_restore", "--list", backup)
                        backup.replace(stamp)
                    finally:
                        backup.unlink(missing_ok=True)
                # Recording the applied hash inside the same transaction makes
                # a power loss before the local marker replacement recoverable.
                parts = []
                updates = list(pending_migrations)
                if any(script.name == quota_release for script in updates):
                    updates.append(repo / "supabase/hosted/quotas.sql")
                for script in updates:
                    migration = script.read_text().strip()
                    _, separator, body = migration.partition("\nbegin;")
                    if not separator or not body.endswith("commit;"):
                        raise SystemExit("Expected a transactional migration.")
                    parts.append(body[:-7])
                migration = "begin;\n" + "\n".join(parts)
                sql(f"""create table if not exists tracker_internal.local_upgrade_log(signature text primary key);
                    revoke all on tracker_internal.local_upgrade_log from public,anon,authenticated;
                    alter table tracker_internal.local_upgrade_log enable row level security;
                    select exists(select from tracker_internal.local_upgrade_log where signature='{signature}') upgraded
                    \\gset
                    \\if :upgraded
                    \\else
                    {migration}
                    insert into tracker_internal.local_upgrade_log values('{signature}');
                    commit;
                    \\endif
                    """)
            if fresh or pending_migrations:
                temporary_marker = marker.with_suffix(".new")
                temporary_marker.write_text(signature)
                temporary_marker.replace(marker)
            if not sandbox:
                planner_proof = secrets.token_hex(32)
                proof_hash = hashlib.sha256(planner_proof.encode()).hexdigest()
                sql(f"""insert into tracker_internal.ai_control(proof_hash,daily_attempt_limit)
                values(decode('{proof_hash}','hex'),40);
                update tracker_internal.subscription_plans set monthly_ai_limit=2 where code='free';""")
            rest = dict(
                env,
                PGRST_DB_URI=url("authenticator"),
                PGRST_DB_ANON_ROLE="anon",
                PGRST_JWT_SECRET=secret,
                PGRST_DB_SCHEMAS="public",
                PGRST_SERVER_HOST=loop,
                PGRST_SERVER_PORT=str(rest_port),
                PGRST_LOG_LEVEL="crit",
            )
            serve(stack, [str(bin_dir / "postgrest")], bin_dir, rest, rest_port, "/", log)
            handler = type(
                "LocalGateway",
                (Gateway,),
                dict(
                    origin=origin,
                    public_key=public_key,
                    auth_port=auth_port,
                    rest_port=rest_port,
                    sandbox=sandbox,
                ),
            )
            server = ThreadingHTTPServer((loop, web_port), handler)
            stack.callback(server.server_close)
            threading.Thread(target=server.serve_forever, daemon=True).start()
            stack.callback(server.shutdown)
            values = dict(
                NEXT_PUBLIC_SUPABASE_URL=gateway,
                NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=public_key,
                TRACKER_ORIGIN=origin,
                NEXT_TELEMETRY_DISABLED="1",
            )
            if sandbox:
                # Build and run the actual local adapter. Never install the paid API simulator here.
                values.update(
                    NEXT_PUBLIC_TRACKER_SANDBOX="1",
                    TRACKER_LOCAL_AI="apple",
                    TRACKER_LOCAL_MCP="1",
                    TRACKER_PLANNER_PROOF="",
                    TRACKER_PLATFORM_MODEL="",
                    TRACKER_PLATFORM_OPENAI_KEY="",
                )
            else:
                values.update(
                    TRACKER_QA="1",
                    TRACKER_PLANNER_PROOF=planner_proof,
                    TRACKER_PLATFORM_MODEL="fixture",
                    TRACKER_PLATFORM_OPENAI_KEY="sk-" + "z" * 32,
                    TRACKER_LOCAL_AI="off",
                    TRACKER_LOCAL_MCP="off",
                )
            print("Auth and REST on loopback. PostgreSQL on a private socket.", flush=True)
            yield root, env, values, stack, log
        except Exception:
            if not sandbox:
                log.flush()
                lines = (
                    (root / "services.log")
                    .read_text(errors="replace")
                    .replace(secret, "[redacted]")
                    .replace(locals().get("planner_proof", "<unset>"), "[redacted]")
                    .splitlines()
                )
                print("\n".join(l[:260] for l in lines[-6:]))
            raise
