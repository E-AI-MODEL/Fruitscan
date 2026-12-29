"""Audit assertions on frozen receipts, train/holdout separation and paired numeric results."""
import pathlib,json,hashlib,collections,unittest,numpy as np
R=pathlib.Path('/tmp/eai-fruitseg-vnext');W=pathlib.Path('/tmp/eai-light-cache/fruitseg-vnext')
class Audit(unittest.TestCase):
 def setUp(self):self.plan=json.loads((R/'frozen-source-plan.json').read_text())
 def test_group_integrity(self):
  p=self.plan;train=[r for r in p['selected'] if r['split']=='train'];val=[r for r in p['selected'] if r['split']=='validation'];self.assertEqual((len(train),len(val)),(213,76));self.assertEqual((len({r['group'] for r in train}),len({r['group'] for r in val})),(9,3));self.assertTrue({r['group'] for r in train}.isdisjoint(r['group'] for r in val));self.assertTrue({r['near_cluster'] for r in train}.isdisjoint(r['near_cluster'] for r in val));self.assertTrue({r['image_sha256'] for r in train}.isdisjoint(r['image_sha256'] for r in val));self.assertEqual(len(p['within_near_pairs']),266)
 def test_ambiguous_mappings_excluded(self):
  self.assertTrue(set(self.plan['excluded_taxonomy']).isdisjoint({r['source_class'] for r in self.plan['selected']}))
 def test_actual_proposal_frozen_training(self):
  r=json.loads((R/'training-results.json').read_text());self.assertEqual(r['frozen_plan_sha256'],hashlib.sha256((R/'frozen-source-plan.json').read_bytes()).hexdigest());self.assertEqual((r['training_original'],r['training_matched_actual'],r['new_source_training']),(771,604,213));self.assertTrue(r['selected']['qualified']);self.assertEqual(r['selected']['variant'],'clip-geometry');self.assertEqual(r['selected']['cut'],.75);self.assertEqual(r['new_source_groups'],9);self.assertEqual(sum(len(x['new_source_validation_groups']) for x in r['folds']),9)
 def test_new_source_real_proposals(self):
  q=json.loads((R/'new-actual-validation-results.json').read_text());a=q['previous_actual_aligned']['groups'];b=q['new_actual_aligned']['groups'];self.assertEqual((a['Apple_Gala']['correct'],b['Apple_Gala']['correct']),(20,30));self.assertEqual(b['Apple_Gala']['registered'],30);self.assertEqual(b['Apple_Gala']['unmatched_accepted'],2);self.assertEqual(q['new_actual_aligned']['all']['wrong_matched'],0)
 def test_regression_not_a_release(self):
  q=json.loads((R/'source-vnext-fresh-summary.json').read_text());a=q['previous_actual_aligned']['full480+votes'];b=q['new_actual_aligned']['full480+votes'];self.assertEqual((a['correct'],b['correct']),(47,51));self.assertGreater(b['wrong_matched'],a['wrong_matched']);self.assertGreater(b['unmatched_accepted'],a['unmatched_accepted']);self.assertLess(b['correct_registered'],b['supported'])
 def test_javascript_parity(self):
  r=json.loads((R/'parity-report.json').read_text());self.assertEqual(r['vectors'],26);self.assertLess(r['max_abs_probability_error'],1e-10);self.assertFalse(r['requires_mobile_features']);self.assertTrue(r['invalid_contour_rejected'])
if __name__=='__main__':unittest.main()
