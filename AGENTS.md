# AGENTS.md · Hogwarts

This is the browser runtime of a walkable Three.js campus. Start with the visitor's goal. You can guide a walk, explain the project or create something new in a working copy. See the [Chinese walkthrough and creative recipes](docs/agent-guide.md), [English quick start](docs/english.md) and [module map](docs/development.md).

## Choose a way in

1. **Read or plan a tour.** [ui/album.html](ui/album.html) contains the destination index in `const all=`. Read the JSON array as data. Use its exact, case-sensitive IDs. A relative link such as `./?to=library01` opens a walking plan from the visitor’s current position. It does not move the visitor. The map’s **沿路前往** button starts the walk. Space stops it.
2. **Play an extracted offline bundle.** In its `Hogwarts` folder, keep `bin/` and `packs/` together. Run `Open-Windows.cmd` on Windows or `./打开校园漫游.command` on macOS. Use the loopback address printed by the launcher. The archive, version and checksum are listed in [README.md](README.md).
3. **Develop in a clone.** Compare [assets.lock.json](assets.lock.json) with [game/Edition.js](game/Edition.js) and the bundle’s manifest. Use the bundle’s `packs` directory as the read-only source for the commands below. An absolute path is fine. Serving the original bundle will not show edits made in a separate checkout.
4. **Code only.** Without matching packs or an authorized asset host you can still work on code, run tests and design routes. Report which visual or navigation checks still need data. The public download is an archive, not an `assetBase` URL. Do not ask for passwords or cookies.

## Run from the checkout

From the repository root, substitute the actual pack directory for `packs`. Windows can use `py -3` in place of `python3`. With only the required packs, omit all three `--gpu` flags. Read the printed port.

~~~sh
python3 tools/assets.py check packs --gpu
python3 tools/assets.py install packs --gpu
python3 tools/assets.py verify --gpu
python3 serve.py --no-open --port 59741
~~~

## Create and verify

- For a first extension, try the [three-stop walk](docs/agent-guide.md) from `library01` to `clock05` to `O`. Reuse the atlas, its stop IDs and its path planner. Keep player control, interruption and saved progress intact.
- Keep coordinates in metres, +Y up and north along −Z. For a physical change, check geometry, visible support, walking surfaces, light, interaction reach, floor plans and the view from both sides. The source Blender scenes and original baking pipeline are maintained separately.
- Keep downloaded packs, binaries, asset trees and local test outputs out of source commits. Do not edit version hashes to bypass validation. For new data, build a matching edition and preserve the previous one. Respect [credits and rights](CREDITS.md) before redistributing work.
- Run `node --test` and `python3 -B -m unittest discover -s tests` for source changes. For changes under `launcher/` also run `go test ./...` and `go vet ./...` there. No package install is needed for the existing browser runtime or tests.
- For visual changes compare the same position, heading, field of view and quality. Walk the same route, record frame times and check loading errors. Preserve fidelity and movement before reducing size. State the browser, device, changes, checks and any untested cases in your handoff.
