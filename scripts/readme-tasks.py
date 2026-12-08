"""Writes the phase and task overview from tasks.md into README.md.

Run from the repo root after ticking tasks in tasks.md:
    python3 scripts/readme-tasks.py
The overview sits between the TASKS:START and TASKS:END markers in README.md.
"""

import re
from pathlib import Path

TASKS = Path("specs/001-resultat-pr-aften/tasks.md")
README = Path("README.md")
START, END = "<!-- TASKS:START -->", "<!-- TASKS:END -->"
MAX_LEN = 110

phase_re = re.compile(r"^## (Phase \d+): (.+)$")
task_re = re.compile(r"^- \[([ xX])\] (T\d{3})(?: \[P\])?(?: \[(US\d)\])? (.+)$")


def short(text: str) -> str:
    text = text.replace("|", "\\|")
    return text if len(text) <= MAX_LEN else text[: MAX_LEN - 1].rstrip() + "…"


phases: list[dict] = []
for line in TASKS.read_text(encoding="utf-8").splitlines():
    if m := phase_re.match(line):
        phases.append({"id": m[1], "title": m[2], "tasks": []})
    elif (m := task_re.match(line)) and phases:
        phases[-1]["tasks"].append((m[1].lower() == "x", m[2], short(m[4])))

done_all = sum(done for p in phases for done, _, _ in p["tasks"])
total_all = sum(len(p["tasks"]) for p in phases)

out = [
    START,
    "## Faser og opgaver",
    "",
    f"Kilde: [tasks.md]({TASKS.as_posix()}). Opdateres med `python3 scripts/readme-tasks.py`.",
    "",
    f"**Samlet: {done_all} af {total_all} opgaver færdige.**",
    "",
    "| Fase | Indhold | Færdige | Status |",
    "| --- | --- | :-: | :-: |",
]
for p in phases:
    done = sum(d for d, _, _ in p["tasks"])
    total = len(p["tasks"])
    status = "✅" if done == total else ("🟡" if done else "⬜")
    out.append(f"| {p['id']} | {p['title']} | {done}/{total} | {status} |")
out.append("")

for p in phases:
    done = sum(d for d, _, _ in p["tasks"])
    total = len(p["tasks"])
    out += [
        f"<details><summary><b>{p['id']}: {p['title']}</b> ({done}/{total})</summary>",
        "",
        *[f"- [{'x' if d else ' '}] **{tid}** {text}" for d, tid, text in p["tasks"]],
        "",
        "</details>",
        "",
    ]
out.append(END)
block = "\n".join(out)

readme = README.read_text(encoding="utf-8-sig")
if START in readme and END in readme:
    readme = re.sub(re.escape(START) + r".*?" + re.escape(END), lambda _: block, readme, flags=re.S)
else:
    readme = readme.rstrip() + "\n\n" + block + "\n"
README.write_text(readme, encoding="utf-8")
print(f"README updated: {done_all}/{total_all} tasks done in {len(phases)} phases")
