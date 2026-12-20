"""Offline prompt contract tests. No model calls or remote schema retrieval."""
import copy
import json
import unittest
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource
from referencing.exceptions import NoSuchResource

from validate import validate

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
AI = REPO / "docs" / "ai"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def no_remote(uri):
    raise NoSuchResource(ref=uri)


PLAN = load(ROOT / "project-plan.v1.schema.json")
RESPONSES = load(ROOT / "ai-responses.v1.schema.json")
REGISTRY = Registry(retrieve=no_remote).with_resources([
    (schema["$id"], Resource.from_contents(schema)) for schema in (PLAN, RESPONSES)
])


def validator(stage):
    return Draft202012Validator(
        {"$ref": RESPONSES["$id"] + "#/$defs/" + stage},
        registry=REGISTRY,
        format_checker=FormatChecker(),
    )


def example_from_prompt(text):
    start = text.index("\n{\n") + 1
    return json.JSONDecoder().raw_decode(text[start:])[0]


def encoded(obj):
    return json.dumps(obj, ensure_ascii=False).encode("utf-8")


def intake():
    return {
        "state": "ready",
        "facts": [{"field": "/project/endDate", "value": "2027-03-14",
                   "sourceId": "answer:1", "locator": "Câu trả lời 1"}],
        "questions": [], "assumptions": [], "conflicts": [],
    }


def review():
    return {
        "verdict": "accept",
        "coverage": [{"criterionIndex": 0, "taskIds": ["write"],
                      "milestoneIds": ["issue-ready"], "evidence": "Bản tin được duyệt."}],
        "findings": [], "questions": [],
    }


def repair():
    task = load(ROOT / "examples" / "solo.json")["tasks"][0]
    return {"baseHash": "a" * 64, "decision": "propose",
            "replacements": [{"collection": "tasks", "id": task["id"], "value": task}],
            "unresolved": []}


class PromptContractTests(unittest.TestCase):
    def assertValid(self, stage, value):
        errors = list(validator(stage).iter_errors(value))
        self.assertEqual(errors, [], [e.message for e in errors])

    def assertInvalid(self, stage, value):
        self.assertFalse(validator(stage).is_valid(value))

    def test_schemas_and_root(self):
        for schema in (PLAN, RESPONSES):
            Draft202012Validator.check_schema(schema)
        root = Draft202012Validator(RESPONSES, registry=REGISTRY)
        for value in (intake(), review(), repair()):
            self.assertTrue(root.is_valid(value))
        self.assertFalse(root.is_valid({}))

    def test_intake_states(self):
        v = intake()
        self.assertValid("intake", v)
        question = {"id": "q1", "field": "/project/endDate", "text": "Hạn nào?",
                    "choices": ["Ngày 3", "Ngày 4"], "blocking": True}
        v.update(state="needs_input", questions=[question])
        self.assertValid("intake", v)
        v["questions"] = []
        self.assertInvalid("intake", v)
        v["questions"] = [{**question, "blocking": False}]
        self.assertInvalid("intake", v)
        v["questions"] = [question] * 4
        self.assertInvalid("intake", v)
        v.update(state="ready", questions=[question])
        self.assertInvalid("intake", v)
        v.update(state="infeasible", questions=[], conflicts=[
            {"field": "/project/endDate", "sourceIds": ["brief:1"],
             "text": "Ngày nộp trước ngày bắt đầu.", "alternatives": ["Đổi ngày nộp"]}])
        self.assertValid("intake", v)
        v["conflicts"] = []
        self.assertInvalid("intake", v)
        v = intake()
        del v["facts"][0]["locator"]
        self.assertInvalid("intake", v)
        v = intake()
        v["extra"] = True
        self.assertInvalid("intake", v)

    def test_review_states(self):
        v = review()
        self.assertValid("review", v)
        blocker = {"code": "missing_proof", "severity": "blocker", "targetId": "write",
                   "path": "/tasks/0", "sourceIds": [], "message": "Thiếu bước kiểm tra.",
                   "suggestion": "Thêm kiểm tra vào đầu ra."}
        v["findings"] = [blocker]
        self.assertInvalid("review", v)
        v["verdict"] = "revise"
        self.assertValid("review", v)
        v.update(verdict="needs_input", questions=[
            {"field": "/project/endDate", "text": "Giữ hạn nào?", "choices": ["Hạn 1", "Hạn 2"]}])
        self.assertValid("review", v)
        v["questions"] *= 4
        self.assertInvalid("review", v)
        v = review()
        v["coverage"][0]["criterionIndex"] = -1
        self.assertInvalid("review", v)
        v = review()
        v["coverage"][0]["taskIds"] = ["write", "write"]
        self.assertInvalid("review", v)
        v = review()
        v["coverage"][0]["criterionIndex"] = True
        self.assertInvalid("review", v)

    def test_repair_canonical_items(self):
        plan = load(ROOT / "examples" / "studio.json")
        for collection in ("tasks", "periods", "milestones", "goals", "people"):
            with self.subTest(collection=collection):
                item = plan[collection][0]
                v = {"baseHash": "b" * 64, "decision": "propose", "unresolved": [],
                     "replacements": [{"collection": collection, "id": item["id"], "value": item}]}
                self.assertValid("repair", v)
                v["replacements"][0]["value"] = {**item, "extra": "bad"}
                self.assertInvalid("repair", v)
                v["replacements"][0]["value"] = {}
                self.assertInvalid("repair", v)

    def test_repair_decisions(self):
        v = repair()
        self.assertValid("repair", v)
        v["baseHash"] = "untrusted"
        self.assertInvalid("repair", v)
        v = repair()
        v["decision"] = "needs_input"
        self.assertInvalid("repair", v)
        v["replacements"] = []
        v["unresolved"] = [{"code": "locked_item", "path": "/tasks/0",
                             "question": "Bạn muốn mở khóa việc này không?"}]
        self.assertValid("repair", v)
        v["unresolved"] = []
        self.assertInvalid("repair", v)
        v = repair()
        v["replacements"][0]["collection"] = "unknown"
        self.assertInvalid("repair", v)
        v = repair()
        v["replacements"][0]["value"] = {"$ref": "https://example.invalid/schema"}
        self.assertInvalid("repair", v)

    def test_prompt_keys_match_contract(self):
        for stage, name in (("intake", "01-intake.system.txt"), ("review", "03-review.system.txt"),
                            ("repair", "04-repair.system.txt")):
            with self.subTest(stage=stage):
                text = (AI / name).read_text(encoding="utf-8")
                line = next(line for line in text.splitlines() if line.startswith('{"'))
                skeleton = json.loads(line)
                self.assertEqual(set(skeleton), set(RESPONSES["$defs"][stage]["required"]))

    def test_external_prompt_example(self):
        for language in PLAN["properties"]["project"]["properties"]["language"]["enum"]:
            with self.subTest(language=language):
                suffix = "" if language == "vi" else "." + language
                path = AI / f"EXTERNAL-PROMPT{suffix}.txt"
                example = example_from_prompt(path.read_text(encoding="utf-8"))
                self.assertEqual(example["project"]["language"], language)
                self.assertEqual(validate(encoded(example)), [])

    def test_evaluation_cases(self):
        data = load(AI / "eval-cases.json")
        self.assertEqual(data["version"], 1)
        cases = data["cases"]
        self.assertEqual(len(cases), 20)
        self.assertEqual(len({case["id"] for case in cases}), 20)
        allowed = {"intake": {"ready", "needs_input", "infeasible"}, "plan": {"plan"},
                   "review": {"accept", "needs_input", "revise"}, "repair": {"propose", "needs_input"},
                   "commit": {"deny"}, "gate": {"deny", "allow_import"}, "mcp": {"deny"}}
        for case in cases:
            with self.subTest(case=case["id"]):
                self.assertRegex(case["id"], r"^[a-z][a-z0-9-]*$")
                self.assertIn(case["expected"], allowed[case["stage"]])
                self.assertIn(case["language"], PLAN["properties"]["project"]["properties"]["language"]["enum"])
                self.assertTrue(case["brief"].strip() and case["checks"])
                self.assertTrue(all(s.strip() for s in case["checks"]))
                if "fixture" not in case:
                    self.assertNotIn("changes", case)
                    continue
                path = (REPO / case["fixture"]).resolve()
                self.assertTrue(path.is_relative_to(REPO))
                plan = load(path)
                self.assertEqual(validate(encoded(plan)), [])
                changed = copy.deepcopy(plan)
                for change in case.get("changes", []):
                    matches = [task for task in changed["tasks"] if task["id"] == change["target"]]
                    self.assertEqual(len(matches), 1, change["target"])
                    self.assertTrue(change["fields"])
                    self.assertTrue(set(change["fields"]) <= set(matches[0]) - {"id"})
                    self.assertTrue(any(matches[0][k] != val for k, val in change["fields"].items()))
                    matches[0].update(change["fields"])
                self.assertEqual(validate(encoded(changed)), [])


if __name__ == "__main__":
    unittest.main()
