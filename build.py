#!/usr/bin/env python3
"""Rebuilds ideas.json (the data behind the idea dashboard) from three places in the vault:
the Storytime Kid notes, Fourthwall's ideas and the Writing studio's Idea inbox.

  python3 build.py          rebuild; prints changed / unchanged, plus anything that needs a hand
  python3 build.py --push   the same, then commits and pushes ideas.json and lines.json if they changed

Reads the vault, never writes to it. Every idea gets a permanent number and a one-line explanation in
lines.json. A new idea is numbered here and listed under NEEDS A LINE until someone writes its line; until
then the page shows a stand-in taken from the note, so nothing waits.

This page is public. A note with `private: true` in its frontmatter stays off it, and so does any paragraph
that names a client folder or anything listed in keep-off.txt (one per line; that file is never uploaded).
"""
import json, os, re, subprocess, sys
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
VAULT = Path(os.environ.get("VAULT", Path.home() / "Desktop" / "Basecamp"))
AREA = VAULT / "Mine" / "Storytime Kid"
WALL = VAULT / "Mine" / "Fourthwall"
INBOX = VAULT / "Mine" / "Writing studio" / "Idea inbox"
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


def private(path):
    return bool(re.search(r"^private:\s*(true|yes)\s*$", path.read_text(encoding="utf-8")[:1500], re.M | re.I))


def links(s):
    return [[plain(n), u] for n, u in re.findall(r"\[([^\]]+)\]\((https?://(?:[^()\s]|\([^()]*\))+)\)", s)]


def fields(text):
    """'**The turn:** ...' and 'The turn: ...' lines of one card, as {the turn: ...}."""
    out = {}
    for line in text.splitlines():
        m = re.match(r"\*\*([^*]{2,40}?)(?: \([^)]*\))?:?\*\*:?\s*(.+)", line) or re.match(r"(The turn|Why it is not obvious): (.+)", line)
        if m:
            key = m.group(1).lower().rstrip(":?")
            out[key] = out[key] + " " + m.group(2) if key in out else m.group(2)
    return out


def cards(text, head):
    parts = re.split(head, text, flags=re.M)
    return [(parts[i], parts[i + 1], re.split(r"^#{1,2} ", parts[i + 2], flags=re.M)[0]) for i in range(1, len(parts) - 2, 3)]


def fourthwall():
    """Fourthwall's ideas, each once: the pool says where it fell, the later notes add the detail."""
    folder, out, unread = WALL / "ideas", {}, []
    notes = [p for p in sorted(folder.glob("*.md")) if not private(p)] if folder.exists() else []
    same = json.loads((HERE / "same.json").read_text(encoding="utf-8"))
    # the detail behind each code: B1-4 and A-2 in the batches, RC-07 in the compendium, DR-7 in the deep research
    know, newer = {}, []
    for p in notes:
        found = cards(p.read_text(encoding="utf-8"), r"^### ([A-Z]\w{0,3}-\d+): (.+)$")
        for code, title, body in found:
            f = fields(body)
            know[code] = {"title": plain(title), "turn": plain(f.get("the turn", "")), "why": plain(f.get("why it is not obvious", "")), "batch": day(p)}
        if found:
            newer.append(p)
    for p in notes:
        if p.name.startswith("Research-Ideas"):
            for n, title, body in cards(p.read_text(encoding="utf-8"), r"^### (\d+) — (.+)$"):
                f = fields(body)
                know[f"RC-{n}"] = {"title": plain(title), "ask": plain(f.get("the core question", "")), "story": plain(f.get("why then", ""))}
    for p in sorted((WALL / "deep-research").glob("*.md")):
        for n, title, body in cards(p.read_text(encoding="utf-8"), r"^## (\d+)\. (.+)$"):
            know[f"DR-{n}"] = {"title": plain(title), "ask": plain(title), "story": plain(fields(body).get("why then", ""))}
    used = set()

    def add(code, **new):
        key = "fw#" + code.lower()
        out.setdefault(key, {"id": key, "kind": "fourthwall"}).update({k: v for k, v in new.items() if v})

    def codes(s):
        return [c if not re.match(r"RC-\d$", c) else c.replace("-", "-0") for c in re.findall(r"\b(?:RC|DR|[A-Z]\d?)-\d+\b", s)]

    winners = [p for p in notes if re.search(r"^### \d+\. ", p.read_text(encoding="utf-8"), re.M) and "**The turn:**" in p.read_text(encoding="utf-8")]
    pool = [p for p in notes if "full-pool" in p.name]
    shelves = {"The Bench": "The bench", "Never written": "Never researched", "Round 3": "Set aside", "Round 2": "Facts don't hold", "Round 1": "Not a Fourthwall story"}
    for p in winners:
        for n, title, body in cards(p.read_text(encoding="utf-8"), r"^### (\d+)\. (.+)$"):
            f = fields(body)
            origin = codes(f.get("from", "").split("·")[0])
            code = same.get(f"{day(p)}#{n}") or (origin[0] if origin else f"{day(p)}-{n}")
            used.update(origin)
            top = "top-25" in p.name
            topic = f.get("from", "").split("·")
            add(code, group="The top 25" if top else "The shortlist", batch=day(p), title=plain(title), first=not top,
                object=plain(f.get("the object", "")), turn=plain(f.get("the turn", "")), fact=plain(f.get("the story") or f.get("the chain") or ""),
                lands=plain(f.get("why it lands") or f.get("why it worked") or ""), steal=plain(f.get("the steal", "")),
                note=plain(" ".join(filter(None, [f.get("flag"), f.get("check")]))), flagged=bool(f.get("flag") or f.get("check")),
                links=links(f.get("sources", "")), topics=[t.strip() for t in topic[1].split("/")] if len(topic) > 1 else [])
    for p in pool:
        shelf = ""
        for line in p.read_text(encoding="utf-8").splitlines():
            if line.startswith("## "):
                shelf = next((v for k, v in shelves.items() if line[3:].startswith(k)), "")
            cells = [c.strip() for c in line.strip().strip("|").split("|")] if line.startswith("|") else []
            if not shelf or len(cells) < 2 or set(cells[0]) <= set("-") or cells[0] in ("#", "Idea"):
                continue
            if cells[0].isdigit():
                cells = cells[1:]
            mine = codes(cells[1])
            used.update(mine)
            if not mine or "fw#" + mine[0].lower() in out:
                continue
            known = [know[c] for c in mine if c in know]
            one = next((k for k in known if k.get("turn")), {}) if shelf != "Not a Fourthwall story" or len(known) == 1 else {}
            deep = next((k for k in known if k.get("story")), {})
            add(mine[0], group=shelf, batch=day(p), title=plain(cells[0]), turn=one.get("turn"), why=one.get("why"), ask=deep.get("ask"), fact=deep.get("story"),
                fell=re.sub(r"(\w+) cap\b", lambda m: f"Enough {m.group(1) if m.group(1) in ('Japan', 'US') else m.group(1).lower()} stories in the batch", plain(cells[2])) if len(cells) > 2 else "",
                takes=[f"{k['title']}: {k['turn']}" for k in known if k.get("turn")] if not one and len(known) > 1 else [])
    for p in notes:
        for n, title, body in cards(p.read_text(encoding="utf-8"), r"^## (\d+b?)\. (.+)$") if "IG-stories" in p.name else []:
            f, name = fields(body), f"{day(p)}#{n}"
            if name not in same:
                add(f"{day(p)}-{n}", group="Story batch", batch=day(p), title=plain(title), turn=plain(f.get("the turn", "")), why=plain(f.get("why it's not obvious", "")),
                    fact=plain(f.get("the story", "")), hook=plain(f.get("the hook", "")).strip('"“”'), ask=plain(f.get("the method", "")))
    for code, k in know.items():      # batches written since the pool was drawn up
        if "turn" in k and code not in used:
            add(code, group="New batch", batch=k["batch"], title=k["title"], turn=k["turn"], why=k["why"])
    old = ("shortlist", "_Clips_", "Research-Ideas")
    unread = [p.name for p in notes if p not in winners + pool + newer and "IG-stories" not in p.name and not any(o in p.name for o in old)]
    return list(out.values()), unread


def inbox():
    """Every note in the Idea inbox: its summary and first few insights, never the whole note."""
    out = []
    for p in sorted(INBOX.glob("*.md"), key=lambda p: (day(p), p.name)):
        text = p.read_text(encoding="utf-8")
        if private(p):
            continue
        def part(name):
            m = re.search(rf"^## {name}\s*$\n(.*?)(?=^## |\Z)", text, re.S | re.M)
            return re.sub(r"^#+ .*$|^-{3,}$", "", m.group(1), flags=re.M).strip() if m else ""
        def meta(name):
            m = re.search(rf"^{name}:\s*(.+)$", text[:1500], re.M)
            return [x.strip().strip('"') for x in m.group(1).strip("[] ").split(",") if x.strip()] if m else []
        paras = [plain(x.replace("\n", " ")) for x in re.split(r"\n\s*\n", part("Summary") or part("The click")) if len(x.strip()) > 50 and not x.strip().endswith(":")]
        points = [plain(m) for m in re.findall(r"^(?:- |\d+\. |\*\*\d+\. )(.+)$", part("Key Insights"), re.M)]
        web = re.search(r"https?://\S+", part("Capture"))
        domain = (meta("domain") or ["Unsorted"])[0]
        out.append({"id": "ws#" + slug(p.stem), "kind": "inbox", "group": domain, "batch": day(p), "title": p.stem, "summary": paras[:2], "points": points[:4],
                    "topics": [domain] + meta("secondary_domains"), "url": web.group(0).rstrip(").,") if web else ""})
    return out


def keep_off(ideas):
    """Drop any paragraph that names a client or anything in keep-off.txt; drop the idea if its title does."""
    words = [p.name for p in (VAULT / "Clients").glob("*") if p.is_dir()] if (VAULT / "Clients").exists() else []
    extra = HERE / "keep-off.txt"
    words += [w.strip() for w in extra.read_text(encoding="utf-8").splitlines() if w.strip()] if extra.exists() else []
    if not words:
        return ideas
    bad = re.compile(r"\b(" + "|".join(map(re.escape, words)) + r")\b", re.I)
    clean = lambda v: "" if isinstance(v, str) and bad.search(v) else [x for x in v if not bad.search(str(x))] if isinstance(v, list) else v
    return [{k: v if k in ("id", "kind", "batch") else clean(v) for k, v in i.items()} for i in ideas if not bad.search(i["title"])]


def stand_in(i):
    text = i.get("hook") or i.get("fact") or i.get("turn") or (i.get("summary") or [""])[0] or i.get("fell") or ""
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
        if re.search(r"^capture_id:", p.read_text(encoding="utf-8")[:900], re.M) and not private(p):
            ideas += captured(p)
    wall, missed = fourthwall()
    notes = inbox()
    unread += missed + ([] if notes else ["the Idea inbox"]) + ([] if wall else ["Fourthwall's ideas"])
    extra = HERE / "extra.json"
    ideas = keep_off(ideas + wall + notes)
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
        i.update(n=mine["n"], line=mine["line"] or stand_in(i), check=bool(mine.get("check") or i.pop("flagged", False)))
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
