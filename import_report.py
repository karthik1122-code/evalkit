"""Convert the original Express 5 HTML report to portable replay data."""
import html
import json
from pathlib import Path
import re
import sys


def extract(page):
    items = []
    for block in re.findall(r"<details>(.*?)</details>", page, re.S):
        if not block.startswith("<summary><code>"):
            continue
        label, rest = block.split("</summary>")
        key = re.search(r"<code>(.*?)</code>", label)[1]
        prompt = re.search(r"</span> ([^<]+) <span class='ci'>", label)[1]
        reference = re.search(r"Reference:</b> (.*?)<br><b>Gold passages:</b> (.*?)</p>", rest)
        item = dict(id=key, question=html.unescape(prompt), references=[], gold=[], runs={})
        if reference:
            item.update(references=html.unescape(reference[1]).split(" | "),
                        gold=html.unescape(reference[2]).split(", "))
        pattern = (r"<p><b>([^<]+)</b>([^<]*)</p><pre>(.*?)</pre><p class='ci'>"
                   r"retrieved: (.*?)<br>(.*?)</p>")
        for system, state, answer, docs, metrics in re.findall(pattern, rest, re.S):
            item["runs"][system] = dict(
                answer=None if "refused" in state else html.unescape(answer),
                retrieved=[] if docs == "none" else html.unescape(docs).split(", "))
        if len(item["runs"]) != 4:
            raise ValueError(f"Incomplete row {key}")
        items.append(item)
    if len(items) != 36 or sum(bool(r["references"]) for r in items) != 26:
        raise ValueError("Expected the 36-item Express test report")
    return items


if __name__ == "__main__":
    data = extract(Path(sys.argv[1]).read_text(encoding="utf-8"))
    Path("docs/express.json").write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
