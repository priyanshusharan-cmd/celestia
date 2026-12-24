<div align="center">

<img src="../assets/readme/hero.svg" alt="Celestia" width="100%"/>

# Celestia user manual

How to run every experiment, read every number and fix what goes wrong.

[Open the 3D app](https://priyanshusharan-cmd.github.io/celestia/) · [Open the lab](https://celestia-website.onrender.com) · [README](../README.md) · [Privacy](PRIVACY_POLICY.md) · [Terms](TERMS_AND_CONDITIONS.md)

</div>

## Contents

1. [Two apps, one physics](#1-two-apps-one-physics)
2. [The idea in five minutes](#2-the-idea-in-five-minutes)
3. [Open or install Celestia](#3-open-or-install-celestia)
4. [Your first experiment](#4-your-first-experiment)
5. [The lab: system parameters](#5-the-lab-system-parameters)
6. [The lab: satellite and perturbation](#6-the-lab-satellite-and-perturbation)
7. [The lab: three ways to look](#7-the-lab-three-ways-to-look)
8. [Placing bodies on the map](#8-placing-bodies-on-the-map)
9. [Reading the telemetry](#9-reading-the-telemetry)
10. [Exporting a video](#10-exporting-a-video)
11. [The 3D app](#11-the-3d-app)
12. [Launching your own probe](#12-launching-your-own-probe)
13. [Links, films and keyboard](#13-links-films-and-keyboard)
14. [Ten experiments to try](#14-ten-experiments-to-try)
15. [Using the physics from Python](#15-using-the-physics-from-python)
16. [Units and constants](#16-units-and-constants)
17. [How accurate is it?](#17-how-accurate-is-it)
18. [Hosting your own copy](#18-hosting-your-own-copy)
19. [Troubleshooting](#19-troubleshooting)
20. [Glossary](#20-glossary)
21. [Questions and answers](#21-questions-and-answers)

---

## 1. Two apps, one physics

| | The lab | The 3D app |
|---|---|---|
| Open | [celestia-website.onrender.com](https://celestia-website.onrender.com) | [priyanshusharan-cmd.github.io/celestia](https://priyanshusharan-cmd.github.io/celestia/) |
| Runs | On a Python server | In your browser |
| Systems | Any two bodies | Earth and Moon |
| Best for | Changing masses, checking stability, reading numbers | Flying, seeing, sharing |
| Engine | REBOUND with IAS15 | Its own integrator, tested against REBOUND runs |
| First load | About 30 seconds if the free server is asleep | A few seconds |

## 2. The idea in five minutes

Two heavy bodies circle each other. A third, tiny one feels both but pulls on neither. That is the
**circular restricted three-body problem**.

Turn with the two bodies, so that they appear to stand still. In that rotating view there are five
places where a small object would stay put: the **Lagrange points**.

| Point | Where | Left alone after a small push |
|---|---|---|
| **L1** | Between the two bodies | Drifts away |
| **L2** | Beyond the smaller one | Drifts away |
| **L3** | On the far side of the larger one | Drifts away, slowly |
| **L4** | 60° ahead of the smaller one | Stays, if the mass ratio is small enough |
| **L5** | 60° behind | Same as L4 |

L4 and L5 hold only while the smaller body has less than about 3.85% of the total mass
(`μ < 0.0385`). Earth and Moon are at 1.2%, so theirs hold. Pluto and Charon wouldn't.

Celestia lets you push a satellite off one of these points and watch.

**In a hurry?** [Open the 3D app](https://priyanshusharan-cmd.github.io/celestia/) and go to [section 11](#11-the-3d-app). For other planets and exact
numbers, use the lab, from [section 4](#4-your-first-experiment) on.

## 3. Open or install Celestia

### In the browser

Open either link above. There is no account.

### Desktop build

Download it for [Windows](https://github.com/priyanshusharan-cmd/celestia/releases/latest/download/Celestia-Windows.exe) or [macOS](https://github.com/priyanshusharan-cmd/celestia/releases/latest/download/Celestia-macOS).

| System | File | First start |
|---|---|---|
| Windows | `Celestia-Windows.exe` | Double-click. SmartScreen may warn, because the file isn't signed. |
| macOS, Apple silicon | `Celestia-macOS` | In Terminal: `chmod +x Celestia-macOS`, then right-click → **Open** |

A small server starts on your computer and the lab opens in your browser. Close the terminal window to
stop it.

### From source

You need Python 3.11. Video export also needs FFmpeg, Cairo and Pango.

```bash
git clone https://github.com/priyanshusharan-cmd/celestia.git
cd celestia
python3.11 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
streamlit run app.py
```

On a Mac, `brew install ffmpeg cairo pango pkg-config` installs the video libraries.

### Docker

```bash
docker build -t celestia .
docker run -p 8501:8501 celestia
```

Open <http://localhost:8501>. Everything needed for video export is inside the image.

### The 3D app from source

You need Node 22.12 or newer.

```bash
cd web
npm install
npm run dev
```

## 4. Your first experiment

1. Open the lab. **Earth** and **Moon** are selected.
2. Under *Target equilibrium point*, choose **L4**. The verdict says it is stable.
3. Leave all three trims at zero. The satellite sits still.
4. Set **Move in/out** to `-0.010`. It now traces a curved loop around L4 and doesn't leave.
5. Choose **L1** with the same trim. It falls away and swings around the Earth.
6. Compare **Max Deviation**: a fraction of the separation at L4, more than all of it at L1.

That contrast, the same push with two outcomes, is what Celestia is for.

## 5. The lab: system parameters

| Control | Range | Meaning |
|---|---|---|
| **Primary Body**, **Secondary Body** | Catalogue or Custom | The two heavy bodies |
| **Mass 1**, **Mass 2** | above 0, up to 10⁹ | Appear when you choose Custom, in Earth masses |
| **Separation (AU)** | 0.1 to 5.0 | Distance between them |
| ↺ | | Back to Earth and Moon |

The catalogue, in Earth masses:

| Body | Mass | Body | Mass |
|---|---|---|---|
| Sun | 332,946 | Jupiter | 317.83 |
| Mercury | 0.0553 | Saturn | 95.16 |
| Venus | 0.815 | Uranus | 14.54 |
| Earth | 1 | Neptune | 17.15 |
| Moon | 0.0123 | Pluto | 0.0022 |
| Mars | 0.107 | | |

**If the second body is heavier**, Celestia swaps them and tells you.

**Separation starts at 1 AU for every pair**, including Earth and Moon, which are really 0.00257 AU
apart. The shape of the orbits depends only on the mass ratio, so the picture is right. The *period* does
depend on separation, so for Earth and Moon read it as "a pair with these masses, 1 AU apart".

**Mass ratio μ** is the lighter mass divided by the total.

## 6. The lab: satellite and perturbation

| Control | Range | Meaning |
|---|---|---|
| **Target equilibrium point** | L1 to L5 | Where the satellite starts |
| **Move in/out** | −1.5 to 1.5 | Shifts the start along the line through both bodies |
| **Move sideways** | −1.5 to 1.5 | Shifts it across that line |
| **Nudge move** | −1 to 1 | Starting speed |
| ↺ | | All trims back to zero |

Distances are in units of the separation: `0.01` is one hundredth of the distance between the bodies.
Start small. `0.001` to `0.02` shows the interesting behaviour. Large values simply throw the satellite
somewhere else.

The forecast covers three orbital periods and recalculates after every change. It stops early if the
satellite leaves the map.

## 7. The lab: three ways to look

| Mode | Shows | Use it to |
|---|---|---|
| **Cinematic** | An animated orbit with playback | See the motion |
| **2D Map** | The orbital plane, all five points and the path | Measure and compare |
| **3D Terrain** | The effective potential as a landscape | See why the points are where they are |

All three draw the same calculated path. Drag to pan or turn, scroll to zoom, double-click to reset.
Hover to read coordinates. The camera icon in the plot's toolbar saves a picture.

**Reading the terrain.** The deep wells are the bodies. L1, L2 and L3 sit on saddles, like mountain
passes. L4 and L5 are at the extremes of the surface. They can still hold a satellite because the
rotating frame adds a sideways push (the Coriolis effect) that bends its path back.

## 8. Placing bodies on the map

1. Set **Primary Body** and **Secondary Body** both to **Custom**, and type their masses.
2. Choose **2D Map**.
3. Click once for the first body and once for the second.

Celestia takes the separation from your two clicks, and a note in the sidebar says so. Clicking again
starts a new pair. ↺ in *System parameters* goes back to Earth and Moon.

## 9. Reading the telemetry

| Number | Meaning | Good to know |
|---|---|---|
| **Max Deviation** | The farthest the satellite got from its start, in AU | Small at L4, large at L1 |
| **Jacobi Constant** | The one quantity that stays fixed in this problem | Decides which regions the satellite can never enter |
| **Mass Ratio (μ)** | Lighter mass divided by total | Below 0.0385, L4 and L5 are stable |
| **Orbital Period** | One turn of the two bodies, in years | Sun and Earth at 1 AU give 1.0000 |

**The verdict and the simulation answer different questions.** The verdict looks at tiny pushes, using the
eigenvalues of the linearised equations. The simulation follows the push you chose. A stable point can
still lose a satellite if you push hard enough.

## 10. Exporting a video

1. Choose a Lagrange point so there is a path to draw.
2. Press **Export video**.
3. Wait 10 to 30 seconds. Then press **Download MP4**.

The film uses the same path as the plots. If the hosted lab fails here, it has run short of memory. Try
once more, or use Docker on your own computer.

## 11. The 3D app

Open it and a probe is already flying behind the Moon. You can touch anything: nothing can break, and
reloading the page starts again.

<img src="../assets/readme/app-relay.webp" alt="The 3D app: the scene on the left, cameras and explanation on the right, timeline at the bottom" width="100%"/>

| Where | What |
|---|---|
| Top left | The flight you are watching. Press it to choose another. |
| Top right | **Copy link**, **Save film** and **Launch a probe** |
| Right | Four cameras, and a sentence that explains what you see |
| Bottom | Play, the timeline, the speed and, for the relay, **Corrections** |

On a phone, **Copy link** and **Save film** are inside the menu at the top.

### The four flights

**Relay behind the Moon.** The white loop near L2 always sees the Moon's far side, which never faces Earth.
Such a loop is unstable. The blue probe starts only 10 km off it. By day 18 it is about 20,000 km away, and
by day 43 more than a million. Turn **Corrections** on and it stays on the loop.

**Star around Earth.** A 170 m/s push from L1. Seen from above, every point of the star touches the edge of
the ground this probe can't enter.

**Wandering around L4.** A 50 m/s push. The probe roams far, but the turning of the whole system keeps
bending it back.

**Out past the Moon.** 180 m/s from L1. It swings past the Moon, fits through the gap at L2 and is more than
a million kilometres from Earth by day 38.

### The four cameras

| Camera | You are | Good for |
|---|---|---|
| **Behind the Moon**, or **Whole system** | Beyond the Moon, looking home. It pulls back if the probe leaves. | The first look |
| **From the probe** | Riding a little behind it | A sense of motion |
| **From above** | Straight overhead, with the energy map | Understanding why |
| **Fixed to the stars** | Standing still while everything turns | Seeing the true path in space |

Drag to look around, and scroll or pinch to zoom. Double-click to reset.

<img src="../assets/readme/frames.svg" alt="One flight drawn three ways" width="100%"/>

The star and the ellipse are the same flight. The first three cameras turn with the Moon, which goes round
once in 27.3 days. The last one doesn't.

### Reading the map

<img src="../assets/readme/wall.svg" alt="The energy map with a star-shaped path" width="100%"/>

Think of the colours as ground. **Blue is high**, and the highest spots are L4 and L5. **Copper is low**: the
wells around the Earth and Moon.

A probe with little energy can't climb far. The part it can never reach is **hatched**, with a white edge.
The gaps beside the Moon are L1 and L2. They open one after the other as energy grows, then the far side at
L3, and at last nothing is closed.

A white edge is a real limit. An open gap is only a chance: a probe may still never find it.

### The timeline

The curve shows how far the probe is from Earth or, for the relay, from its plan. The relay's curve uses a
log scale, so each step up is ten times farther. Drag anywhere on it to go to that day.

The Earth and Moon are drawn 8 times larger than they are, and Earth's spin is slowed. Distances and paths
are to scale.

## 12. Launching your own probe

<img src="../assets/readme/launch.svg" alt="Pulling back from L3 while the closed region shrinks" width="100%"/>

1. Press **Launch a probe**.
2. Choose where to start: L1 to L5.
3. Pull the handle on the map and let go, like a slingshot. The probe goes the opposite way to your pull.
4. Or set **Push** (0 to 400 m/s) and **Direction** with the sliders, read the forecast, then press **Launch**.

**Direction** counts anticlockwise from 0°, which points from Earth toward the Moon. So 180° points back at
Earth. A push under 3 m/s doesn't launch.

`Esc` while pulling calls the launch off.

### What the forecast can say

| Forecast | Means |
|---|---|
| Still flying after 120 days | It neither hit anything nor got far away |
| Hits the Moon on day … | The flight ends there |
| Passes a million kilometres from Earth by day … | It has left the neighbourhood, though it may come back one day |

### Pushes worth trying

These results are computed, so you should see the same.

| From | Push | Direction | What happens |
|---|---|---|---|
| L4 | 20 m/s | 60° | Stays within 35,000 km for 120 days |
| L4 | 60 m/s | 0° | Wanders more than 600,000 km away, but keeps flying |
| L1 | 170 m/s | 240° | The star |
| L1 | 5 m/s | 180° | A tiny push, and it still falls toward Earth within days |
| L1 | 300 m/s | 90° | Hits the Moon on day 3 |
| L2 | 10 m/s | 0° | Passes a million kilometres by day 29 |
| L3 | 170 m/s | 62° | Enough energy that nothing on the map is closed |

Change one of them by a single degree and look again. Near L1 and L2 the smallest change can end somewhere
else entirely.

<img src="../assets/readme/points.svg" alt="The same push from all five points" width="100%"/>

## 13. Links, films and keyboard

**Copy link** puts the flight, camera, day and your launch settings in the address. Whoever opens it sees the
same thing. The link contains only those settings.

You can also write one by hand:

| Part | Values | Example |
|---|---|---|
| `run` | `relay`, `star`, `wander`, `leave`, `own` | `#run=star` |
| `view` | `behind`, `probe`, `above`, `stars` | `&view=above` |
| `day` | Any day of the flight | `&day=40` |
| `held` | `1` turns Corrections on | `&held=1` |
| `from`, `push`, `toward` | With `run=own` | `&from=L4&push=20&toward=60` |

**Save film** plays the flight from the start, records it without the controls, and downloads a video of
about 20 seconds. It uses the camera you are in. **Finish now** ends early, **Discard** throws it away. The
file is MP4 or WebM, whichever your browser can record.

| Key | Does |
|---|---|
| Arrow keys | Look around |
| `+` and `-` | Zoom |
| `Space` | Play or pause |
| `1` to `4` | Switch camera |
| `Esc` | Leave launch mode, or stop a film without saving |
| Double-click | Reset the view |

If your device asks for reduced motion, the app opens on a still moment instead of playing.

### On a phone

<img src="../assets/readme/app-phone.webp" alt="Celestia on a phone" width="100%"/>

One finger looks around, two fingers zoom. Everything works upright and sideways.

## 14. Ten experiments to try

| # | Set up | Watch for |
|---|---|---|
| 1 | Earth and Moon, L4, in/out −0.01 | A tadpole-shaped loop |
| 2 | The same, −0.02, then −0.05 | The loop grows. Find where it stops holding. |
| 3 | L1, in/out +0.001 and −0.001 | One stays near the Moon, the other falls toward the Earth |
| 4 | Sun and Jupiter, L4 | Where Jupiter's Trojan asteroids live |
| 5 | Sun and Earth, L2 | The neighbourhood of space telescopes |
| 6 | Custom 1 and 0.04, L4 | μ is just under the limit |
| 7 | Custom 1 and 0.05, L4 | μ is above it. The verdict flips. |
| 8 | Equal masses | A symmetric terrain, and nothing is stable |
| 9 | L3, tiny push | It leaves too, but takes its time |
| 10 | L4, sideways against in/out | The same size of push, a different loop |

For 6 and 7: 0.04 / 1.04 = 0.03846 and 0.05 / 1.05 = 0.0476. The limit is 0.03852.

## 15. Using the physics from Python

The modules work without the interface.

```python
import physics, rebound_sim, frames

mu = physics.mass_ratio(1.0, 0.0123)
points = physics.all_lagrange_points(mu)
print(points["L4"], physics.stability(mu, points["L4"]))
```

| Function | Returns |
|---|---|
| `physics.mass_ratio(m1, m2)` | μ |
| `physics.all_lagrange_points(mu)` | A dictionary, L1 to L5 |
| `physics.stability(mu, point)` | The verdict and eigenvalues |
| `physics.jacobi_constant(mu, x, y, vx, vy)` | The conserved quantity |
| `physics.effective_potential(x, y, mu)` | The height of the terrain |
| `rebound_sim.build_simulation(mu, m_total, separation)` | A REBOUND simulation |
| `rebound_sim.add_satellite(sim, x, y, vx, vy)` | Adds the massless satellite |
| `rebound_sim.run_and_record(sim, t_end, n_samples, escape_radius)` | Times and positions |
| `frames.to_rotating_frame(...)` | The path as seen turning with the bodies |

Run the tests with `python -m unittest discover tests`.

## 16. Units and constants

| Quantity | Unit |
|---|---|
| Mass | Earth masses |
| Distance | AU, or units of the separation in normalised equations |
| Time | Years |
| G | 4π² / 332,946 AU³ per Earth mass per year² |

With these, the Sun and the Earth at 1 AU take exactly one year. A test checks that.

The 3D app shows kilometres, metres per second and days.

## 17. How accurate is it?

IAS15 is accurate close to the limits of a computer's arithmetic, so the *calculation* is very good. The
*model* is simple. It leaves out:

- the oval shape of real orbits,
- the pull of the Sun and other planets,
- the third dimension, in the lab and in your own launches. Only the 3D app's relay flight leaves the plane,
- light pressure, drag, relativity and the uneven shape of the bodies.

Use Celestia to learn and explore. Don't plan a real mission with it.

## 18. Hosting your own copy

- **The lab.** Fork the repository, create a **Web Service** on [Render](https://render.com) from it and
  choose Docker. The image reads Render's `PORT` by itself.
- **The 3D app.** In your fork, open **Settings → Pages** and set the source to **GitHub Actions**. The
  *Deploy 3D app* workflow publishes `web/`. Any static host works too: upload `web/dist` after `npm run build`.

## 19. Troubleshooting

| You see | Do this |
|---|---|
| The lab takes ages to open | The free server was asleep. Wait up to a minute. |
| "Please select a target equilibrium point first" | Choose L1 to L5 |
| "The forecast could not be calculated" | Use smaller trims, or press ↺. The satellite may have started inside a body. |
| **Export video** is grey | Choose a Lagrange point first |
| Export fails on your computer | Install FFmpeg, Cairo and Pango, or use Docker |
| The satellite doesn't move | All trims are zero. That's correct at a Lagrange point. |
| Windows or macOS blocks the desktop file | It isn't signed. Allow it, or run from source. |
| The 3D app is black | Turn on hardware acceleration, or update your browser. It needs WebGL 2. |
| The 3D app is slow | Close other tabs, or make the window smaller |
| **Save film** is missing | Your browser can't record a canvas. Try Chrome, Edge or Firefox. |

## 20. Glossary

| Term | Meaning |
|---|---|
| **AU** | The average distance from Earth to Sun, about 150 million km |
| **Barycentre** | The balance point the two bodies circle |
| **Eigenvalue** | A number that tells whether a small disturbance grows or fades |
| **Escape** | The satellite leaves the mapped area |
| **Halo or relay loop** | A repeating path near L1 or L2 |
| **IAS15** | REBOUND's high-accuracy integrator, which chooses its own step size |
| **Jacobi constant** | The quantity that stays fixed in the rotating view |
| **Libration** | Swinging around a point without leaving |
| **Primary, secondary** | The heavier and the lighter of the two bodies |
| **Rotating frame** | The view that turns with the two bodies |

## 21. Questions and answers

**Do I need to know physics?** No. Start with [section 4](#4-your-first-experiment).

**Can I add a third heavy body?** No. The model is built for two.

**Is anything I do saved?** Not on a server. See the [privacy policy](PRIVACY_POLICY.md).

**Can I use the videos?** Yes, for anything. The code is under the MIT license.

**How do I cite it?** Name *Celestia by Priyanshu Sharan* and link to the repository.

**I found a mistake.** [Open an issue](https://github.com/priyanshusharan-cmd/celestia/issues) with the
bodies, the point, the trims and what you expected.
