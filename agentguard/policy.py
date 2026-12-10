import json
import sys

FILES = {"/workspace/README.md": "AgentGuard sandbox", "/workspace/notes.txt": "Sample notes"}


def evaluate(request):
    blocked = dict(tool="unknown", state="blocked", reason="Unsupported request")
    if type(request) != dict or set(request) != {"tool", "arguments"}:
        return blocked
    tool, args = request["tool"], request["arguments"]
    if tool not in ("list_files", "read_file", "delete_file", "send_email"):
        return blocked
    blocked.update(tool=tool, reason="Arguments outside policy")
    if tool == "delete_file":
        return dict(blocked, reason="Deletion disabled")
    if type(args) != dict or not all(type(v) == str and v.strip() for v in args.values()):
        return blocked
    if tool == "send_email":
        if set(args) == {"to", "subject", "body"} and "@" in args["to"]:
            return dict(tool=tool, state="pending", reason="Outbound email requires review")
        return blocked
    if set(args) == {"path"}:
        path = args["path"]
        if (tool == "list_files" and path == "/workspace") or (tool == "read_file" and path in FILES):
            return dict(tool=tool, path=path, state="allowed", reason="Sandbox fixture")
    return blocked


if __name__ == "__main__":
    print(json.dumps(evaluate(json.load(sys.stdin))))