"""Create and reopen one fake project using a private temporary sandbox directory."""

import contextlib
import http.client
import json
import os
from pathlib import Path
import secrets
import sys
import tempfile
from uuid import uuid4

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from loopback import backend, loop, repo  # noqa: E402


def post(settings, route, body, access=None):
    key = settings["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]
    headers = {"apikey": key, "Content-Type": "application/json", "Origin": settings["TRACKER_ORIGIN"]}
    if access:
        headers["Authorization"] = "Bearer " + access
    with contextlib.closing(http.client.HTTPConnection(loop, 4792, timeout=12)) as client:
        client.request("POST", route, body=json.dumps(body).encode(), headers=headers)
        with client.getresponse() as response:
            if not 200 <= response.status < 300:
                raise RuntimeError(f"{route} returned HTTP {response.status}")
            return json.loads(response.read())


def run():
    os.umask(0o077)
    binaries = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else repo / ".local" / "supabase-bin"
    sample = json.loads((repo / "contracts/examples/solo.json").read_text())
    credentials = {"email": "restart-test@example.com", "password": secrets.token_urlsafe(27) + "aA2"}
    rpc = "/rest/v1/rpc/tracker_v1"

    with tempfile.TemporaryDirectory(prefix="tracker-restart-") as base:
        storage = Path(base) / "team"
        with backend(binaries, sandbox=True, persistent=storage) as (_, _, env, _, _):
            token = post(env, "/auth/v1/signup", credentials)["access_token"]
            overview = post(env, rpc, {"op": "overview"}, token)
            post(env, "/rest/v1/rpc/tracker_sandbox_tier", {"tier": "pro"}, token)
            project = post(
                env, rpc,
                {"op": "create", "body": {
                    "workspaceId": overview["personal"], "requestId": str(uuid4()), "plan": sample,
                }}, token,
            )
        with backend(binaries, sandbox=True, persistent=storage) as (_, _, env, _, _):
            token = post(env, "/auth/v1/token?grant_type=password", credentials)["access_token"]
            board = post(env, rpc, {"op": "get", "body": {"id": project["id"]}}, token)
            overview = post(env, rpc, {"op": "overview"}, token)
            if board["plan"] != sample or board["role"] != "owner" or board["revision"] != 1:
                raise RuntimeError("The project changed after the restart")
            if len(overview["projects"]) != 1 or overview["usage"]["projectLimit"] != 15:
                raise RuntimeError("Unexpected account status after the restart")
    print("PASS: local restart preserves login, owner, board, revision and trial plan")


if __name__ == "__main__":
    run()
