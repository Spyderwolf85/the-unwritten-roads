"""Reference point-body physics in SI units, Y up."""
from dataclasses import dataclass
import math

@dataclass
class Body:
    y: float = 1.0
    vy: float = 0.0
    radius: float = 0.1
    restitution: float = 0.7

    def step(self, dt, gravity=9.81):
        if not all(map(math.isfinite, (dt, gravity, self.y, self.vy, self.radius, self.restitution))) or dt <= 0 or gravity < 0 or self.radius <= 0 or not 0 <= self.restitution <= 1:
            raise ValueError("Invalid physical parameters")
        self.vy -= gravity * dt
        self.y += self.vy * dt
        if self.y < self.radius:
            self.y = self.radius
            if self.vy < 0:
                self.vy *= -self.restitution
                if abs(self.vy) < 0.05:
                    self.vy = 0.0

def jump_speed(height, gravity=9.81):
    if height < 0 or gravity <= 0:
        raise ValueError("Invalid jump")
    return math.sqrt(2 * gravity * height)

def buoyant_force(volume, density=1000, gravity=9.81):
    if min(volume, density, gravity) < 0:
        raise ValueError("Invalid buoyancy")
    return volume * density * gravity
