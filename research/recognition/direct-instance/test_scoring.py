"""Regression tests for raw versus admitted assignment (no model or external images)."""
import unittest
import numpy as np
from scoring import assignments,score_instances


def truth(kind='apple',box=(0,0,10,10)):
 return {'kind':kind,'bbox':box,'mask':np.ones((2,2),dtype=bool)}


def proposal(kind='apple',box=(0,0,10,10),score=.8,whole=.8,pixels=(0,1,2,3)):
 return {'kind':kind,'bbox':box,'score':score,'whole':whole,'pixels':pixels}


def score(ps,gt):
 return score_instances(ps,{'gt':gt},.5,.5,classes=['apple','banana','orange','carrot'],grid=2)


class ScoringTests(unittest.TestCase):
 def test_rejected_exact_box_cannot_consume_admitted_match(self):
  ps=[proposal(score=.3),proposal(box=(3,0,13,10))];gt=[truth()]
  self.assertEqual(assignments(ps,gt,.5,.5),({0:0},{1:0},[1]))
  r=score(ps,gt)
  self.assertEqual((r['located'],r['raw_correct'],r['abstained']), (1,1,1))
  self.assertEqual((r['admitted'],r['correct'],r['mask_fit_05']), (1,1,1))
  self.assertEqual(r.get('unknown_admitted',0),0)

 def test_rejected_whole_score_does_not_consume_match(self):
  r=score([proposal(whole=.3),proposal(box=(3,0,13,10),pixels=(0,))],[truth()])
  self.assertEqual((r['correct'],r['mask_iou_sum'],r['mask_fit_05']),(1,.25,0))

 def test_wrong_and_unknown_admissions_are_not_reclassified(self):
  ps=[proposal(score=.1),proposal('banana',(3,0,13,10)),proposal('orange',(40,40,50,50))]
  r=score(ps,[truth()]);self.assertEqual((r['admitted'],r['wrong'],r['unknown_admitted']),(2,1,1));self.assertEqual(r.get('correct',0),0)

 def test_admitted_duplicates_still_match_at_most_once(self):
  ps=[proposal(),proposal(box=(3,0,13,10))];r=score(ps,[truth()]);self.assertEqual((r['correct'],r['unknown_admitted']),(1,1))

 def test_match_class_is_not_used_for_geometry(self):
  ps=[proposal('banana'),proposal(box=(3,0,13,10))];r=score(ps,[truth()]);self.assertEqual((r['wrong'],r['unknown_admitted']),(1,1));self.assertEqual(r.get('correct',0),0)

 def test_no_targets_or_no_proposals(self):
  self.assertEqual(score([proposal()],[])['unknown_admitted'],1)
  self.assertEqual(score([], [truth()])['located'],0)
  self.assertEqual(score([proposal(score=.1)], [truth()])['admitted'],0)

 def test_maximum_cardinality_and_non_target_truth(self):
  ps=[proposal('apple',(3,0,13,10)),proposal('banana',(0,0,10,10))]
  gt=[truth('banana',(0,0,10,10)),truth('pear',(6,0,16,10))]
  r=score(ps,gt);self.assertEqual((r['located'],r['correct'],r['wrong']),(1,1,1))

if __name__=='__main__':unittest.main()
