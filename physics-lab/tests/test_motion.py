import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import unittest
from motion import Roller, traction_limit

class MotionTests(unittest.TestCase):
    def test_rest(self):
        r=Roller(); r.step(.01); self.assertEqual(r.distance,0)
    def test_slope(self):
        r=Roller(); r.step(.01,slope=.3); self.assertGreater(r.speed,0)
    def test_rotation(self):
        r=Roller(speed=2); r.step(.01); self.assertAlmostEqual(r.angle*r.radius,r.distance)
    def test_braking(self):
        r=Roller(speed=2); r.step(.01,resistance=2); self.assertLess(r.speed,2)
    def test_ice(self):
        self.assertLess(traction_limit(.05),traction_limit(.8))
    def test_invalid(self):
        with self.assertRaises(ValueError): Roller().step(0)
