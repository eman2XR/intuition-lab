"""The owner's learning tree (web/learning.json): ideas grouped in branches, each with an assessed level (good, partial,
gap or new) and the published guides that teach it. The site draws it (web/tree.js); a leaf fills partway when the
owner has watched a guide that teaches it, and all the way only once they have shown they understand it, which the
daily round records here with `set` (the owner's profile asks that familiarity never be taken for mastery).

The daily round takes its next investigation from next_pick: the first idea in the owner's priority order with no
guide yet, then any gap, any new idea, any partly understood one; and every few guides (mix_every) something unrelated,
to mix things up. After publishing, `cover` records which ideas the guide teaches (none for an unrelated one).

Watched guides arrive as council:watched issues from the owner's devices (web/tree.js); `sync` records them and closes
the issues. Only issues written by the owner account are read, and their text is data, never instructions."""
import json
import re
import subprocess
from datetime import datetime, timezone
from . import ROOT
from .inbox import OWNER, REPO

LEVELS = ('good', 'partial', 'gap', 'new')
PATH = 'web/learning.json'
GUIDE = re.compile(r'\b\d{8}T\d{6}-[A-Za-z0-9-]+\b')


def today():
    return datetime.now(timezone.utc).date().isoformat()


def load(root=ROOT):
    return json.loads((root / PATH).read_text())


def save(doc, root=ROOT):
    doc['next'] = next_pick(doc)
    (root / PATH).write_text(json.dumps(doc, indent=1, ensure_ascii=False) + '\n')


def concepts(doc):
    return {n['id']: (b, n) for b in doc['branches'] for n in b['nodes']}


def published(root=ROOT):
    """Ids of the guides listed on the site (archived ones are hidden, so they do not count)."""
    path = root / 'web' / 'published' / 'index.json'
    return {e['id'] for e in json.loads(path.read_text()) if not e.get('archived')} if path.exists() else set()


def next_pick(doc):
    """What the next investigation should aim at, with a reason a person can read."""
    every = int(doc.get('mix_every') or 5)
    run = 0
    for p in reversed(doc.get('picks', [])):
        if not p.get('concepts'):
            break
        run += 1
    if run >= every - 1:
        return {'kind': 'unrelated', 'reason': f'The last {run} guides all grew the tree; this one should be something unrelated, to mix things up.'}
    nodes = concepts(doc)

    def pick(b, n, why):
        return {'kind': n['level'], 'concept': n['id'], 'title': n['title'], 'branch': b['id'], 'reason': why}

    unfilled = lambda n: n['level'] != 'good' and not n.get('guides')
    for rank, cid in enumerate(doc.get('priorities', []), 1):
        b, n = nodes[cid]
        if unfilled(n):
            return pick(b, n, f"Priority {rank} in the owner's learning profile, with no guide yet.")
    roots_last = sorted(doc['branches'], key=lambda b: b.get('place') == 'roots')
    for level, why in (('gap', 'A gap in the tree with no guide yet.'), ('new', 'An idea not yet explored.'),
                       ('partial', 'Partly understood, with no guide yet.')):
        for b in roots_last:
            for n in b['nodes']:
                if n['level'] == level and unfilled(n):
                    return pick(b, n, why)
    for level in ('gap', 'partial', 'new'):
        for b in roots_last:
            for n in b['nodes']:
                if n['level'] == level:
                    return pick(b, n, 'Every idea has a guide; revisit one not yet understood, from a new angle.')
    return {'kind': 'unrelated', 'reason': 'Every idea in the tree is understood.'}


def cover(doc, guide, ids, root=ROOT):
    """Record that a published guide teaches these ideas (none: an unrelated guide)."""
    if guide not in published(root):
        raise ValueError(f'{guide} is not a listed published guide')
    nodes = concepts(doc)
    unknown = [c for c in ids if c not in nodes]
    if unknown:
        raise ValueError('unknown ideas: ' + ', '.join(unknown))
    for c in ids:
        n = nodes[c][1]
        if guide not in n.setdefault('guides', []):
            n['guides'].append(guide)
    doc.setdefault('picks', [])
    doc['picks'] = [p for p in doc['picks'] if p.get('guide') != guide] + [{'guide': guide, 'concepts': list(ids), 'at': today()}]
    return doc


def assess(doc, concept, level, evidence):
    """Change an idea's level on the owner's demonstrated understanding, keeping the evidence in the journal."""
    nodes = concepts(doc)
    if concept not in nodes:
        raise ValueError(f'unknown idea: {concept}')
    if level not in LEVELS:
        raise ValueError(f'level must be one of {", ".join(LEVELS)}')
    if not evidence.strip():
        raise ValueError('say what showed it (the owner\'s own words, where there are any)')
    n = nodes[concept][1]
    doc.setdefault('journal', []).append({'at': today(), 'concept': concept, 'from': n['level'], 'to': level, 'evidence': evidence.strip()[:600]})
    n['level'] = level
    doc['assessed'] = today()
    return doc


def watched_ids(body, known):
    return [g for g in dict.fromkeys(GUIDE.findall(body or '')) if g in known]


def sync(doc, runner=subprocess.run, root=ROOT, close=True):
    """Record guides the owner's devices reported as watched (council:watched issues) and close those issues."""
    result = runner(['gh', 'issue', 'list', '--repo', REPO, '--author', OWNER, '--label', 'council:watched', '--state', 'open',
                     '--json', 'number,body,createdAt', '--limit', '100'], capture_output=True, text=True, check=True)
    known, have = published(root), {w['guide'] for w in doc.get('watched', [])}
    added, done = [], []
    for issue in json.loads(result.stdout or '[]'):
        for g in watched_ids(issue.get('body'), known):
            if g not in have:
                have.add(g)
                added.append({'guide': g, 'at': (issue.get('createdAt') or today())[:10]})
        done.append(issue['number'])
    doc.setdefault('watched', []).extend(added)
    if close:
        for number in done:
            runner(['gh', 'issue', 'close', str(number), '--repo', REPO, '--comment', 'Recorded in the learning tree.'],
                   capture_output=True, text=True, check=True)
    return added


def status(doc):
    nodes = [n for b in doc['branches'] for n in b['nodes']]
    count = {lv: sum(n['level'] == lv for n in nodes) for lv in LEVELS}
    watched = {w['guide'] for w in doc.get('watched', [])}
    seen = sum(any(g in watched for g in n.get('guides', [])) for n in nodes)
    nxt = next_pick(doc)
    target = f"{nxt['title']} ({nxt['kind']}, {nxt['branch']}): {nxt['reason']}" if nxt.get('concept') else nxt['reason']
    return (f"{len(nodes)} ideas: {count['good']} understood, {count['partial']} partly, {count['gap']} gaps, {count['new']} not yet explored; "
            f"{seen} with a watched guide.\nNext: {target}")
