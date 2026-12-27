# Hogwarts

A walkable 3D campus set in the Scottish Highlands at dusk. Built with Three.js and WebGL 2. The map links 100 buildings and sections, including 409 floors and landings. Walk, use stairs, inspect objects or ask the map to guide you.

![Entrance court](courtyard.jpg)

The repository contains the web runtime, vendored browser libraries, source for the local launcher, tests and a data manifest. **The full campus is distributed separately.** A clone alone supports code tests. Playing the world requires matching ZIP packs or a compatible asset endpoint from the maintainer.

## Version 2.3.0

Look closely at the wax seal and parchment on the library desk, the leading on the stained glass and the lanterns along the bridge. The canopy cloth moves around fixed ties, and the water filters reflected edges as you turn. The field guide covers 409 floors and landings plus 44 outdoor stops.

Use asset version `hc-de62b37b252976c3`. Keep the old directory intact until the new build has been verified. [Field notes and limitations in Chinese](release-2.3.md).

## Launch with data packs

Place all matching core archives under `packs/`. Use Python 3.8 or later. On Windows replace `python3` with `py -3`.

```sh
python3 tools/assets.py list
python3 tools/assets.py install packs
python3 tools/assets.py verify
python3 serve.py --port 59741
```

Open the printed loopback URL in a hardware-accelerated browser. Node.js 18+ can also serve the site with `npm start`. Add `--gpu` to the install and verify commands to include optional BC7 packs. If the data is already hosted, set the parent URL in [site.config.js](../site.config.js). The runtime appends the immutable edition ID automatically.

Open the map with **M** and choose **图册** to browse 453 views captured in the running campus. Pick a floor or landmark and use **在校园中寻路** to plan a walk from your current position. Press Space to stop the guide or L to use the lantern.

Move with WASD, hold Shift to run and drag to look around. Press M for the map, J for your journal and R to interact. Hold C to inspect details. Toggle audio with V, interface with H, fullscreen with F and the performance readout with P.

This independent, unofficial project contains original layouts. Public repository access does not grant a separate open-source licence for the project or its assets. See [credits and dependency licences](../CREDITS.md) for third-party material.
