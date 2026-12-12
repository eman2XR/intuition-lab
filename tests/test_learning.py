import json
import tempfile
import unittest
from pathlib import Path

from lab import learning

ROOT = Path(__file__).resolve().parents[1]


def tiny(picks=()):
    return {'branches': [
        {'id': 'math', 'title': 'Maths', 'place': 'roots', 'nodes': [{'id': 'algebra', 'title': 'Algebra', 'level': 'gap', 'guides': []}]},
        {'id': 'matter', 'title': 'Matter', 'nodes': [
            {'id': 'atoms', 'title': 'Atoms', 'level': 'new', 'guides': []},
            {'id': 'charge', 'title': 'Charge', 'level': 'gap', 'guides': []},
            {'id': 'quarks', 'title': 'Quarks', 'level': 'good', 'guides': []}]}],
        'priorities': ['quarks', 'atoms'], 'mix_every': 5, 'picks': list(picks), 'watched': [], 'journal': []}


class LearningTreeTest(unittest.TestCase):
    def test_site_tree_is_consistent(self):
        doc = learning.load(ROOT)
        ids = [n['id'] for b in doc['branches'] for n in b['nodes']]
        self.assertEqual(len(ids), len(set(ids)))
        listed = learning.published(ROOT)
        for b in doc['branches']:
            self.assertTrue(b['title'] and b['nodes'])
            for n in b['nodes']:
                self.assertIn(n['level'], learning.LEVELS)
                for g in n['guides']:
                    self.assertIn(g, listed, f'{n["id"]} names a guide that is not listed: {g}')
        self.assertTrue(set(doc['priorities']) <= set(ids))
        self.assertTrue(doc['crown'])
        self.assertEqual(doc['next'], learning.next_pick(doc))

    def test_priority_order_then_gaps_with_roots_last(self):
        doc = tiny()
        self.assertEqual(learning.next_pick(doc)['concept'], 'atoms')  # quarks is understood
        doc['branches'][1]['nodes'][0]['guides'] = ['g1']
        self.assertEqual(learning.next_pick(doc)['concept'], 'charge')  # a gap before the roots' gap
        doc['branches'][1]['nodes'][1]['guides'] = ['g2']
        self.assertEqual(learning.next_pick(doc)['concept'], 'algebra')

    def test_something_unrelated_every_few_guides(self):
        tree = [{'guide': f'g{i}', 'concepts': ['atoms']} for i in range(4)]
        self.assertEqual(learning.next_pick(tiny(tree))['kind'], 'unrelated')
        self.assertNotEqual(learning.next_pick(tiny(tree[:3]))['kind'], 'unrelated')
        self.assertNotEqual(learning.next_pick(tiny([*tree, {'guide': 'x', 'concepts': []}]))['kind'], 'unrelated')

    def test_beyond_themes_take_turns_and_asks_come_first(self):
        doc = tiny([{'guide': 'a', 'concepts': ['atoms']}, {'guide': 'b', 'concepts': ['charge']}])
        doc['mix_every'] = 3
        doc['beyond'] = [{'id': 'mind', 'title': 'Mind', 'hooks': ['What dreams might be for'], 'guides': []},
                         {'id': 'ai', 'title': 'AI', 'hooks': ['How networks learn'], 'guides': []}]
        p = learning.next_pick(doc)
        self.assertEqual((p['kind'], p['theme'], p['hook']), ('beyond', 'mind', 'What dreams might be for'))
        doc['picks'] += [{'guide': 'c', 'concepts': [], 'beyond': 'mind'}, {'guide': 'd', 'concepts': ['atoms']}, {'guide': 'e', 'concepts': ['atoms']}]
        self.assertEqual(learning.next_pick(doc)['theme'], 'ai')
        learning.ask(doc, '  Why is   the sky dark? ', 'talk #3')
        learning.ask(doc, 'why is the sky dark', 'again')
        self.assertEqual(len(doc['asks']), 1)
        self.assertEqual(learning.next_pick(doc), {'kind': 'ask', 'question': 'Why is the sky dark?', 'reason': 'The owner asked for it.'})
        kinds = [q['kind'] for q in learning.queue(doc, 4)]
        self.assertEqual(kinds[0], 'ask')
        self.assertEqual(len(doc['asks']), 1)  # the look-ahead leaves the real document alone

    def test_cover_assess_and_watched_issues(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'web' / 'published').mkdir(parents=True)
            (root / 'web' / 'published' / 'index.json').write_text(json.dumps([{'id': '20261201T101010-atoms'}, {'id': '20261202T101010-old', 'archived': True}]))
            doc = tiny()
            learning.cover(doc, '20261201T101010-atoms', ['atoms'], root)
            self.assertEqual(doc['branches'][1]['nodes'][0]['guides'], ['20261201T101010-atoms'])
            self.assertEqual(doc['picks'][-1]['concepts'], ['atoms'])
            with self.assertRaises(ValueError):
                learning.cover(doc, '20261202T101010-nope', [], root)
            with self.assertRaises(ValueError):
                learning.cover(doc, '20261201T101010-atoms', ['nope'], root)
            doc['beyond'] = [{'id': 'curious', 'title': 'Curiosities', 'hooks': ['What are atoms made of?', 'Slippery ice'], 'guides': []}]
            (root / 'web' / 'published' / 'index.json').write_text(json.dumps([{'id': '20261201T101010-atoms', 'question': 'What are atoms made of?'}]))
            learning.ask(doc, 'What are atoms made of?')
            learning.cover(doc, '20261201T101010-atoms', ['atoms', 'beyond:curious', 'ask'], root)
            self.assertEqual(doc['beyond'][0]['hooks'], ['Slippery ice'])
            self.assertEqual(doc['asks'], [])
            self.assertEqual(doc['picks'][-1]['beyond'], 'curious')
            with self.assertRaises(ValueError):
                learning.cover(doc, '20261201T101010-atoms', ['beyond:nope'], root)
            learning.assess(doc, 'atoms', 'good', 'Explained why electrons do not fall in, in their own words.')
            self.assertEqual(doc['branches'][1]['nodes'][0]['level'], 'good')
            self.assertEqual(doc['journal'][-1]['from'], 'new')
            with self.assertRaises(ValueError):
                learning.assess(doc, 'atoms', 'good', ' ')
            calls = []

            def runner(cmd, **kw):
                calls.append(cmd)
                body = '<!-- intuition-watched -->\nguides:\n- 20261201T101010-atoms\n- 20261202T101010-old\n- 20261204T101010-photon\n- not-a-guide'
                return type('R', (), {'stdout': json.dumps([{'number': 7, 'body': body, 'createdAt': '2026-12-03T10:00:00Z'}]) if 'list' in cmd else ''})()
            (root / 'web' / 'drafts').mkdir(parents=True, exist_ok=True)
            (root / 'web' / 'drafts' / 'index.json').write_text(json.dumps([{'id': '20261204T101010-photon'}]))
            added = learning.sync(doc, runner=runner, root=root)
            self.assertEqual(added, [{'guide': '20261201T101010-atoms', 'at': '2026-12-03'}, {'guide': '20261204T101010-photon', 'at': '2026-12-03'}])
            self.assertIn('close', calls[-1])
            self.assertEqual(learning.sync(doc, runner=runner, root=root), [])
            (root / 'web' / 'learning.json').write_text('{}')
            learning.save(doc, root)
            self.assertIn('next', json.loads((root / 'web' / 'learning.json').read_text()))


if __name__ == '__main__':
    unittest.main()
