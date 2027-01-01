# Hogwarts · A walk at dusk

**[Download the full 19B offline edition for Windows and Mac](https://pan.quark.cn/s/90d38026c68a)** · [中文](../README.md) · [Agent instructions](../AGENTS.md) · [Hosting](hosting.md)

We built a Hogwarts you can walk through in a browser. Take the cliff stairs from the boathouse to the entrance court, climb a tower and look back for the stretch of shore where you started.

[![Looking across the Black Lake at dusk](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/guide/loch-at-dusk.jpg)](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/stills/loch-at-dusk.webp)

How far is it from the Great Hall to the library? We walked from the star dial beside the long tables to the self-writing quill in the reading room. Our route was **94 metres**. Those are the metres a turn of the page usually leaves out.

This unofficial 3D campus was built in Blender and runs in Three.js and WebGL 2. Its 453 destinations include **44 landmarks and 409 floors and landings** across **100 buildings and sections**. In 19B the floor directory lists 1,061 interaction points across 33 types.

[![Campus map with two walks through the grounds](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/guide/grounds.jpg)](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/maps/grounds.jpg)

[Castle and lakeshore map](maps/keep.jpg) · [All 453 destinations, including their IDs](atlas.md) · [First walk](../README.md#第一次入校) · [4K gallery](stills)

A public browser demo is planned on the author’s own server. For now, use the offline edition.

## Download and launch

Get [Hogwarts-Offline-19B.zip](https://pan.quark.cn/s/90d38026c68a) from Quark Drive. The archive is **3.77 GB** (3,767,745,858 bytes). Allow about 9 GB for the download and extraction. It contains the complete **19B** runtime (`2.4.0-19b`) and all assets for `hc-134ac94c72cd74c7`.

1. Extract the outer ZIP once into a new folder. In `Hogwarts` keep `bin/` and all 31 archives in `packs/` intact.
2. On Windows x64 or ARM64 open `Open-Windows.cmd`. On Apple Silicon or Intel Macs open `打开校园漫游.command`.
3. Leave the launcher window open while exploring. If the browser does not open, paste the printed loopback URL into Chrome or Edge with hardware acceleration enabled. Press Ctrl+C in the launcher to stop it.

The bundle works offline with no Python or Node.js installation. We tested the walk on macOS. We checked the Windows binaries and checksums, but have yet to test them on Windows hardware. The launchers have no Windows publisher signature or Apple notarization. If local policy blocks them, use the Python instructions below. Opening `index.html` directly will not load the campus.

SHA-256 of the outer ZIP

~~~text
2d9c89a16d086df8349b0b880355fe2725d201f4d0b6236b81865d68a7e85944
~~~

## A first walk

For the new manuscript, press **M** and search for **翻阅手稿**. Select **沿路前往** to walk to the chained book on the second floor of the library. Press **R** to turn the page and hold **C** to inspect the phases of the moon.

Press **M → 图册** to browse the album. Search for **阅览厅** and choose **在校园中寻路 → 沿路前往**. Wake the quill at the library desk, climb to **报时厅** on the fifth floor of the clock tower and head down to **船屋码头** for a last look at the lake.

| Library | Black Lake |
| --- | --- |
| [![The quill at the library desk](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/guide/reading-room.jpg)](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/stills/reading-room.webp) | [![The lake from the boathouse](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/guide/boathouse.jpg)](https://cdn.jsdelivr.net/gh/xuelinf/Hogwarts@058a02d059f736bc97c87840577197ee077e21bd/docs/stills/boathouse.webp) |

Move with WASD or double-click a walkable surface. Hold Shift to run. Drag to look around, hold C to inspect, press R to interact and Space to stop following a route. L cycles the lantern, V toggles sound, J opens the journal, B captures a photograph with a 3840-pixel long edge, H hides the interface, F toggles fullscreen and P shows performance.

## Work on a copy

For **19B**, use a working copy of the extracted `Hogwarts` folder. The GitHub main branch still runs **2.3** and needs [its own matching archive](release-2.3.md#下载与校验) (`hc-de62b37b252976c3`). Keep the two sets of files separate.

Run these commands in the matching project directory with Python 3.8 or later. For a separate checkout, replace `packs` in the first two commands with the path to that edition’s `packs` directory. On Windows use `py -3` in place of `python3`.

~~~sh
python3 tools/assets.py check packs --gpu
python3 tools/assets.py install packs --gpu
python3 tools/assets.py verify --gpu
python3 serve.py --port 59741
~~~

A full install uses about 4.47 GB in `assets/` for 19B and 4.33 GB for 2.3. If only the base packs are available (27 for 19B, 26 for 2.3), omit all three `--gpu` flags. With the assets installed, Node.js 18+ can also serve the project via `npm start`.

**For coding agents** read [AGENTS.md](../AGENTS.md) and the [worked example](agent-guide.md). Try the route `library01` → `clock05` → `O`. Add `?to=library01` to the running site’s root URL to open a route plan. The player decides when to start walking. Even without the asset packs, an agent can read the album index and run the code tests.

For deployment, point [site.config.js](../site.config.js) at the parent directory of an extracted, verified edition. The Quark link is for downloads only. See the [hosting guide](hosting.md) and [development notes](development.md).

Hogwarts is an independent fan project with an original layout. The original code and scenes have no general open-source licence. See [credits and dependency licences](../CREDITS.md) before redistributing any part of the work.
