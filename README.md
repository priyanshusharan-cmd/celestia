<div align="center">

<a href="https://priyanshusharan-cmd.github.io/celestia/">
  <img src="./assets/readme/hero.svg" alt="Celestia. A probe ten kilometres off its planned loop behind the Moon drifts tens of thousands of kilometres away." width="100%"/>
</a>

<br/><br/>

<a href="https://priyanshusharan-cmd.github.io/celestia/"><img src="https://img.shields.io/badge/Open_Celestia-000000?style=for-the-badge&logo=threedotjs&logoColor=8FC0F5" alt="Open Celestia"/></a>
<a href="docs/USER_MANUAL.md"><img src="https://img.shields.io/badge/Read_the_manual-000000?style=for-the-badge&logo=readthedocs&logoColor=8FC0F5" alt="Read the manual"/></a>
<a href="https://github.com/priyanshusharan-cmd/celestia/releases/latest"><img src="https://img.shields.io/badge/Desktop_lab-000000?style=for-the-badge&logo=github&logoColor=8FC0F5" alt="Download the desktop lab"/></a>

<a href="https://github.com/priyanshusharan-cmd/celestia/actions/workflows/pages.yml"><img src="https://img.shields.io/github/actions/workflow/status/priyanshusharan-cmd/celestia/pages.yml?branch=main&style=flat-square&labelColor=000000&color=8FC0F5&label=site" alt="Site"/></a>
<a href="https://github.com/priyanshusharan-cmd/celestia/actions/workflows/container-check.yml"><img src="https://img.shields.io/github/actions/workflow/status/priyanshusharan-cmd/celestia/container-check.yml?branch=main&style=flat-square&labelColor=000000&color=8FC0F5&label=container" alt="Container"/></a>
<a href="https://github.com/priyanshusharan-cmd/celestia/releases/latest"><img src="https://img.shields.io/github/v/release/priyanshusharan-cmd/celestia?style=flat-square&labelColor=000000&color=C0C0BC&label=lab" alt="Latest lab release"/></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-C0C0BC?style=flat-square&labelColor=000000" alt="MIT license"/></a>

**[Open the app](https://priyanshusharan-cmd.github.io/celestia/)** &nbsp;&nbsp; [The film](#see-it-in-five-minutes) &nbsp;&nbsp; [What you can do](#what-you-can-do) &nbsp;&nbsp; [Two apps](#two-apps) &nbsp;&nbsp; [The physics](#the-physics) &nbsp;&nbsp; [Run it yourself](#run-it-yourself) &nbsp;&nbsp; [Manual](docs/USER_MANUAL.md)

</div>

<br/>

Two worlds pull on a probe. In five places the pulls and the turning balance, and the probe can sit still. Those are the **Lagrange points**.

Most demos stop at where the points are. **Celestia asks what happens when you disturb a probe at one of them.** Give it a push and watch it stay for months, fall toward the Earth, hit the Moon or slip out past it. Nothing is scripted: every path is computed from the equations as you fly it.

There is nothing to install and no account. It runs in your browser, on a phone too.

<img src="./assets/readme/divider.svg" width="100%" alt=""/>

## See it in five minutes

A narrated tour of everything here, from a probe ten kilometres off course to launching your own. GitHub starts videos muted, so turn the sound on.

https://github.com/user-attachments/assets/3c619281-a3fa-4e60-9b7a-bd793c5ed75b

<div align="center">

<a href="https://priyanshusharan-cmd.github.io/celestia/celestia-demo.mp4"><img src="https://img.shields.io/badge/Watch_the_full_version-000000?style=for-the-badge&logo=airplayvideo&logoColor=8FC0F5" alt="Watch the full version"/></a>

<sub>The same film in full quality: 1080p at 60 frames per second. <a href="https://github.com/priyanshusharan-cmd/celestia/releases/download/v1.1.0/celestia-demo.mp4">Download it</a> (108 MB).</sub>

</div>

<img src="./assets/readme/divider.svg" width="100%" alt=""/>

## What you can do

### Launch your own probe

<a href="https://priyanshusharan-cmd.github.io/celestia/#run=star"><img src="./assets/readme/launch.svg" alt="Pulling a probe back from L3. The closed region shrinks as the push grows, then the probe flies." width="100%"/></a>

Pick a Lagrange point, pull the handle back and let go. While you pull, Celestia works out the next 120 days again and again, so the path and the forecast change under your hand. The hatched ground is where a probe with that much energy can never go.

### See the wall that steers it

<a href="https://priyanshusharan-cmd.github.io/celestia/#run=star&view=above"><img src="./assets/readme/wall.svg" alt="The energy map from above. A probe pushed off L1 draws a star whose points touch the edge of the closed region." width="100%"/></a>

This probe left L1 at 170 m/s. It has enough energy to roam near the Earth, but not to climb the blue ground, so it turns back at the edge every time.

### Change where you stand

<a href="https://priyanshusharan-cmd.github.io/celestia/#run=star&view=stars"><img src="./assets/readme/frames.svg" alt="One flight drawn three ways: tilted, from above, and in a frame fixed to the stars." width="100%"/></a>

The same flight is a star when you turn with the Moon and a plain ellipse when you stand still among the stars. A fourth camera rides along behind the probe.

### And the rest

| | |
| :-- | :-- |
| **Four flights to start with** | A relay behind the Moon, a star around Earth, a slow wander near L4, and a run out past the Moon |
| **A timeline you can drag** | Go to any day, or play at half a day to seven days per second |
| **Corrections** | Switch them on and the relay holds its loop. Switch them off and ten kilometres of error grows to more than a million. |
| **Films** | Save the scene as a video, straight from the browser |
| **Links** | Copy a link and someone else opens the same flight, view and day |
| **Phones and keyboards** | Upright, sideways, by touch or by keys. It respects reduced motion. |

<img src="./assets/readme/divider.svg" width="100%" alt=""/>

## A look around

<table>
<tr>
<td width="50%"><a href="https://priyanshusharan-cmd.github.io/celestia/#run=relay&day=16"><img src="./assets/readme/app-relay.webp" alt="The relay flight behind the Moon" width="100%"/></a><br/><sub><b>Behind the Moon.</b> White is the plan. Blue is the same probe left alone.</sub></td>
<td width="50%"><a href="https://priyanshusharan-cmd.github.io/celestia/#run=star&view=above&day=50"><img src="./assets/readme/app-map.webp" alt="The energy map from above" width="100%"/></a><br/><sub><b>From above.</b> High ground is blue, gravity wells glow copper.</sub></td>
</tr>
<tr>
<td width="50%"><img src="./assets/readme/app-launch.webp" alt="Setting up a launch" width="100%"/><br/><sub><b>Launching.</b> The path updates while you pull.</sub></td>
<td width="50%"><a href="https://priyanshusharan-cmd.github.io/celestia/#run=relay&view=probe&day=14"><img src="./assets/readme/app-probe.webp" alt="The view from the probe" width="100%"/></a><br/><sub><b>From the probe.</b> Riding along behind it.</sub></td>
</tr>
</table>

<img src="./assets/readme/app-phone.webp" alt="Celestia on a phone: the relay, the map and a launch" width="100%"/>

<img src="./assets/readme/divider.svg" width="100%" alt=""/>

## Two apps

Celestia comes in two forms that share the same physics.

| | The 3D app | The lab |
| :-- | :-- | :-- |
| **Open** | [priyanshusharan-cmd.github.io/celestia](https://priyanshusharan-cmd.github.io/celestia/) | [celestia-website.onrender.com](https://celestia-website.onrender.com) |
| **Made for** | Flying, seeing, sharing | Changing the worlds, reading the numbers |
| **Worlds** | Earth and Moon | Any pair from Sun to Pluto, or your own masses |
| **Runs** | In your browser | On a Python server, or on your computer |
| **Engine** | Its own integrator, checked against REBOUND | REBOUND with IAS15 |
| **Video** | Recorded live in the browser | Rendered with Manim |
| **First load** | A few seconds | About 30 seconds if the free server is asleep |

<details>
<summary><b>Watch the lab in action</b></summary>

<br/>

<div align="center">
  <video src="https://github.com/user-attachments/assets/5e6ecf11-f7f7-44ba-a35e-475ac50cb04f" width="90%" controls loop muted></video>
</div>

Choose two bodies and a Lagrange point, shift the satellite with three trims, and read the verdict, the maximum deviation, the Jacobi constant and the orbital period. Then look at the path in 2D, as 3D terrain or as a cinematic orbit.

</details>

### How they fit together

<img src="./assets/readme/architecture.svg" alt="A browser app with its own orbit engine, and a Python lab whose REBOUND flights check that engine" width="100%"/>

| The 3D app, in [`web/src`](./web/src) | | The lab, in Python | |
| :-- | :-- | :-- | :-- |
| [`physics/cr3bp.ts`](./web/src/physics/cr3bp.ts) | Orbit engine and balance points | [`physics.py`](./physics.py) | Lagrange points, stability, Jacobi constant |
| [`missions.ts`](./web/src/missions.ts) | The flights and what they say | [`rebound_sim.py`](./rebound_sim.py) | REBOUND integration |
| [`launch.ts`](./web/src/launch.ts) | Pull to launch, live forecast | [`frames.py`](./frames.py) | Rotating frame |
| [`scene/`](./web/src/scene) | Globes, paths, map, cameras | [`viz.py`](./viz.py) | Plotly figures |
| [`film.ts`](./web/src/film.ts), [`links.ts`](./web/src/links.ts) | Video and sharing | [`manim_viz.py`](./manim_viz.py) | Manim video |
| [`deck.ts`](./web/src/deck.ts) | Timeline | [`app.py`](./app.py) | Streamlit interface |

<img src="./assets/readme/divider.svg" width="100%" alt=""/>

<a id="physics"></a>

## The physics

Celestia models two primaries `m₁`, `m₂` in circular orbit around their barycentre, plus a **massless** satellite that feels both but moves neither.

<table>
<tr>
<td width="50%" valign="top">

**Mass ratio and geometry**

```math
\mu = \frac{m_2}{m_1 + m_2}, \qquad x_1 = -\mu, \qquad x_2 = 1-\mu
```

**Effective potential (rotating frame)**

```math
\Omega(x,y) = \frac{1-\mu}{r_1} + \frac{\mu}{r_2} + \frac{x^2+y^2}{2}
```

</td>
<td width="50%" valign="top">

**Triangular points (exact)**

```math
L_{4,5} = \left(\tfrac{1}{2}-\mu,\ \pm\tfrac{\sqrt{3}}{2}\right)
```

**Jacobi constant**

```math
C = 2\,\Omega(x,y) - \left(v_x^2 + v_y^2\right)
```

</td>
</tr>
</table>

#### Collinear points L1, L2, L3

The collinear points are roots of the equilibrium condition on the x-axis:

```math
x - (1-\mu)\frac{x+\mu}{|x+\mu|^3} - \mu\frac{x-1+\mu}{|x-1+\mu|^3} = 0
```

`physics.py` brackets each root and solves it with `scipy.optimize.brentq`, falling back to Newton's method:

- **L1** lies between the two primaries
- **L2** lies beyond the secondary
- **L3** lies beyond the primary, on the far side

with $r_1=\sqrt{(x+\mu)^2+y^2}$ and $r_2=\sqrt{(x-1+\mu)^2+y^2}$.

#### Linear stability analysis

The Hessian of $\Omega$ at the chosen point ($\Omega_{xx}$, $\Omega_{yy}$, $\Omega_{xy}$) is evaluated from its exact second derivatives and placed in the linearised rotating-frame system:

```math
A = \begin{bmatrix} 0&0&1&0\\ 0&0&0&1\\ \Omega_{xx}&\Omega_{xy}&0&2\\ \Omega_{xy}&\Omega_{yy}&-2&0 \end{bmatrix}
```

If any eigenvalue of $A$ has a positive real part, the point is **unstable**; otherwise it is **stable**.
For Earth–Moon (`μ ≈ 0.01215`) that yields L1–L3 unstable and L4/L5 stable.

<img src="./assets/readme/points.svg" alt="The same 10 m/s push from all five Lagrange points. L1, L2 and L3 lose the probe. L4 and L5 keep it." width="100%"/>

<sub>The verdict, played out. Every path is computed. L3 looks calm for weeks before it lets go.</sub>

#### Numerical integration with REBOUND / IAS15

```python
sim = rebound.Simulation()
sim.G = physics.GRAVITATIONAL_CONSTANT   # 4π² / 332 946  →  AU³ / (M⊕ · yr²)
sim.integrator = "ias15"
```

The primaries start on circular orbits about the barycentre and the satellite is added with `m = 0.0`, exactly as the restricted problem requires.
Units are **AU, Earth masses and years**, so the Earth–Sun period comes out as one year (covered by the test suite).
**IAS15** is adaptive and accurate to machine precision, which matters when the whole experiment is about the response to *small* changes in the initial state.
Integration stops early if the satellite leaves the map (`escape_radius`).

#### From the stars to the turning frame

REBOUND evolves the system in an inertial frame, but Lagrange points are only stationary in the frame co-rotating with the primaries. With $\theta = \omega t$:

```math
x_r = x\cos\theta + y\sin\theta, \qquad y_r = -x\sin\theta + y\cos\theta
```

`frames.py` applies this to the whole trajectory with vectorised NumPy.

#### How the browser engine is checked

The 3D app can't run REBOUND, so it has its own integrator: Dormand–Prince 5(4) with dense output and an error tolerance of 10⁻¹¹. The test suite flies the same three orbits in both and fails if they ever differ by more than 400 metres.

<img src="./assets/readme/divider.svg" width="100%" alt=""/>

<a id="quick-start"></a>

## Run it yourself

You don't need any of this to use Celestia. **[Just open it.](https://priyanshusharan-cmd.github.io/celestia/)**

**The 3D app** needs Node 22.12 or newer.

```bash
git clone https://github.com/priyanshusharan-cmd/celestia.git
cd celestia/web
npm install
npm run dev
```

`npm run build` writes a static site to `web/dist`. Every push to `main` that changes `web/` publishes it to GitHub Pages.

**The lab** needs Python 3.11, plus FFmpeg, Cairo and Pango for video.

```bash
pip install -r requirements.txt
streamlit run app.py
```

Or use Docker, which has everything inside, and open `localhost:8501`:

```bash
docker build -t celestia .
docker run -p 8501:8501 celestia
```

Or download the lab for [Windows](https://github.com/priyanshusharan-cmd/celestia/releases/latest/download/Celestia-Windows.exe) or [macOS](https://github.com/priyanshusharan-cmd/celestia/releases/latest/download/Celestia-macOS). On a Mac, right-click it and choose **Open** the first time.

**Tests**

```bash
python -m unittest discover tests
cd web && npm test
```

<details>
<summary><b>Rebuild the test flights and the pictures</b></summary>

<br/>

| Command | Makes |
| :-- | :-- |
| `python web/tools/make_orbits.py` | The relay orbit and the REBOUND flights the tests use |
| `python tools/make_textures.py`, inside `web/` | The surfaces of the Earth and Moon |
| `python assets/readme/make_artwork.py` | Every animation on this page, from computed flights |

</details>

<details>
<summary><b>Repository layout</b></summary>

```text
celestia/
├── app.py              Streamlit UI, state, telemetry, video export
├── physics.py          CR3BP maths, Lagrange solvers, stability, Jacobi constant
├── rebound_sim.py      REBOUND / IAS15 integration
├── frames.py           Inertial → rotating transformation
├── viz.py              Plotly 2D plane, 3D potential terrain, cinematic orbit
├── manim_viz.py        Manim scene and MP4 rendering
├── run_app.py          Desktop entry point
├── build.py            PyInstaller build script
├── tests/              Physics, frame and simulation tests
├── web/                Live 3D front end (Vite, TypeScript, three.js)
├── Dockerfile          Production image (Render)
├── .github/workflows/  Container check and desktop release builds
└── assets/readme/      Animated README artwork
```

</details>

<img src="./assets/readme/divider.svg" width="100%" alt=""/>

## What it leaves out

Celestia is a **scientific simulation and teaching laboratory**, not a flight-certified mission-design tool. The CR3BP assumes:

`circular primary orbits` · `point masses` · `massless satellite` · `no relativity` · `no drag` · `no solar radiation pressure` · `no ephemerides`

Real mission planning needs higher-fidelity ephemerides and perturbation models.

## 📚 Documentation

| | |
|---|---|
| [**User manual**](docs/USER_MANUAL.md) | Every control, ten experiments and what the numbers mean |
| [**Privacy policy**](docs/PRIVACY_POLICY.md) | What is stored, where it goes and how to delete it |
| [**Terms and conditions**](docs/TERMS_AND_CONDITIONS.md) | The rules, in plain words |

In both apps the Earth and Moon move in perfect circles. In the 3D app they are drawn 8 times larger than life and the Earth's spin is slowed. Distances and paths are to scale.

## What's next

- [x] Lagrange points and stability for any mass ratio
- [x] REBOUND integration, 2D, 3D and Manim video
- [x] Live 3D app with pull-to-launch, films and links
- [x] Map of where a probe can and can't go
- [ ] More worlds in the 3D app
- [ ] Automated stability maps
- [ ] Whole families of halo orbits
- [ ] Oval orbits, sunlight pressure and drag
- [ ] Fuel budgets and transfers

<img src="./assets/readme/divider.svg" width="100%" alt=""/>

<div align="center">

<a href="https://priyanshusharan-cmd.github.io/celestia/"><img src="./assets/readme/emblem.svg" alt="Celestia. A probe circles L4 as the whole system turns." width="100%"/></a>

<br/><br/>

Built for **Singularity, the Astronomical Society of BMSCE**<br/>
as a submission to the **Cosmic Code Hackathon 2026**

Made by **Priyanshu Sharan**

<a href="https://github.com/priyanshusharan-cmd"><img src="https://img.shields.io/badge/GitHub-000000?style=flat-square&logo=github&logoColor=8FC0F5" alt="GitHub"/></a>
<a href="https://www.linkedin.com/in/priyanshusharan/"><img src="https://img.shields.io/badge/LinkedIn-000000?style=flat-square&logoColor=8FC0F5" alt="LinkedIn"/></a>

<sub><a href="docs/USER_MANUAL.md">User manual</a> &nbsp; <a href="docs/PRIVACY_POLICY.md">Privacy</a> &nbsp; <a href="docs/TERMS_AND_CONDITIONS.md">Terms</a> &nbsp; <a href="./LICENSE">MIT license</a></sub>

</div>
