import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from scripts import cloud_push as p

class CloudPush(unittest.TestCase):
    def test_published_only(self):
        index = [{'id':'old'}, {'id':'gone','archived':True}, {'id':'new'}, {'id':'../bad'}]
        self.assertEqual(list(p.pending(index, {'old'})), ['new'])
        self.assertFalse(p.ready(index, {'old'}, lambda path: []))
        def get(path):
            return index if path.startswith('published/index') else {'id':'new','scene':{'title':'OK'}}
        self.assertEqual(p.ready(index, {'old'},get), {'new':{'title':'OK'}})
        self.assertFalse(p.ready(index, {'old','new'}, get))

    def test_endpoints(self):
        sub = {'endpoint':'https://web.push.apple.com/id', 'keys':{'auth':'a','p256dh':'b'}}
        self.assertTrue(p.valid(sub))
        for host in ['localhost','web.push.apple.com.invalid','web.push.apple.com@other.com']:
            self.assertFalse(p.valid(dict(sub, endpoint='https://'+host+'/id')))

    def test_expiry_and_success(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(p,'run_node') as node:
            node.return_value='Removed expired subscription (410)'
            with self.assertRaises(RuntimeError):
                p.send(Path(tmp), [], 'T', 'B', p.SITE)
            node.return_value='Sent (201) to web.push.apple.com'
            p.send(Path(tmp), [], 'T', 'B', p.SITE)
            self.assertEqual(json.loads(node.call_args.args[-1])['url'],p.SITE)
