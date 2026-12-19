"""Run on the original Mac. No private values go into argv, logs, or the checkout."""
import datetime
import json
import subprocess
from cloud_push import ROOT, REPO, live, valid

state = ROOT / '.lab-state'
def read(path):
    return json.loads(path.read_text())

def gh(*args, **kwargs):
    return subprocess.run(['gh', *args, '-R', REPO], check=True, **kwargs)

public = read(ROOT / 'web/push.json')
cfg = dict(vapid=read(state/'vapid.json'), inbox=read(state/'push-inbox.json'),
           devices=read(state/'push-subscriptions.json'),
           since=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'))
for field, name in [('vapid','publicKey'), ('inbox','inbox')]:
    if not cfg[field].get('privateKey') or cfg[field].get('publicKey') != public[name]:
        raise SystemExit('Key mismatch. Keep the original keys and check the checkout.')
if not cfg['devices'] or not all(valid(d) for d in cfg['devices']):
    raise SystemExit('Missing or unsupported subscription. Check the original device list.')
cfg['baseline'] = [g['id'] for g in live('published/index.json')]
gh('workflow','view','guide-push.yml',stdout=subprocess.DEVNULL)
gh('secret','set','LAB_PUSH',input=json.dumps(cfg).encode())
gh('workflow','run','guide-push.yml','--ref','main','-f','test=true')
print('Test requested. Check the installed app and Actions. Keep the local files for recovery.')
answer = input('Did the Intuition Lab test arrive on your phone? Type yes to disable duplicate local sends: ')
if answer.strip().lower() == 'yes':
    (state/'cloud-push.enabled').touch(mode=0o600)
    print('Guide pushes and device signup now run in GitHub Actions.')
else:
    print('Local sender unchanged. Check the cloud test before the next publication.')
