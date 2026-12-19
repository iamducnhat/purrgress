"""Run the real local team preview. Never configure a paid model or SMTP transport."""

import argparse
import os
from pathlib import Path
import signal
import socket
import subprocess
import sys
from loopback import backend, repo, loop, serve


def run():
    parser = argparse.ArgumentParser()
    parser.add_argument("binaries", type=Path, nargs="?", default=repo / ".local" / "supabase-bin")
    parser.add_argument(
        "--ephemeral", action="store_true", help="Start without keeping the test database"
    )
    parser.add_argument(
        "--services", action="store_true", help="Only run local Auth, REST, DB and gateway"
    )
    parser.add_argument("--reuse", action="store_true", help="Reuse a build made with npm run sandbox")
    args = parser.parse_args()

    def end(signum, frame):
        raise KeyboardInterrupt()

    signal.signal(signal.SIGTERM, end)
    signal.signal(signal.SIGHUP, end)
    storage = None if args.ephemeral else repo / ".local" / "team-preview"
    with backend(args.binaries.resolve(), sandbox=True, persistent=storage) as (
        _,
        _,
        settings,
        stack,
        log,
    ):
        if not args.services:
            with socket.socket() as probe:
                probe.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
                probe.bind((loop, 4783))
            env = {
                k: v
                for k, v in os.environ.items()
                if not k.startswith(("TRACKER_", "NEXT_PUBLIC_SUPABASE_", "SUPABASE_"))
            }
            env.update(settings)

            def command(*args):
                subprocess.run(args, cwd=repo, env=env, check=True)

            build = repo / ".next/BUILD_ID"
            stamp = repo / ".local" / "sandbox-build"
            if args.reuse:
                if not stamp.exists() or not build.exists() or build.read_text() != stamp.read_text():
                    raise SystemExit("Run npm run sandbox once without --reuse to create a local build.")
            else:
                if not (repo / "node_modules/.bin/next").is_file():
                    command("npm", "ci", "--ignore-scripts")
                if sys.platform == "darwin":
                    try:
                        command("sh", "scripts/prepare-apple.sh")
                    except subprocess.CalledProcessError:
                        print("On-device planning unavailable. Manual, JSON and MCP flows are enabled.")
                command("npm", "run", "build")
                stamp.parent.mkdir(mode=0o700, exist_ok=True)
                stamp.write_text(build.read_text())
            site = serve(
                stack,
                [str(repo / "node_modules/.bin/next"), "start", "-H", loop, "-p", "4783"],
                repo,
                env,
                4783,
                "/",
                log,
                50,
            )
            print(
                "Purrgress · "
                + settings["TRACKER_ORIGIN"]
                + " · local @example.com accounts only.",
                flush=True,
            )
        print("Ctrl+C stops the local preview.", flush=True)
        if args.services:
            signal.pause()
        elif site.wait() != 0:
            raise SystemExit("Preview server stopped unexpectedly.")


if __name__ == "__main__":
    try:
        run()
    except KeyboardInterrupt:
        pass
