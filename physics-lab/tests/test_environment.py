import sys,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from environment import *
class Tests(unittest.TestCase):
 def test_drag(self): self.assertEqual(drag(2,1,1),-2); self.assertEqual(drag(-2,1,1),2)
 def test_neutral_swim(self): self.assertAlmostEqual(swim_force(10,.01,0),0)
 def test_thrust(self): self.assertAlmostEqual(swim_force(10,.01,0,10),1)
 def test_pressure(self): self.assertAlmostEqual(pressure(2),19620)
 def test_wave(self): self.assertAlmostEqual(wave_speed(4)**2,39.24)
 def test_ice_energy(self): self.assertEqual(phase_energy(2),668000)
 def test_fire_conservation(self):
  left,burned=fuel_step(2,5,1); self.assertEqual(left+burned,2); self.assertEqual(left,0)
 def test_no_oxygen(self): self.assertEqual(fuel_step(2,5,1,0),(2,0))
 def test_tumble(self): self.assertEqual(angular_acceleration(6,2),3)
 def test_bad_depth(self):
  with self.assertRaises(ValueError): pressure(-1)
