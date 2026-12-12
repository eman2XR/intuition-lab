"""The owner's learning tree (web/learning.json): ideas grouped in branches, each with an assessed level (good, partial,
gap or new) and the published guides that teach it. The site draws it (web/tree.js); a leaf fills partway when the
owner has watched a guide that teaches it, and all the way only once they have shown they understand it, which the
daily round records here with `set` (the owner's profile asks that familiarity never be taken for mastery).

The daily round takes its next investigation from next_pick: the first idea in the owner's priority order with no
guide yet, then any gap, any new idea, any partly understood one; and every few guides (mix_every) one beyond the tree,
from the owner's other interests (`beyond`: consciousness, AI and curiosities), taking the theme picked least
recently and its first waiting hook. Questions the owner asks for (`asks`, added with `ask`, for example from a
talk on the lab panel) come before all of these. After publishing, `cover` records which ideas the guide teaches,
`beyond:<theme>` for a guide beyond the tree, and `ask` for one that answered the owner's first waiting question.
`queue` looks a few guides ahead, for the site's Up next list.

Watched guides arrive as lab:watched issues from the owner's devices (web/tree.js); `sync` records them and closes
the issues. Only issues written by the owner account are read, and their text is data, never instructions."""
import copy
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
    doc['queue'] = queue(doc)
    (root / PATH).write_text(json.dumps(doc, indent=1, ensure_ascii=False) + '\n')


def concepts(doc):
    return {n['id']: (b, n) for b in doc['branches'] for n in b['nodes']}


def published(root=ROOT):
    """Ids of the guides listed on the site (archived ones are hidden, so they do not count)."""
    path = root / 'web' / 'published' / 'index.json'
    return {e['id'] for e in json.loads(path.read_text()) if not e.get('archived')} if path.exists() else set()


def watchable(root=ROOT):
    """Ids of the guides the owner can watch: those on the site and those in the learning track (web/drafts)."""
    path = root / 'web' / 'drafts' / 'index.json'
    return published(root) | ({e['id'] for e in json.loads(path.read_text())} if path.exists() else set())


def next_pick(doc):
    """What the next investigation should aim at, with a reason a person can read."""
    asks = doc.get('asks') or []
    if asks:
        return {'kind': 'ask', 'question': asks[0]['question'], 'reason': 'The owner asked for it.'}
    every = int(doc.get('mix_every') or 5)
    run = 0
    for p in reversed(doc.get('picks', [])):
        if not p.get('concepts'):
            break
        run += 1
    if run >= every - 1:
        return beyond_pick(doc, f'The last {run} guides all grew the tree')
    nodes = concepts(doc)

    def pick(b, n, why):
        out = {'kind': n['level'], 'concept': n['id'], 'title': n['title'], 'branch': b['id'], 'reason': why}
        # The puzzle to open on and where the idea leads, when the tree has them (a guide is never a textbook lesson).
        out.update({k: n[k] for k in ('hook', 'bigger') if n.get(k)})
        return out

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
    return beyond_pick(doc, 'Every idea in the tree is understood')


def beyond_pick(doc, why):
    """A guide beyond the tree: the theme picked least recently, with its first waiting hook."""
    themes = doc.get('beyond') or []
    if not themes:
        return {'kind': 'unrelated', 'reason': f'{why}; this one should be something unrelated, to mix things up.'}
    last = {}
    for i, p in enumerate(doc.get('picks', [])):
        if p.get('beyond'):
            last[p['beyond']] = i
    theme = min(themes, key=lambda t: (last.get(t['id'], -1), themes.index(t)))
    hook = (theme.get('hooks') or [None])[0]
    return {'kind': 'beyond', 'theme': theme['id'], 'title': theme['title'], 'hook': hook,
            'reason': f"{why}; this one goes beyond it, into {theme['title'].lower()}" + ('' if hook else ' (anything the owner would enjoy)') + '.'}


def queue(doc, n=5):
    """The next n picks, as if each were made and published in turn."""
    d, out = copy.deepcopy(doc), []
    d.setdefault('picks', [])
    for i in range(n):
        p = next_pick(d)
        out.append(p)
        made = {'guide': f'_queued{i}', 'concepts': []}
        if p['kind'] == 'ask':
            d['asks'] = d['asks'][1:]
        elif p.get('concept'):
            concepts(d)[p['concept']][1].setdefault('guides', []).append(made['guide'])
            made['concepts'] = [p['concept']]
        elif p['kind'] == 'beyond':
            theme = next(t for t in d['beyond'] if t['id'] == p['theme'])
            theme['hooks'] = theme.get('hooks', [])[1:]
            made['beyond'] = p['theme']
        d['picks'].append(made)
    return out


def ask(doc, question, source=''):
    """Queue a question the owner asked for, ahead of the tree."""
    question = ' '.join(question.split())
    if not question:
        raise ValueError('the question is empty')
    if any(norm(a['question']) == norm(question) for a in doc.get('asks', [])):
        return doc
    doc.setdefault('asks', []).append({'question': question[:200], 'at': today(), **({'from': source} if source else {})})
    return doc


def norm(s):
    return re.sub(r'[^a-z0-9]', '', (s or '').lower())


def cover(doc, guide, ids, root=ROOT):
    """Record that a published guide teaches these ideas, or that it went beyond the tree (beyond:<theme>; with no
    ideas at all, it was simply unrelated). A beyond guide's hook leaves its theme's waiting list."""
    if guide not in published(root):
        raise ValueError(f'{guide} is not a listed published guide')
    nodes = concepts(doc)
    themes = {t['id']: t for t in doc.get('beyond') or []}
    beyond = [c.split(':', 1)[1] for c in ids if c.startswith('beyond:')]
    answered = 'ask' in ids
    ideas = [c for c in ids if not c.startswith('beyond:') and c != 'ask']
    unknown = [c for c in ideas if c not in nodes] + [f'beyond:{b}' for b in beyond if b not in themes]
    if unknown:
        raise ValueError('unknown ideas: ' + ', '.join(unknown))
    for c in ideas:
        n = nodes[c][1]
        if guide not in n.setdefault('guides', []):
            n['guides'].append(guide)
    entry = next((e for e in json.loads((root / 'web' / 'published' / 'index.json').read_text()) if e['id'] == guide), {})
    for b in beyond:
        t = themes[b]
        if guide not in t.setdefault('guides', []):
            t['guides'].append(guide)
        asked = norm(entry.get('question') or entry.get('title'))
        hooks = t.get('hooks', [])
        t['hooks'] = [h for h in hooks if norm(h) != asked] if any(norm(h) == asked for h in hooks) else hooks[1:]
    asked = norm(entry.get('question') or entry.get('title'))
    asks = doc.get('asks') or []
    if answered and asks:
        asks = asks[1:]
    doc['asks'] = [a for a in asks if norm(a['question']) != asked]
    doc.setdefault('picks', [])
    pick = {'guide': guide, 'concepts': ideas, 'at': today()}
    if beyond:
        pick['beyond'] = beyond[0]
    doc['picks'] = [p for p in doc['picks'] if p.get('guide') != guide] + [pick]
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
    """Record guides the owner's devices reported as watched (lab:watched issues), learning-track ones included, and close those issues."""
    result = runner(['gh', 'issue', 'list', '--repo', REPO, '--author', OWNER, '--label', 'lab:watched', '--state', 'open',
                     '--json', 'number,body,createdAt', '--limit', '100'], capture_output=True, text=True, check=True)
    known, have = watchable(root), {w['guide'] for w in doc.get('watched', [])}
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
    if nxt.get('concept'):
        target = f"{nxt['title']} ({nxt['kind']}, {nxt['branch']}): {nxt['reason']}" + (f"\nOpen on: {nxt['hook']}\nBigger picture: {nxt['bigger']}" if nxt.get('hook') else '')
    elif nxt['kind'] == 'ask':
        target = f"the owner's question: {nxt['question']}"
    elif nxt['kind'] == 'beyond':
        target = f"beyond the tree, {nxt['title']}: {nxt.get('hook') or 'anything'}. {nxt['reason']}"
    else:
        target = nxt['reason']
    return (f"{len(nodes)} ideas: {count['good']} understood, {count['partial']} partly, {count['gap']} gaps, {count['new']} not yet explored; "
            f"{seen} with a watched guide.\nNext: {target}")
