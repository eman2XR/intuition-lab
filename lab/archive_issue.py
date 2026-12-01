"""Apply one owner archive, restore or feature request straight from its GitHub issue event, so the Archive and
Feature buttons on a guide take effect in a minute or two instead of at the next daily run. Run by .github/workflows/archive.yml as
`python -m lab.archive_issue "$GITHUB_EVENT_PATH"`. Any request this misses stays open and the daily run applies it
(lab.daily.apply_archive)."""
import json
import os
import subprocess
import sys
from datetime import date
from pathlib import Path
from . import ROOT
from .daily import GUIDE_RE, apply_archive, is_draft
from .inbox import KINDS, OWNER, REPO, comment


def request_from_event(event):
    """The archive or restore request in an issue event, or None when the event is not the owner's own open request."""
    issue = event.get('issue') or {}
    if (issue.get('user') or {}).get('login') != OWNER or (event.get('sender') or {}).get('login') != OWNER:
        return None
    if issue.get('state') != 'open' or not isinstance(issue.get('number'), int):
        return None
    kinds = [KINDS.get(label.get('name')) for label in issue.get('labels', [])]
    kind = next((k for k in kinds if k in ('archive', 'unarchive', 'feature')), None)
    if not kind:
        return None
    return {'number': issue['number'], 'kind': kind, 'title': str(issue.get('title', ''))[:200],
            'body': (issue.get('body') or '')[:800], 'curriculum': None}


def still_open(number, runner=subprocess.run):
    """Whether the issue is still open now; an issue opened with a label fires two events, and the second must not
    apply the request again."""
    try:
        state = runner(['gh', 'issue', 'view', str(number), '--repo', REPO, '--json', 'state', '-q', '.state'],
                       text=True, capture_output=True, check=True, timeout=60).stdout.strip()
    except Exception:
        return True
    return state == 'OPEN'


def main(event_path, root=ROOT):
    request = request_from_event(json.loads(Path(event_path).read_text()))
    if request is None or not still_open(request['number']):
        print('Nothing to apply: not an open archive or restore request from the owner.', flush=True)
        return 0
    match = GUIDE_RE.search(request['body'])
    if request['kind'] == 'feature' and match and is_draft(root, match.group(1)):
        comment(request['number'], 'Received. This guide is in your learning track, so featuring it means publishing it to '
                'the main page; the next session round does that and closes this issue.')
        print('A learning-track guide to publish: left open for the session round.', flush=True)
        return 0
    notes = apply_archive([request], root, date.today().isoformat())
    print(' '.join(notes) or 'The request was answered without a change.', flush=True)
    # The workflow republishes the site only when a guide actually changed.
    if notes and os.environ.get('GITHUB_OUTPUT'):
        with open(os.environ['GITHUB_OUTPUT'], 'a', encoding='utf-8') as output:
            output.write('changed=true\n')
    return 0


if __name__ == '__main__':
    raise SystemExit(main(sys.argv[1]))
