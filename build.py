#!/usr/bin/env python3
"""Rebuilds ideas.json (the data behind the idea dashboard) from the Storytime Kid notes in the vault.

  python3 build.py          rebuild; prints changed / unchanged, plus anything that needs a hand
  python3 build.py --push   the same, then commits and pushes ideas.json and lines.json if they changed

Reads the vault, never writes to it. Every idea gets a permanent number and a one-line explanation in
lines.json. A new idea is numbered here and listed under NEEDS A LINE until someone writes its line; until
then the page shows a stand-in taken from the note, so nothing waits.
"""
import json, os, re, subprocess, sys
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
VAULT = Path(os.environ.get("VAULT", Path.home() / "Desktop" / "Basecamp"))
AREA = VAULT / "Mine" / "Storytime Kid"
OUT, LINES = HERE / "ideas.json", HERE / "lines.json"
MAX_LOST = 5      # refuse to publish if more ideas than this vanish at once


def plain(s):
    s = re.sub(r"\[\[[^\]|]*\|([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\[\[([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"\[([^\]]+)\]\(https?://(?:[^()\s]|\([^()]*\))+\)", r"\1", s)
    return re.sub(r"\*\*|__|\*", "", s).strip()


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", plain(s).lower()).strip("-")[:60]


def link(s):
    m = re.search(r"\]\((https?://(?:[^()\s]|\([^()]*\))+)\)", s)
    return m.group(1) if m else ""


def day(path):
    m = re.search(r"\d{4}-\d{2}-\d{2}", path.name) or re.search(r"^date:\s*(\d{4}-\d{2}-\d{2})", path.read_text(encoding="utf-8"), re.M)
    return (m.group(1) if m.lastindex else m.group(0)) if m else ""


def reading(path):
    d, text = day(path), path.read_text(encoding="utf-8")
    first = {int(n) for n in re.findall(r"\(#(\d+)[^)]*\)", text.split("## Key Insights")[0])}
    out, bucket, cur = [], "", None
    for line in map(str.strip, text.splitlines()):
        m = re.match(r"###\s+Bucket\s+\d+\s+[—-]\s+(.+)", line)
        if m or re.match(r"#{2,3} ", line):
            bucket, cur = (m.group(1).strip() if m else ""), None
            continue
        m = re.match(r"\*\*(\d+)\.\s+(.+?)\*\*(?:\s*·\s*(.*))?$", line)
        if m and bucket:
            cur = {"id": f"{d}#{m.group(1)}", "kind": "argument", "group": bucket, "batch": d, "title": plain(m.group(2)),
                   "first": int(m.group(1)) in first, "format": (m.group(3) or "").strip()}
            out.append(cur)
            continue
        m = re.match(r"-\s+\*\*(Hook|Chain|Turn|Sources?):\*\*\s*(.+)", line)
        if m and cur:
            key, val = m.group(1).lower().rstrip("s"), m.group(2)
            if key == "source":
                f = re.search(r"\*([^*]+)\*\s*$", val)
                if f:
                    cur["note"], val = plain(f.group(1)), val[: f.start()].strip()
                if link(val):
                    cur["url"] = link(val)
            cur[key] = [plain(x) for x in val.split("→")] if key == "chain" else plain(val)
    return out


def cues(path):
    d, out, group = day(path), [], ""
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("#"):
            m = re.match(r"### \d+\. (.+)", line)
            group = m.group(1).strip() if m else ""
            continue
        m = re.match(r"- \*\*(.+?)\*\*(.*?) · \*([^*]+)\*(.*)$", line)
        if m and group:
            title = plain(m.group(1)).rstrip(".,")
            out.append({"id": "cue#" + slug(title), "kind": "spark", "group": group, "batch": d, "title": title,
                        "fact": plain(m.group(2)).lstrip(":, "), "topics": [t.strip() for t in m.group(3).split(",")],
                        "source": "Wikipedia" if "wikipedia.org" in m.group(4) else "", "url": link(m.group(4))})
    return out


def made_of(path):
    d, out, group, cur = day(path), [], "", None
    keys = {"What happened": "fact", "Why it lands": "turn", "Threads to pull": "threads", "Watch out": "note"}
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"## Set \w+ — (.+)", line)
        if m or line.startswith("## "):
            group, cur = (m.group(1).strip() if m else ""), None
            continue
        m = re.match(r"### (\w\d+)\. (.+)", line)
        if m and group:
            title = plain(m.group(2)).rstrip(".")
            cur = {"id": "made#" + m.group(1).lower(), "kind": "made", "group": group, "batch": d, "title": title}
            out.append(cur)
            continue
        m = re.match(r"\*\*([^*]+):\*\*\s*(.+)", line)
        if m and cur and m.group(1) in keys:
            val = plain(m.group(2))
            if not re.match(r"(None|Nothing) ?(serious)?\.", val):
                cur[keys[m.group(1)]] = val
            continue
        m = re.match(r"\*([^*]+)\* · \[source\]", line)
        if m and cur:
            cur["topics"], cur["url"] = [t.strip() for t in m.group(1).split(",")], link(line)
            cur["source"] = re.sub(r"^www\.", "", cur["url"].split("/")[2]).replace("en.wikipedia.org", "Wikipedia")
    return out


def captured(path):
    """A note filed from the Notion capture inbox: only its title, summary and link go on the page."""
    text = path.read_text(encoding="utf-8")
    m = re.search(r"## Summary\s*\n+(.+?)(?=\n\s*\n|\n## |\Z)", text, re.S)
    url = re.search(r"https?://\S+", text.split("## Capture", 1)[-1].split("\n## ", 1)[0]) if "## Capture" in text else None
    return [{"id": "note#" + slug(path.stem), "kind": "captured", "group": "Captured", "batch": day(path), "title": path.stem,
             "fact": plain(m.group(1).replace("\n", " ")) if m else "", "url": url.group(0).rstrip(").,") if url else ""}]


def stand_in(i):
    text = i.get("hook") or i.get("fact") or i.get("turn") or ""
    return text if len(text) < 190 else text[:190].rsplit(" ", 1)[0] + "…"


def gather():
    ideas, unread = [], []
    for pattern, parse in (("Reading List Ideas — *.md", reading), ("Cues — Batch *.md", cues), ("Made of Something Else — *.md", made_of)):
        for p in sorted(AREA.glob(pattern)):
            found = parse(p)
            ideas += found
            if not found:
                unread.append(p.name)
    for p in sorted(AREA.glob("*.md")):
        if re.search(r"^capture_id:", p.read_text(encoding="utf-8")[:900], re.M):
            ideas += captured(p)
    extra = HERE / "extra.json"
    return ideas + (json.loads(extra.read_text(encoding="utf-8")) if extra.exists() else []), unread


def main():
    ideas, unread = gather()
    lines = json.loads(LINES.read_text(encoding="utf-8")) if LINES.exists() else {}
    top = max((v["n"] for v in lines.values()), default=0)
    for i in ideas:
        if i["id"] not in lines:
            top += 1
            lines[i["id"]] = {"n": top, "line": ""}
        mine = lines[i["id"]]
        i.update(n=mine["n"], line=mine["line"] or stand_in(i), check=bool(mine.get("check")))
    ideas = [{k: v for k, v in i.items() if v not in ("", [], False, None)} for i in sorted(ideas, key=lambda i: i["n"])]
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    lost = {i["id"] for i in old.get("ideas", [])} - {i["id"] for i in ideas}
    if len(lost) > MAX_LOST:
        sys.exit(f"STOPPED: {len(lost)} ideas would vanish from the page. Nothing written. First few: {sorted(lost)[:5]}")
    LINES.write_text(json.dumps(lines, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    changed = old.get("ideas") != ideas
    if changed:
        OUT.write_text(json.dumps({"built": date.today().isoformat(), "ideas": ideas}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(("changed" if changed else "unchanged") + f": {len(ideas)} ideas")
    for i in ideas:
        if not lines[i["id"]]["line"]:
            print(f"NEEDS A LINE: {i['id']} | {i['title']}")
    for name in unread:
        print(f"COULD NOT READ: {name}")
    if "--push" in sys.argv:
        push()


def push():
    def git(*a):
        return subprocess.run(["git", *a], cwd=HERE, capture_output=True, text=True)
    git("add", "ideas.json", "lines.json")
    if git("diff", "--cached", "--quiet").returncode:
        r = git("commit", "-q", "-m", f"Ideas as of {date.today().isoformat()}")
        if r.returncode:
            sys.exit("COMMIT FAILED: " + (r.stderr or r.stdout).strip())
    git("fetch", "-q", "origin", "main")
    if not git("rev-list", "origin/main..HEAD").stdout.strip():
        print("PUSH: nothing new to send")
        return
    r = git("push", "-q", "origin", "main")
    print("PUSH: live page updated" if not r.returncode else "PUSH FAILED: " + (r.stderr.strip().splitlines() or ["unknown"])[-1])


if __name__ == "__main__":
    main()
