# Hogwarts · A walk at dusk

**[Download the complete 2.3 offline edition on Quark Drive](https://pan.quark.cn/s/3a0fd8cb017e)** · [中文](../README.md) · [Agent instructions](../AGENTS.md) · [Hosting](hosting.md)

We built a Hogwarts you can walk through in a browser. Take the cliff stairs from the boathouse to the entrance court, climb a tower and look back for the stretch of shore where you started.

[![Looking across the Black Lake at dusk](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/guide/loch-at-dusk.jpg)](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/stills/loch-at-dusk.webp)

How far is it from the Great Hall to the library? We walked from the star dial beside the long tables to the self-writing quill in the reading room. Our route was **94 metres**. Those are the metres a turn of the page usually leaves out.

This unofficial 3D campus was built in Blender and runs in Three.js and WebGL 2. Its 453 destinations include **44 landmarks and 409 floors and landings** across **100 buildings and sections**. The floor directory lists 1,059 interaction points across 32 types.

[![Campus map with two walks through the grounds](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/guide/grounds.jpg)](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/maps/grounds.jpg)

[Castle and lakeshore map](maps/keep.jpg) · [All 453 destinations, including their IDs](atlas.md) · [First walk](../README.md#第一次入校) · [4K gallery](stills)

A public browser demo is planned on the author’s own server. For now, use the offline edition.

## Download and launch

Get [Hogwarts-Offline-bf494850.zip](https://pan.quark.cn/s/3a0fd8cb017e) (about **3.60 GB**). Allow about 8 GB for the download and its extracted folder. Release **2.3.0** corresponds to [bf494850](https://github.com/xuelinf/Hogwarts/tree/bf494850073390ad8a90b6da4266b09d56056896) and asset edition `hc-de62b37b252976c3`. [Release notes in Chinese](release-2.3.md).

1. Unzip the outer archive once. In `Hogwarts` keep `bin/` and all 30 archives in `packs/` intact.
2. On Windows x64 or ARM64 open `Open-Windows.cmd`. On Apple Silicon or Intel Macs open `打开校园漫游.command`.
3. Leave the launcher window open while exploring. If the browser does not open, paste the printed loopback URL into Chrome or Edge with hardware acceleration enabled. Press Ctrl+C in the launcher to stop it.

The bundle works offline with no Python or Node.js installation. The launchers have no Windows publisher signature or Apple notarization. If local policy blocks them, use the Python instructions below. Opening `index.html` directly will not load the campus.

SHA-256 of the outer ZIP

~~~text
3e0b8a40140b0dca2fb3a750285a84c4765738ca1d3a9f8165efe2a4c7c28578
~~~

## A first walk

Press **M → 图册** to browse the album. Search for **阅览厅** and choose **在校园中寻路 → 沿路前往**. Wake the quill at the library desk, climb to **报时厅** on the fifth floor of the clock tower and head down to **船屋码头** for a last look at the lake.

| Library | Black Lake |
| --- | --- |
| [![The quill at the library desk](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/guide/reading-room.jpg)](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/stills/reading-room.webp) | [![The lake from the boathouse](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/guide/boathouse.jpg)](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/stills/boathouse.webp) |

Move with WASD or double-click a walkable surface. Hold Shift to run. Drag to look around, hold C to inspect, press R to interact and Space to stop following a route. L cycles the lantern, V toggles sound, J opens the journal, B captures a photograph with a 3840-pixel long edge, H hides the interface, F toggles fullscreen and P shows performance.

## Work on a copy

A GitHub clone contains the runtime, libraries, launcher source, tests and a manifest. The world data is in the offline download. Run these commands from the repository root with Python 3.8 or later. Replace `packs` in the first two commands with the path to the extracted bundle’s `packs` folder. On Windows use `py -3` in place of `python3`.

~~~sh
python3 tools/assets.py check packs --gpu
python3 tools/assets.py install packs --gpu
python3 tools/assets.py verify --gpu
python3 serve.py --port 59741
~~~

A full install writes about 4.33 GB to `assets/`. If only the 26 base packs are available, omit all three `--gpu` flags. With the assets installed, Node.js 18+ can also serve the project via `npm start`.

**For coding agents** read [AGENTS.md](../AGENTS.md) and the [worked example](agent-guide.md). Try the route `library01` → `clock05` → `O`. Add `?to=library01` to the running site’s root URL to open a route plan. The player decides when to start walking. Even without the asset packs, an agent can read the album index and run the code tests.

For deployment, point [site.config.js](../site.config.js) at the parent directory of an extracted, verified edition. The Quark link is for downloads only. See the [hosting guide](hosting.md) and [development notes](development.md).

Hogwarts is an independent fan project with an original layout. The original code and scenes have no general open-source licence. See [credits and dependency licences](../CREDITS.md) before redistributing any part of the work.
