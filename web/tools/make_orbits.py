"""Write the relay orbit used by the app and the REBOUND runs its tests use.

Run from the repository root:  python web/tools/make_orbits.py
Needs the packages in requirements.txt (Manim is not used).
"""

import json
import sys
from pathlib import Path

import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import fsolve

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

import frames  # noqa: E402
import physics  # noqa: E402
import rebound_sim  # noqa: E402

MU = physics.mass_ratio(1.0, 0.0123)
KM = 384400.0
UNIT_DAYS = 27.3217 / (2 * np.pi)
MS = KM * 1000 / (UNIT_DAYS * 86400)


def motion(_t, s):
    x, y, z, vx, vy, vz = s
    a = (1 - MU) / ((x + MU) ** 2 + y * y + z * z) ** 1.5
    b = MU / ((x - 1 + MU) ** 2 + y * y + z * z) ** 1.5
    return [
        vx,
        vy,
        vz,
        2 * vy + x - a * (x + MU) - b * (x - 1 + MU),
        -2 * vx + y - (a + b) * y,
        -(a + b) * z,
    ]


def half_lap(x, z, vy):
    def crossing(_t, s):
        return s[1]

    crossing.terminal = True
    crossing.direction = 1
    sol = solve_ivp(
        motion, (0, 4), [x, 0, z, 0, vy, 0], method="DOP853",
        rtol=1e-12, atol=1e-14, events=crossing,
    )
    return sol.t[-1], sol.y[:, -1]


def halo(height):
    """Follow the L2 halo family up from a nearly flat orbit to `height`."""
    x, vy = 1.1807, -0.1571
    for z in np.linspace(0.014, height, 24):
        def off(p, z=z):
            _, end = half_lap(p[0], z, p[1])
            return [end[3], end[5]]

        x, vy = fsolve(off, [x, vy], xtol=1e-13)
    return x, height, vy, 2 * half_lap(x, height, vy)[0]


def rebound_run(start, days, samples):
    """The same probe in REBOUND, brought back into the turning frame."""
    x, y, z, vx, vy, vz = start
    sim = rebound_sim.build_simulation(MU, 1.0123, 1.0)
    omega = physics.orbital_angular_velocity(1.0123, 1.0)
    sim.add(
        m=0.0, x=x, y=y, z=z,
        vx=omega * (vx - y), vy=omega * (vy + x), vz=omega * vz,
    )
    out = []
    for t in np.linspace(0, days / UNIT_DAYS / omega, samples):
        sim.integrate(t)
        p = sim.particles[2]
        flat = frames.to_rotating_frame(np.array([t]), np.array([[p.x, p.y]]), omega)[0]
        out.append([float(flat[0]), float(flat[1]), float(p.z)])
    return out


def push(point, speed, degrees):
    x, y = physics.all_lagrange_points(MU)[point]
    a = np.radians(degrees)
    return [float(x), float(y), 0.0, speed / MS * np.cos(a), speed / MS * np.sin(a), 0.0]


if __name__ == "__main__":
    x, z, vy, lap = halo(0.074)
    orbit = {"x": x, "z": z, "vy": vy, "lapDays": lap * UNIT_DAYS}
    (ROOT / "web/src/relay-orbit.json").write_text(json.dumps(orbit, indent=2) + "\n")

    cases = [
        {"name": "star from L1", "start": push("L1", 170, -120), "days": 75},
        {"name": "drifting near L4", "start": push("L4", 50, 0), "days": 120},
        {"name": "relay behind the Moon", "start": [x, 0, z, 0, vy, 0], "days": 14},
    ]
    for case in cases:
        case["path"] = rebound_run(case["start"], case["days"], 25)
    points = {k: [float(a), float(b)] for k, (a, b) in physics.all_lagrange_points(MU).items()}
    fixture = {"points": points, "cases": cases}
    (ROOT / "web/test/fixtures/rebound.json").write_text(json.dumps(fixture, indent=1) + "\n")
    print(orbit)
