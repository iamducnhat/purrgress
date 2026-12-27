"""Local reference validator for Project Plan 1.0 / 1.1 / 1.2 / 1.3 / 1.4. No network or writes."""
import argparse
import json
import re
import sys
from datetime import date
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

MAX_BYTES = 2 * 1024 * 1024
MAX_DEPTH = 32
SCHEMA = json.loads(Path(__file__).with_name("project-plan.v1.schema.json").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(SCHEMA)
VALIDATOR = Draft202012Validator(SCHEMA, format_checker=FormatChecker())
EXTENDED = json.loads(Path(__file__).with_name("project-plan.v1.1.schema.json").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(EXTENDED)
EXTENDED_VALIDATOR = Draft202012Validator(EXTENDED, format_checker=FormatChecker())
WORKFLOW = json.loads(Path(__file__).with_name("project-plan.v1.2.schema.json").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(WORKFLOW)
WORKFLOW_VALIDATOR = Draft202012Validator(WORKFLOW, format_checker=FormatChecker())
SCORED = json.loads(Path(__file__).with_name("project-plan.v1.3.schema.json").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(SCORED)
SCORED_VALIDATOR = Draft202012Validator(SCORED, format_checker=FormatChecker())
BRANCHING = json.loads(Path(__file__).with_name("project-plan.v1.4.schema.json").read_text(encoding="utf-8"))
Draft202012Validator.check_schema(BRANCHING)
BRANCHING_VALIDATOR = Draft202012Validator(BRANCHING, format_checker=FormatChecker())
ID = re.compile(r"[a-z][a-z0-9_-]{0,63}", re.ASCII)
ZONES = frozenset(json.loads((Path(__file__).resolve().parents[1] / "lib/timezones.v1.json").read_text(encoding="utf-8")))


def pointer(parts):
    return "".join("/" + str(p).replace("~", "~0").replace("/", "~1") for p in parts)


class InvalidJSON(ValueError):
    def __init__(self, code, path, message):
        super().__init__(message)
        self.issue = {"code": code, "path": path, "message": message, "severity": "error"}


class ObjectPairs(list):
    pass


def decode(raw):
    if len(raw) > MAX_BYTES:
        raise InvalidJSON("size_limit", "", "Tệp vượt quá 2 MiB.")
    try:
        text = raw.decode("utf-8")
        # Bound nesting before invoking the recursive JSON decoder. Brackets in
        # quoted strings, including escaped quotes, do not affect depth.
        depth = 0
        quoted = escaped = False
        for char in text:
            if quoted:
                if escaped:
                    escaped = False
                elif char == "\\":
                    escaped = True
                elif char == '"':
                    quoted = False
            elif char == '"':
                quoted = True
            elif char in "[{":
                depth += 1
                if depth > MAX_DEPTH:
                    raise InvalidJSON("nesting_limit", "", "JSON lồng quá 32 cấp.")
            elif char in "]}":
                depth -= 1
        def reject_constant(value):
            raise ValueError("Giá trị số không thuộc JSON.")
        parsed = json.loads(text, object_pairs_hook=ObjectPairs, parse_constant=reject_constant)
        def check_text(value, path, *, key=False):
            if "\x00" in value or any(0xD800 <= ord(c) <= 0xDFFF for c in value):
                raise InvalidJSON("invalid_unicode", pointer(path), "Văn bản chứa NUL hoặc Unicode không hợp lệ.")
            if not key and not value.strip():
                raise InvalidJSON("blank_string", pointer(path), "Trường văn bản bắt buộc không được chỉ chứa khoảng trắng.")
        def unpack(value, path):
            if isinstance(value, ObjectPairs):
                obj = {}
                for key, item in value:
                    check_text(key, path, key=True)
                    if key in obj:
                        raise InvalidJSON("duplicate_key", pointer(path + [key]), "Khóa JSON bị lặp.")
                    obj[key] = unpack(item, path + [key])
                return obj
            if isinstance(value, list):
                return [unpack(item, path + [i]) for i, item in enumerate(value)]
            if isinstance(value, str):
                check_text(value, path)
            return value
        return unpack(parsed, [])
    except InvalidJSON:
        raise
    except (UnicodeError, ValueError, RecursionError) as exc:
        raise InvalidJSON("invalid_json", "", "JSON UTF-8 không hợp lệ hoặc lồng quá sâu.") from exc


def completed(part):
    return part["value"] > 0 if part["kind"] == "choice" else part["value"] == part["steps"]


def skipped_nodes(flow, items):
    nodes = {n["id"]: n for n in flow.get("nodes", [])}
    values = {p["id"]: p["value"] for p in items}
    skipped = set()
    for _ in nodes:
        count = len(skipped)
        for key, node in nodes.items():
            condition = node.get("when")
            if condition and condition["step"] in nodes:
                trigger = condition["step"]
                result = values.get(nodes[trigger]["partIds"][0], 0)
                if trigger in skipped or (result and result != condition["answer"]):
                    skipped.add(key)
        if len(skipped) == count:
            break
    return skipped


def workflow_issue(flow, items):
    chains = {chain["id"] for chain in flow["chains"]}
    nodes = {node["id"]: node for node in flow["nodes"]}
    parts = {part["id"]: part for part in items}
    if len(chains) != len(flow["chains"]) or len(nodes) != len(flow["nodes"]) or len(parts) != len(items):
        return "workflow_duplicate"
    if {n["chainId"] for n in nodes.values()} != chains:
        return "workflow_chain"
    tail, graph, owned, complete, started = {}, {}, set(), set(), set()
    for key, node in nodes.items():
        deps = set(node["dependsOn"])
        if "when" in node:
            decision = node["when"]["step"]
            source = nodes.get(decision, {}).get("partIds", [])
            if len(source) != 1 or parts.get(source[0], {}).get("kind") != "choice":
                return "workflow_choice"
            deps.add(decision)
        if deps - set(nodes):
            return "workflow_reference"
        if node["chainId"] in tail:
            deps.add(tail[node["chainId"]])
        tail[node["chainId"]] = key
        graph[key] = deps
        group = node["partIds"]
        if owned.intersection(group) or not all(k in parts for k in group):
            return "workflow_part"
        owned.update(group)
        if all(completed(parts[k]) for k in group):
            complete.add(key)
        if any(parts[k]["value"] for k in group):
            started.add(key)
    skipped = skipped_nodes(flow, items)
    if skipped & started:
        return "workflow_blocked"
    remaining = set(graph)
    while remaining:
        ready = {key for key in remaining if not graph[key].intersection(remaining)}
        if not ready:
            return "workflow_cycle"
        for key in ready & skipped:
            if not graph[key] - complete:
                complete.add(key)
        remaining -= ready
    if any(graph[key] - complete for key in started):
        return "workflow_blocked"
    return None


def validate(raw):
    issues = []
    def issue(code, path, message, severity="error"):
        issues.append({"code": code, "path": pointer(path), "message": message, "severity": severity})
    try:
        obj = decode(raw)
    except InvalidJSON as exc:
        return [exc.issue]
    validator = EXTENDED_VALIDATOR if isinstance(obj, dict) and obj.get("schemaVersion") == "1.1" else VALIDATOR
    if isinstance(obj, dict) and obj.get("schemaVersion") == "1.2":
        validator = WORKFLOW_VALIDATOR
    if isinstance(obj, dict) and obj.get("schemaVersion") == "1.3":
        validator = SCORED_VALIDATOR
    if isinstance(obj, dict) and obj.get("schemaVersion") == "1.4":
        validator = BRANCHING_VALIDATOR
    for err in sorted(validator.iter_errors(obj), key=lambda e: (pointer(e.absolute_path), e.validator)):
        path = list(err.absolute_path)
        if err.validator == "required" and isinstance(err.instance, dict):
            missing = [k for k in err.validator_value if k not in err.instance]
            for key in missing:
                issue("schema_required", path + [key], "Thiếu trường bắt buộc.")
        elif err.validator == "additionalProperties":
            extra = sorted(set(err.instance) - set(err.schema["properties"]))
            for key in extra:
                issue("schema_extra", path + [key], "Trường không thuộc phiên bản này.")
        else:
            issue("schema_" + str(err.validator), path, "Giá trị không đúng kiểu, định dạng hoặc giới hạn của hợp đồng.")
    if issues:
        # A validator may report the same missing field more than once.
        return list({(i["code"], i["path"]): i for i in issues}.values())

    for collection in ("periods", "people", "goals", "milestones", "tasks"):
        seen = set()
        for i, item in enumerate(obj[collection]):
            key = item["id"]
            if not ID.fullmatch(key):
                issue("invalid_id", [collection, i, "id"], "ID phải gồm chữ thường ASCII, số, dấu gạch dưới hoặc gạch ngang và bắt đầu bằng chữ.")
            if key in seen:
                issue("duplicate_id", [collection, i, "id"], "ID bị lặp trong danh sách.")
            seen.add(key)
    if issues:
        return issues

    project = obj["project"]
    if project["timeZone"] not in ZONES:
        issue("invalid_timezone", ["project", "timeZone"], "Cần múi giờ IANA hợp lệ, chẳng hạn Asia/Ho_Chi_Minh.")
    def day(value, path):
        try:
            return date.fromisoformat(value)
        except (ValueError, TypeError):
            issue("invalid_date", path, "Ngày không hợp lệ. Dùng YYYY-MM-DD.")
            return None
    start = day(project["startDate"], ["project", "startDate"])
    end = day(project["endDate"], ["project", "endDate"])
    if start and end and start > end:
        issue("date_order", ["project", "endDate"], "Ngày kết thúc phải từ ngày bắt đầu trở đi.")
    periods = {p["id"]: i for i, p in enumerate(obj["periods"])}
    people = {p["id"] for p in obj["people"]}
    goals = {p["id"] for p in obj["goals"]}
    tasks = {p["id"]: i for i, p in enumerate(obj["tasks"])}
    prev_end = None
    for i, p in enumerate(obj["periods"]):
        a, b = day(p["startDate"], ["periods", i, "startDate"]), day(p["endDate"], ["periods", i, "endDate"])
        if a and b and a > b:
            issue("date_order", ["periods", i, "endDate"], "Ngày kết thúc phải từ ngày bắt đầu trở đi.")
        if a and b and start and end and (a < start or b > end):
            issue("outside_project", ["periods", i], "Khoảng thời gian phải nằm trong dự án.")
        if a and prev_end:
            if a <= prev_end:
                issue("period_overlap", ["periods", i, "startDate"], "Các kỳ phải được sắp theo ngày và không chồng lấn.")
            elif (a - prev_end).days > 1:
                issue("period_gap", ["periods", i, "startDate"], "Có khoảng trống giữa hai kỳ. Hãy kiểm tra khi xem trước.", "warning")
        prev_end = b
    edge_count = sum(len(t["dependsOn"]) for t in obj["tasks"])
    if edge_count > 10000:
        issue("edge_limit", ["tasks"], "Tổng số quan hệ phụ thuộc vượt quá 10.000.")
    graph = {}
    for i, task in enumerate(obj["tasks"]):
        path = ["tasks", i]
        if "subtasks" in task:
            items = task["subtasks"]
            ids = set()
            for n, part in enumerate(items):
                p = path + ["subtasks", n]
                if part["id"] in ids:
                    issue("duplicate_id", p + ["id"], "ID việc con bị trùng.")
                ids.add(part["id"])
                options = [s.strip() for s in part.get("options", [])]
                if (("minutes" in part and "weight" in part) or
                    (part["kind"] == "choice" and (len(set(options)) != 2 or "" in options or
                     part["steps"] != 2 or "unit" in part)) or
                    (part["kind"] != "choice" and options)):
                    issue("workflow_choice", p, "Chọn một bước có hai câu trả lời khác nhau.")
                if (part["kind"] == "check") != (part["steps"] == 1):
                    issue("invalid_steps", p + ["steps"], "Số nấc không hợp lệ.")
                if part["kind"] == "check" and "unit" in part:
                    issue("invalid_unit", p + ["unit"], "Chỉ thanh trượt mới có đơn vị.")
                if part["value"] > part["steps"]:
                    issue("invalid_value", p + ["value"], "Tiến độ vượt quá số nấc.")
            flow = task.get("workflow", {})
            skipped = skipped_nodes(flow, items)
            excluded = {i for n in flow.get("nodes", []) if n["id"] in skipped for i in n["partIds"]}
            items = [p for p in items if p["id"] not in excluded]
            expected = "done" if items and all(completed(p) for p in items) else (
                "in_progress" if any(p["value"] > 0 for p in items) else "todo")
            if task["status"] != expected:
                issue("subtask_status", path + ["status"], "Trạng thái phải là " + expected + " theo tiến độ việc con.")
        if "workflow" in task:
            why = workflow_issue(task["workflow"], task.get("subtasks", []))
            if why:
                issue(why, path + ["workflow"], "Kiểm tra các bước, điều kiện và tiến độ của quy trình.")
        if "startDate" in task:
            onset = day(task["startDate"], path + ["startDate"])
            if onset and start and end and (not start <= onset <= end or (task["dueDate"] and task["startDate"] > task["dueDate"])):
                issue("invalid_task_start", path + ["startDate"], "Ngày bắt đầu nằm ngoài khoảng hợp lệ.")
        period_id = task["periodId"]
        if period_id not in periods:
            issue("unknown_period", path + ["periodId"], "Không tìm thấy kỳ.")
        if task["goalId"] not in goals:
            issue("unknown_goal", path + ["goalId"], "Không tìm thấy mục tiêu.")
        for n, person in enumerate(task["assigneeIds"]):
            if person not in people:
                issue("unknown_person", path + ["assigneeIds", n], "Không tìm thấy người phụ trách.")
        if task.get("repeat") and task["dueDate"] is None:
            issue("repeat_date", path + ["dueDate"], "Đặt hạn cho việc lặp lại.")
        if task["dueDate"] is not None:
            due = day(task["dueDate"], path + ["dueDate"])
            if due and start and end and not start <= due <= end:
                issue("outside_project", path + ["dueDate"], "Hạn phải nằm trong dự án.")
        graph[task["id"]] = []
        for n, dep in enumerate(task["dependsOn"]):
            dp = path + ["dependsOn", n]
            if dep == task["id"]:
                issue("self_dependency", dp, "Công việc không thể phụ thuộc chính nó.")
                continue
            if dep not in tasks:
                issue("unknown_task", dp, "Không tìm thấy công việc phụ thuộc.")
                continue
            other = obj["tasks"][tasks[dep]]
            graph[task["id"]].append((dep, dp))
            if period_id in periods and other["periodId"] in periods and periods[other["periodId"]] > periods[period_id]:
                issue("future_dependency", dp, "Công việc không thể phụ thuộc vào kỳ sau.")
            if task["status"] in ("in_progress", "done") and other["status"] != "done":
                issue("dependency_incomplete", dp, "Công việc phụ thuộc phải hoàn thành trước khi bắt đầu hoặc hoàn thành.")
    # Iterative DFS avoids recursion limits for long valid chains.
    color = {}
    for node in graph:
        if color.get(node):
            continue
        color[node] = 1
        stack = [(node, iter(graph[node]))]
        while stack:
            current, edges = stack[-1]
            item = next(edges, None)
            if item is None:
                color[current] = 2
                stack.pop()
                continue
            dest, path = item
            if color.get(dest) == 1:
                issue("dependency_cycle", path, "Quan hệ phụ thuộc tạo thành chu trình.")
            elif not color.get(dest):
                color[dest] = 1
                stack.append((dest, iter(graph[dest])))
    for i, milestone in enumerate(obj["milestones"]):
        path = ["milestones", i]
        if milestone["periodId"] not in periods:
            issue("unknown_period", path + ["periodId"], "Không tìm thấy kỳ.")
        if milestone["dueDate"] is not None:
            due = day(milestone["dueDate"], path + ["dueDate"])
            if due and start and end and not start <= due <= end:
                issue("outside_project", path + ["dueDate"], "Hạn phải nằm trong dự án.")
        for n, task_id in enumerate(milestone["taskIds"]):
            if task_id not in tasks:
                issue("unknown_task", path + ["taskIds", n], "Không tìm thấy công việc của mốc.")
            elif milestone["periodId"] in periods and obj["tasks"][tasks[task_id]]["periodId"] in periods:
                if periods[obj["tasks"][tasks[task_id]]["periodId"]] > periods[milestone["periodId"]]:
                    issue("future_milestone_task", path + ["taskIds", n], "Mốc không thể dựa vào công việc của kỳ sau.")
    return issues


def main():
    parser = argparse.ArgumentParser(description="Kiểm tra hợp đồng Project Plan 1.0 / 1.1 / 1.2 / 1.3 / 1.4")
    parser.add_argument("file", type=Path)
    args = parser.parse_args()
    with args.file.open("rb") as stream:
        issues = validate(stream.read(MAX_BYTES + 1))
    print(json.dumps({"valid": not any(i["severity"] == "error" for i in issues), "issues": issues}, ensure_ascii=False, indent=2))
    return int(any(i["severity"] == "error" for i in issues))


if __name__ == "__main__":
    sys.exit(main())
