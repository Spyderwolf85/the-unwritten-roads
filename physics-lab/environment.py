"""Scalar reference models, not spatial fluid or combustion solvers."""
from math import isfinite, sqrt

def nonnegative(*xs):
    if any(not isfinite(x) or x<0 for x in xs): raise ValueError('Invalid parameter')

def drag(v,density,area,cd=1):
    nonnegative(density,area,cd)
    if not isfinite(v): raise ValueError('Invalid velocity')
    return -.5*density*area*cd*v*abs(v)

def swim_force(mass,volume,v,thrust=0,density=1000,area=.1,g=9.81):
    nonnegative(mass,volume,density,area,g)
    if mass==0: raise ValueError('Zero mass')
    return (density*volume*g-mass*g+drag(v,density,area)+thrust)/mass

def pressure(depth,density=1000,g=9.81):
    nonnegative(depth,density,g); return depth*density*g

def wave_speed(depth,g=9.81):
    nonnegative(depth,g); return sqrt(g*depth)

def phase_energy(mass,latent_heat=334000):
    nonnegative(mass,latent_heat); return mass*latent_heat

def fuel_step(fuel,rate,dt,oxygen=1):
    nonnegative(fuel,rate,dt,oxygen)
    if oxygen>1: raise ValueError('Oxygen fraction')
    burned=min(fuel,rate*dt*oxygen); return fuel-burned,burned

def angular_acceleration(torque,inertia):
    nonnegative(inertia)
    if inertia==0 or not isfinite(torque): raise ValueError('Invalid rotation')
    return torque/inertia
