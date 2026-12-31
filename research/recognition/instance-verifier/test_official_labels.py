import unittest
from pathlib import Path
from official_labels import resolve,selected,verify_source
class SourceMapTest(unittest.TestCase):
 def test_mapping(self):
  self.assertEqual(resolve('/m/015x4r'),'cucumber')
  self.assertEqual(resolve('m015x4r'),'cucumber')
  self.assertEqual(resolve('/m/07j87'),'tomato')
  self.assertEqual(selected(['apple','banana','orange','carrot'],bare=True),{'m014j1m':'apple','m09qck':'banana','m0cyhj_':'orange','m0fj52s':'carrot'})
 def test_unknown(self):
  with self.assertRaises(KeyError):resolve('mdoesnotexist')
  with self.assertRaises(ValueError):selected(['dragonfruit'])
 def test_wrong_version(self):
  with self.assertRaises(ValueError):verify_source(b'/m/015x4r,Tomato')
 def test_source_if_retained(self):
  p=Path(__file__).with_name('official-class-descriptions.csv')
  if not p.exists():self.skipTest('private exact source receipt not materialized')
  self.assertTrue(verify_source(p.read_bytes()))
if __name__=='__main__':unittest.main()
