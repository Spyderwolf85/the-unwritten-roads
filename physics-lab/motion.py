from dataclasses import dataclass
from math import sin, cos, isfinite

@dataclass
class Roller:
    radius: float = .45
    speed: float = 0.
    distance: float = 0.
    angle: float = 0.

    def step(self, dt, slope=0., resistance=.1, drive=0., gravity=9.81):
        if not all(map(isfinite,(dt,slope,resistance,drive,gravity,self.radius,self.speed,self.distance,self.angle))) or not 0 < dt <= .05 or self.radius <= 0 or resistance < 0 or gravity < 0:
            raise ValueError('Invalid rolling parameters')
        # Solid sphere, no slip; resistance is a linear damping approximation.
        acceleration = (gravity*sin(slope)+drive)*5/7
        self.speed = (self.speed+acceleration*dt)/(1+resistance*dt)
        dx = self.speed*dt
        self.distance += dx
        self.angle += dx/self.radius


def traction_limit(mu, gravity=9.81, slope=0.):
    if mu < 0 or gravity < 0:
        raise ValueError('Invalid traction')
    return max(0.,mu*gravity*cos(slope))
