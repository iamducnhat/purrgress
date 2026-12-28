"""Disposable integration stack. See supabase/README.md."""

import argparse
import pathlib
import shutil
import subprocess
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from loopback import backend, repo, serve, loop

parser = argparse.ArgumentParser()
parser.add_argument(
    "binaries", type=pathlib.Path, nargs="?", default=repo / ".local" / "supabase-bin",
    help="Private directory containing auth, migrations/ and postgrest"
)
parser.add_argument(
    "--browser", action="store_true", help="Keep running with the local QA site until stopped"
)
args = parser.parse_args()
bin_dir = args.binaries.resolve()


def run():
    with backend(bin_dir) as (root, env, values, stack, log):
        client = dict(env, **values)
        origin = values["TRACKER_ORIGIN"]
        if (repo / "supabase/tests/session.mjs").exists():
            subprocess.run(
                ["node", "--experimental-strip-types", "supabase/tests/session.mjs"],
                env=client,
                cwd=repo,
                check=True,
            )
        if args.browser:
            site = root / "site"
            site.mkdir()
            for folder in ("app", "brand", "components", "contracts", "lib", "public", "web", "docs/ai"):
                shutil.copytree(repo / folder, site / folder)
            for file in (
                "package.json",
                "package-lock.json",
                "tsconfig.json",
                "next.config.ts",
                "postcss.config.mjs",
            ):
                shutil.copy2(repo / file, site / file)
            # Replace transport only in the disposable copy. Never trust a URL
            # from the browser or a test flag in the live build.
            route = site / "app/api/platform-plan/route.ts"
            original = route.read_text()
            import_line = "import {simulated} from './simulator.mjs'\n"
            import re

            patched, count = re.subn(
                r"(apiKey:\s*process\.env\.TRACKER_PLATFORM_OPENAI_KEY[^\n]+\n\s*\})\)",
                r"\1,simulated)",
                original,
            )
            if count != 1:
                raise RuntimeError("QA transport was not installed")
            route.write_text(import_line + patched)
            shutil.copy2(repo / "supabase/tests/planner-simulator.mjs", route.parent / "simulator.mjs")
            (site / "node_modules").symlink_to(repo / "node_modules", target_is_directory=True)
            # An on-demand dev compilation can reload other clients in the middle
            # of review. Exercise a build just like the one served to users.
            (route.parent / "simulator.d.mts").write_text("export const simulated: typeof fetch\n")
            client["NEXT_TELEMETRY_DISABLED"] = "1"
            next_cli = str(repo / "node_modules/.bin/next")
            subprocess.run(
                [next_cli, "build", "--webpack"],
                cwd=site,
                env=client,
                check=True,
            )
            serve(
                stack,
                [next_cli, "start", "-p", "4789", "-H", loop],
                site,
                client,
                4789,
                "/",
                log,
                90,
            )
            print("QA site on " + origin, flush=True)
            input("Press Enter to stop the stack.\n")


if __name__ == "__main__":
    try:
        run()
    except KeyboardInterrupt:
        pass
