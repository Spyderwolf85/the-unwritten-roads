import sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from core import Body, jump_speed, buoyant_force

class PhysicsTests(unittest.TestCase):
    def test_gravity(self):
        b = Body(y=100)
        b.step(.1)
        self.assertAlmostEqual(b.vy, -.981)
    def test_floor(self):
        b = Body(y=.1, vy=-2, restitution=.5)
        b.step(.01)
        self.assertEqual(b.y, .1)
        self.assertGreater(b.vy, 0)
    def test_jump(self):
        self.assertAlmostEqual(jump_speed(2)**2, 39.24)
    def test_buoyancy(self):
        self.assertAlmostEqual(buoyant_force(.001), 9.81)
    def test_invalid(self):
        with self.assertRaises(ValueError):
            Body().step(0)
