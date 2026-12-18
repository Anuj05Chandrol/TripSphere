import json
from datetime import datetime, timezone
from pathlib import Path

root = Path(__file__).resolve().parents[1]
evidence = root / "evidence"
groups = {
    "architecture": (3, 7, 14), "database": (3, 14), "security": (4,),
    "performance": (5, 6), "integrations": (8,), "docker": (9,),
    "local-git": (10,), "local-cicd": (11,), "capstone": (7, 12, 15),
    "incidents": (15,), "final-demo": (1, 12, 15),
}
types = {".png": "screenshot", ".webm": "recording", ".zip": "browser trace", ".xml": "test report",
         ".json": "machine-readable evidence", ".log": "log", ".sql": "schema", ".md": "documentation"}
for number in range(1, 16):
    for name in ("screenshots", "recordings", "api-evidence", "logs", "test-results", "reports"):
        (evidence / f"assessment-{number:02}" / name).mkdir(parents=True, exist_ok=True)
for group in groups:
    (evidence / group).mkdir(parents=True, exist_ok=True)
excluded = {"EVIDENCE_INDEX.md", "EVIDENCE_MANIFEST.json", "ASSESSMENT_EVIDENCE_MATRIX.md"}
rows = []
for directory in (evidence, root / "reports"):
    for path in sorted(directory.rglob("*")):
        if not path.is_file() or path.name in excluded or path.name.startswith("."):
            continue
        relative = path.relative_to(root)
        group = relative.parts[1]
        assessments = [int(group.split("-")[1])] if group.startswith("assessment-") else list(groups.get(group, ()))
        if relative.parts[0] == "reports":
            report = path.stem
            assessments = [11] if "ci" in report or "build" in report else [12]
        verification = "recorded"
        if path.suffix == ".json" and not path.name.endswith("compose-health.json"):
            data = json.loads(path.read_text(encoding="utf-8-sig"))
            if isinstance(data, dict) and (data.get("passed") is True or data.get("verified") is True):
                verification = "verified by script"
        rows.append({"id": f"TS-{len(rows)+1:03}", "assessments": assessments, "type": types.get(path.suffix, "evidence"),
                     "path": relative.as_posix(), "description": path.stem.replace("-", " ").replace("_", " "),
                     "generated_at": datetime.fromtimestamp(path.stat().st_mtime, timezone.utc).isoformat(),
                     "verification_status": verification})

(evidence / "EVIDENCE_MANIFEST.json").write_text(json.dumps(rows, indent=2) + "\n", encoding="utf8")
lines = ["# Evidence index", "", "| ID | Assessments | File | Type | Verification |",
         "| --- | --- | --- | --- | --- |"]
for row in rows:
    assessment = ", ".join(f"{value:02}" for value in row["assessments"]) or "Shared"
    lines.append(f"| {row['id']} | {assessment} | [{row['description']}](../{row['path']}) | "
                 f"{row['type']} | {row['verification_status']} |")
(evidence / "EVIDENCE_INDEX.md").write_text("\n".join(lines) + "\n", encoding="utf8")
summary = ["# Final evidence summary", "", f"The [manifest](evidence/EVIDENCE_MANIFEST.json) indexes {len(rows)} files.",
           "The [evidence index](evidence/EVIDENCE_INDEX.md) gives paths, assessment mappings, and verification status."]
for number in range(1, 16):
    summary += ["", f"## Assessment {number:02}", ""]
    for row in rows:
        if number in row["assessments"]:
            summary.append(f"- [{row['description']}]({row['path']})")
(root / "FINAL_EVIDENCE_SUMMARY.md").write_text("\n".join(summary) + "\n", encoding="utf8")
