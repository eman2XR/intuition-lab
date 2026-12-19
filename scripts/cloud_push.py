"""Post-deployment Web Push for Intuition Lab. Only public guide IDs enter the ledger."""
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
REPO = 'eman2XR/intuition-lab'
SITE = 'https://eman2xr.github.io/intuition-lab/'
BRANCH = 'lab-push-state'
LEDGER = 'contents/announced.json'
MARK = '<!-- intuition-push -->'
HOSTS = {'web.push.apple.com', 'fcm.googleapis.com', 'updates.push.services.mozilla.com',
         'push.services.mozilla.com', 'android.googleapis.com'}


def api(path, data=None, method=None, missing=False):
    request = urllib.request.Request('https://api.github.com/repos/' + REPO + '/' + path,
        data=json.dumps(data).encode() if data is not None else None, method=method,
        headers={'Authorization': 'Bearer ' + os.environ['GH_TOKEN'], 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            return json.load(response)
    except urllib.error.HTTPError as exc:
        if missing and exc.code == 404:
            return None
        raise


def live(path):
    url = SITE + path + '?fresh=' + str(time.time_ns())
    with urllib.request.urlopen(url, timeout=15) as response:
        return json.load(response)


def valid(sub):
    endpoint = sub.get('endpoint', '')
    match = re.fullmatch(r'https://([a-z0-9.-]+)/[^\s#]+', endpoint)
    return bool(match and match[1] in HOSTS and
                all(sub.get('keys', {}).get(k) for k in ('auth', 'p256dh')))


def pending(index, seen):
    return {e['id']: e for e in index if not e.get('archived') and e['id'] not in seen
            and re.fullmatch(r'[a-zA-Z0-9_-]+', e['id'])}


def ready(index, seen, get=live):
    wanted = pending(index, seen)
    if not wanted:
        return {}
    published = pending(get('published/index.json'), seen)
    result = {}
    for key in wanted.keys() & published.keys():
        record = get('published/' + key + '/record.json')
        if record.get('id') == key:
            result[key] = record['scene']
    return result


def run_node(*args):
    result = subprocess.run(['node', str(ROOT / 'scripts/push.mjs'), *map(str, args)],
                            capture_output=True, text=True, timeout=100,
                            env={'PATH': os.environ['PATH']})
    if result.returncode:
        raise RuntimeError('Push operation failed. Check subscription and signing key.')
    return result.stdout


def send(folder, devices, title, body, url):
    (folder / 'push-subscriptions.json').write_text(json.dumps(devices))
    output = run_node('send', folder, json.dumps(dict(title=title, body=body, url=url)))
    if not any(line.startswith('Sent (') for line in output.splitlines()):
        raise RuntimeError('No push service accepted delivery. Re-enrol from the installed app.')
    print('Push service accepted the notification.')


def inbox(folder, devices, since):
    # Sealed requests stay on GitHub. Reload closed signups on fresh runners.
    page = 1
    while True:
        rows = api(f'issues?creator=eman2XR&labels=lab%3Apush&state=all&per_page=100&page={page}&since={since}')
        for issue in rows:
            body = issue.get('body') or ''
            if (issue['user']['login'].lower() != 'eman2xr' or 'pull_request' in issue or
                    MARK not in body or issue['created_at'] < since):
                continue
            try:
                sealed = json.loads(body.split('```')[1])
                sub = json.loads(run_node('unseal', folder, json.dumps(sealed)))
                if not valid(sub):
                    raise ValueError()
            except (ValueError, IndexError, TypeError, AttributeError, RuntimeError):
                print('::warning::Ignored invalid device request #' + str(issue['number']))
                continue
            devices.setdefault(sub['endpoint'], sub)
            if issue['state'] == 'open':
                send(folder, [sub], 'Intuition Lab', 'Notifications are on for this device.', SITE)
                api('issues/' + str(issue['number']), {'state': 'closed'}, 'PATCH')
        if len(rows) < 100:
            break
        page += 1


def save(seen, sha):
    payload = dict(message='Record Intuition Lab notification progress', branch=BRANCH,
                   content=base64.b64encode((json.dumps(sorted(seen)) + '\n').encode()).decode())
    if sha:
        payload['sha'] = sha
    return api(LEDGER, payload, 'PUT')['content']['sha']


def process(cfg, folder):
    public = json.loads((ROOT / 'web/push.json').read_text())
    for key, name in [('vapid', 'vapid.json'), ('inbox', 'push-inbox.json')]:
        if cfg[key]['publicKey'] != public['publicKey' if key == 'vapid' else key]:
            raise RuntimeError('The push keys do not match this site.')
        (folder / name).write_text(json.dumps(cfg[key]))
    devices = {d['endpoint']: d for d in cfg['devices'] if valid(d)}
    inbox(folder, devices, cfg['since'])
    if not devices:
        raise RuntimeError('No supported subscriptions.')
    if os.getenv('TEST_PUSH') == 'true':
        send(folder, list(devices.values()), 'Intuition Lab', 'Cloud notifications are working.', SITE)
        return
    index = json.loads((ROOT / 'web/published/index.json').read_text())
    if not api('git/ref/heads/' + BRANCH, missing=True):
        head = api('git/ref/heads/main')['object']['sha']
        api('git/refs', {'ref': 'refs/heads/' + BRANCH, 'sha': head})
    old = api(LEDGER + '?ref=' + BRANCH, missing=True)
    seen = set(json.loads(base64.b64decode(old['content'])) if old else cfg['baseline'])
    sha = old['sha'] if old else save(seen, None)
    for attempt in range(10):
        if not pending(index, seen):
            print('No new public guides.')
            return
        try:
            records = ready(index, seen)
        except (OSError, ValueError):
            records = {}
        for key, scene in sorted(records.items()):
            send(folder, list(devices.values()), scene['title'].replace('\n', ' '),
                 scene.get('subtitle', '')[:180], SITE + '?guide=' + key)
            seen.add(key)
            sha = save(seen, sha)
        if not pending(index, seen):
            return
        time.sleep(15)
    raise RuntimeError('Some new guides are not live yet. Rerun after deployment.')


if __name__ == '__main__':
    raw = os.environ.pop('LAB_PUSH', '')
    if not raw:
        print('::notice::Waiting for one-time setup from the Mac. No push sent.')
    else:
        os.umask(0o077)
        try:
            with tempfile.TemporaryDirectory() as tmp:
                process(json.loads(raw), Path(tmp))
        except Exception as exc:
            print('::error::' + (str(exc) if type(exc) is RuntimeError else type(exc).__name__))
            raise SystemExit(1)
