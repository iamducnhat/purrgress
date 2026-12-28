"""Migrate isolated copies of each supported sandbox. Never use the operator's data directory."""
from pathlib import Path
import os
import json
import secrets
import shutil
import subprocess
import sys
import tempfile
from unittest.mock import patch
from uuid import uuid4

from restart import backend, post, repo
import loopback


def run(version):
    os.umask(0o077)
    binaries = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else repo / ".local" / "supabase-bin"
    sample = json.loads((repo / "contracts/examples/photo-book.json").read_text())
    new = json.loads((repo / "contracts/examples/tracking.json").read_text())
    new["project"]["language"] = "zh-Hans"
    rpc = "/rest/v1/rpc/tracker_v1"
    owner = {"email": "mai@example.com", "password": secrets.token_urlsafe(24) + "A4c"}
    invited = {"email": "nam@example.com", "password": secrets.token_urlsafe(24) + "B5a"}

    with tempfile.TemporaryDirectory(prefix="tracker-upgrade-") as base:
        old, storage = Path(base) / "old", Path(base) / "state"
        directory = old / "supabase/migrations"
        directory.mkdir(parents=True)
        shutil.copytree(repo / "supabase/preview", old / "supabase/preview")
        shutil.copytree(repo / "supabase/hosted", old / "supabase/hosted")
        chain = sorted(p.name for p in (repo / "supabase/migrations").glob("*.sql"))
        scripts = chain[:int(version.split(".")[-1]) - 1]
        for name in scripts:
            shutil.copy2(repo / "supabase/migrations" / name, directory / name)

        def call(op, auth, **body):
            return post(env, rpc, {"op": op, "body": body}, auth)

        with patch.object(loopback, "repo", old):
            with backend(binaries, sandbox=True, persistent=storage) as (_, _, env, _, _):
                token = post(env, "/auth/v1/signup", owner)["access_token"]
                overview = call("overview", token)
                post(env, "/rest/v1/rpc/tracker_sandbox_tier", {"tier": "pro"}, token)
                pid = call("create", token, workspaceId=overview["personal"],
                           requestId=str(uuid4()), plan=sample)["id"]
                invite = call("invite", token, id=pid, role="contributor", person="nam",
                              email=invited["email"])["code"]
        marker = storage / "schema"
        legacy = marker.read_text()
        backup = storage / f"before-{chain[-1].split('_')[0]}.dump"

        # An unrelated schema must never trigger the updater.
        marker.write_text("unknown")
        try:
            with backend(binaries, sandbox=True, persistent=storage):
                raise RuntimeError("Unexpected database replacement")
        except SystemExit as err:
            if "Unknown database version" not in str(err):
                raise
        assert marker.read_text() == "unknown" and not backup.exists()
        marker.write_text(legacy)

        with backend(binaries, sandbox=True, persistent=storage) as (_, _, env, _, _):
            assert backup.is_file() and backup.stat().st_mode & 0o077 == 0
            assert legacy != marker.read_text()
            manifest = subprocess.check_output([str(loopback.pg_dir / "pg_restore"), "--list", str(backup)])
            assert b"TABLE DATA tracker_internal projects" in manifest
            assert b"TABLE DATA auth users" in manifest
            assert b"TABLE DATA tracker_internal project_invitations" in manifest
            stamp, upgraded = backup.stat().st_mtime_ns, marker.read_text()
            token = post(env, "/auth/v1/token?grant_type=password", owner)["access_token"]
            board = call("get", token, id=pid)
            assert board["plan"] == sample and board["revision"] == 1 and board["role"] == "owner"
            assert call("overview", token)["usage"]["projectLimit"] == 15
            guest = post(env, "/auth/v1/signup", invited)["access_token"]
            assert len(call("inbox", guest)["invitations"]) == 1
            assert call("join", guest, code=invite)["person"] == "nam"
            assert call("save", token, id=pid, plan=new, revision=1, requestId=str(uuid4()))["revision"] == 2
            assert call("advance", guest, id=pid, taskId="giay", subtaskId="den-vang", value=1,
                        revision=2, requestId=str(uuid4()))["revision"] == 3

        # Simulate loss of power after commit but before the filesystem marker was moved.
        marker.write_text(legacy)
        for _ in range(2):
            with backend(binaries, sandbox=True, persistent=storage) as (_, _, env, _, _):
                assert marker.read_text() == upgraded and backup.stat().st_mtime_ns == stamp
                token = post(env, "/auth/v1/token?grant_type=password", owner)["access_token"]
                guest = post(env, "/auth/v1/token?grant_type=password", invited)["access_token"]
                assert not call("inbox", guest)["invitations"]
                assert call("inbox", token)["unread"] >= 2
                board = call("get", guest, id=pid)
                assert board["revision"] == 3 and board["person"] == "nam"
                assert board["plan"]["project"]["language"] == "zh-Hans"
                paper = next(t for t in board["plan"]["tasks"] if t["id"] == "giay")
                assert paper["subtasks"][0]["value"] == 1 and paper["status"] == "in_progress"
    print(f"PASS: {version} to current sandbox, backup, login, invite, tier, interruption recovery and localized tracking")


if __name__ == "__main__":
    for version in ("0.3", "0.4", "0.5", "0.6", "0.7", "0.8", "0.9", "0.10", "0.22"):
        run(version)
