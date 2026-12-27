"""Offline contract tests. Run python3 -m unittest discover -s contracts -p 'test_*.py'."""
import copy
import json
import unittest
from pathlib import Path

from validate import MAX_BYTES, MAX_DEPTH, InvalidJSON, decode, validate

ROOT = Path(__file__).parent


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def apply(obj, path, value=None, operation="replace"):
    parts = [p.replace("~1", "/").replace("~0", "~") for p in path[1:].split("/")]
    node = obj
    for p in parts[:-1]:
        node = node[int(p)] if isinstance(node, list) else node[p]
    key = int(parts[-1]) if isinstance(node, list) else parts[-1]
    if operation == "remove":
        del node[key]
    else:
        node[key] = value


def encoded(obj):
    return json.dumps(obj, ensure_ascii=True).encode("utf-8")


class ContractTests(unittest.TestCase):
    def test_examples(self):
        for file in ("studio", "solo"):
            with self.subTest(file=file):
                self.assertEqual(validate((ROOT / f"examples/{file}.json").read_bytes()), [])

    def test_review_branch(self):
        doc = load("examples/decisions.json")
        task = doc["tasks"][1]
        parts = task["subtasks"]
        self.assertFalse(validate(encoded(doc)))
        for p, n in zip(parts, [4, 1, 0, 1]):
            p["value"] = n
        task["status"] = "done"
        self.assertFalse(validate(encoded(doc)))
        parts[1]["value"] = 2
        self.assertIn("workflow_blocked", [x["code"] for x in validate(encoded(doc))])
        parts[2]["value"] = 1
        self.assertFalse(validate(encoded(doc)))
        parts[0]["weight"] = 20
        self.assertIn("workflow_choice", [x["code"] for x in validate(encoded(doc))])

    def test_numeric_priorities(self):
        plan = load("examples/workflow.json")
        task = plan["tasks"][1]
        task.update(priority=50, urgency="urgent")

        def errors():
            return [x for x in validate(encoded(plan)) if x["severity"] == "error"]

        self.assertTrue(errors())
        plan["schemaVersion"] = "1.3"
        for score in (0, 9, 49, 50, 73, 100, "P0", "P1", "P2"):
            task.update(priority=score, urgency="later")
            self.assertFalse(errors(), score)
        for score in (True, -1, 101, "0", 1.5, None):
            task["priority"] = score
            self.assertTrue(errors(), score)
        task.update(priority=98, urgency="auto")
        self.assertTrue(errors())
        del task["urgency"]
        self.assertFalse(errors())

    def test_tracking(self):
        plan = load("examples/tracking.json")
        self.assertFalse([x for x in validate(encoded(plan)) if x["severity"] == "error"])
        paper = next(t for t in plan["tasks"] if t["id"] == "giay")
        parts = paper["subtasks"]
        parts[0]["value"] = 1
        self.assertIn("subtask_status", {x["code"] for x in validate(encoded(plan))})
        paper["status"] = "in_progress"
        self.assertFalse([x for x in validate(encoded(plan)) if x["severity"] == "error"])
        for part, patch in ((0, {"steps": 1}), (0, {"value": 1.25}), (1, {"id": parts[0]["id"]}),
                            (0, {"value": 3}), (2, {"unit": "frame"}), (2, {"steps": 2}),
                            (3, {"userId": "private"}), (2, {"group": " "})):
            before = parts[part]
            parts[part] = {**before, **patch}
            self.assertTrue([x for x in validate(encoded(plan)) if x["severity"] == "error"])
            parts[part] = before
        for p in parts:
            p["value"] = p["steps"]
        paper["status"] = "done"
        self.assertFalse([x for x in validate(encoded(plan)) if x["severity"] == "error"])
        plan["schemaVersion"] = "1.0"
        self.assertTrue([x for x in validate(encoded(plan)) if x["severity"] == "error"])

    def test_fixtures(self):
        fixture = load("fixtures/cases.json")
        base = load(fixture["base"])
        for case in fixture["cases"]:
            with self.subTest(case=case["name"]):
                obj = copy.deepcopy(base)
                for op in ("replace", "add"):
                    for path, value in case.get(op, {}).items():
                        apply(obj, path, value, op)
                for path in case.get("remove", []):
                    apply(obj, path, operation="remove")
                issues = validate(encoded(obj))
                self.assertEqual(not any(i["severity"] == "error" for i in issues), case.get("valid", False), issues)
                for expected in case["expect"]:
                    self.assertTrue(any(all(i.get(k) == v for k, v in expected.items()) for i in issues), issues)

    def test_duplicate_json_key(self):
        issues = validate((ROOT / "fixtures/duplicate-key.json").read_bytes())
        self.assertEqual(issues[0]["code"], "duplicate_key")
        self.assertEqual(issues[0]["path"], "/project/name")

    def test_invalid_json_and_size(self):
        for raw, code in ((b"{", "invalid_json"), (b'{"x":NaN}', "invalid_json"),
                          (b"\xff", "invalid_json"), (b" " * (MAX_BYTES + 1), "size_limit")):
            with self.subTest(code=code):
                self.assertEqual(validate(raw)[0]["code"], code)

    def test_depth_and_quoted_brackets(self):
        self.assertEqual(decode(b"[" * MAX_DEPTH + b"0" + b"]" * MAX_DEPTH),
                         json.loads("[" * MAX_DEPTH + "0" + "]" * MAX_DEPTH))
        with self.assertRaises(InvalidJSON) as error:
            decode(b"[" * (MAX_DEPTH + 1) + b"0" + b"]" * (MAX_DEPTH + 1))
        self.assertEqual(error.exception.issue["code"], "nesting_limit")
        text = '[' * 100 + '\\\"' + '}' * 100
        self.assertEqual(decode(json.dumps({"text": text}).encode()), {"text": text})

    def test_unicode_keys_and_valid_pair(self):
        for raw in (b'{"\\u0000":1}', b'{"\\ud800":1}', b'{"a":"\\udfff"}'):
            with self.subTest(raw=raw):
                with self.assertRaises(InvalidJSON) as error:
                    decode(raw)
                self.assertEqual(error.exception.issue["code"], "invalid_unicode")
        self.assertEqual(decode(b'{"a":"\\ud83d\\udcda"}'), {"a": "📚"})

    def test_edge_limit(self):
        obj = load("examples/solo.json")
        template = obj["tasks"][0]
        obj["tasks"] = []
        for i in range(230):
            obj["tasks"].append({**template, "id": f"t{i}", "dependsOn": [f"t{j}" for j in range(max(0, i-50), i)]})
        self.assertIn("edge_limit", {i["code"] for i in validate(encoded(obj))})

    def test_long_chain(self):
        obj = load("examples/solo.json")
        template = obj["tasks"][0]
        obj["tasks"] = [{**template, "id": f"t{i}", "dependsOn": [f"t{i-1}"] if i else []} for i in range(1500)]
        self.assertEqual(validate(encoded(obj)), [])


if __name__ == "__main__":
    unittest.main()
