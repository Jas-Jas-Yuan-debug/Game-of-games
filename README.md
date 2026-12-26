# Game of Games

Open the sidebar to switch games. Use the full-screen button to give the current game the whole display. Switching games closes the previous one. Each game's own save system determines which progress persists in this browser.

## Play locally

Keep `index.html`, `sw.js`, `asset-versions.js` and the `games` folder together. On a Mac with Python 3, double-click **Start Games.command**, then open [Game of Games](http://127.0.0.1:8765/). Keep the terminal window open while playing. Press Control-C to stop the server.

On other systems, copy these four items into a clean folder. Run this command there and use the same link. The Python server serves the whole folder, so keep private files and Git metadata outside it.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Blackline and Hogwarts need HTTP and WebGL 2. A static HTTP or HTTPS host can serve the directory unchanged. Keep the compressed files intact and serve them as ordinary binary files. The games decompress them in the browser.

## Games

- Cosmic Barracuda checks more landing routes, Barra-Man V2 adjusts its aim every four simulation ticks, and Beyond the Duat closes the firing gap and picks Isis when no patron is selected.
- [Barra-Man V3](https://barramanv3.netlify.app/) and [Geography Gold Mine](https://geographygoldminer.netlify.app/) include the Christmas editions and their game files, downloaded December 18, 2026. The Netlify hosting toolbar is omitted.
- Blackline uses the December 26 desktop build with the *Apex Rush* soundtrack, 3D alpine terrain, wet surfaces and tyre spray. The web version adds background driving and adaptive boost timing.
- The December 19 Hogwarts Web Edition opens in Classic. Choose **Graphics → Switch to Godot** for the other renderer. Classic contacts Open-Meteo at startup and every 12 minutes for weather at fixed Shenzhen coordinates. It uses simulated conditions if the service is unavailable. See the [model and software credits](games/hogwarts/credits.txt).

Blackline and Hogwarts share the identical Godot WebAssembly engine in `games/engine`. The launcher opens only the selected game. It defaults to Cosmic Barracuda. Barra-Man V2 loads its challenge music on request and Beyond the Duat loads individual tracks as needed.

## Downloads and caching

Hogwarts Classic loads the main castle and outdoor map first. Greenhouse plants load on approach, classroom interiors load when needed and the Quaffle loads on the first throw. Switching to Godot downloads the full Godot game pack.

On HTTPS and localhost, a service worker caches requested static media, models and engine files for up to 30 days per version. It does not preload games. Browsers may evict files earlier. If cache storage is unavailable, the launcher still works over the network.

When importing a fresh compatible Hogwarts export, preserve the lazy loading code in `app.js` and `school.js`. Run `python3 tools/partition_school.py` once on the original unpartitioned packs and matching model manifest. After changing game assets, run `python3 tools/cache_manifest.py` and commit the updated `asset-versions.js`. Use `python3 tools/cache_manifest.py --check` to verify the inventory.

With the local launcher running and the browser tools below installed, run `node training/bandwidth.mjs` for download isolation, audio replay and cache expiration. Run `node training/regions.mjs` to test Hogwarts area loading and a repeat visit.

## Autopilot

In **Blackline**, press **Enter** for Free Drive or start an event. Press **H** or click **Autopilot** in the cockpit. With **Pilot ON**, switching browser tabs keeps the car driving and saving. Press **H** again or use WASD or the arrow keys to take over. Pausing, leaving the race, running out of supplies and finishing an event still stop the pilot.

Press **L** or click **Music ON / OFF** in the upper right to toggle the soundtrack. Music starts on and the browser remembers your choice separately from race progress. Turning music off leaves vehicle and weather sounds enabled.

In **Sprint** (R) and **Knockout** (K), the pilot drafts behind rivals. It can spend 20% charge for a burst when accelerating or passing a pack. Above 135 km/h with one rival ahead, it tries to save 100% for five seconds of boost. It spends the available charge early if it loses the tow or runs short of road before a checkpoint or the finish. In all modes the pilot also aims for the three racing gates to earn +3 E and a 10-second speed bonus.

For the other games that support autopilot, press **Start autopilot** in the launcher, then **Take control** whenever you want to play.

With autopilot on, you can switch browser tabs. The game keeps playing in the original tab and its title shows **Autopilot** while enabled. Leave that tab open. Selecting a different game in the sidebar closes the current game. The simulation runs in the browser, so sleep, tab suspension or browser resource limits can still slow or stop progress.

**Cosmic Barracuda** fills the game area. Use the launcher's fullscreen button to hide the sidebar. Each 600 pixels of width adds another route on average, with at least one route on small screens. Each new landing has a 13% chance of a pickup. Black holes expire after 12 seconds of game time. The limit is one per full 600 pixels of width, with a minimum of one and a maximum of three.

The Cosmic Barracuda pilot searches up to five jumps ahead, including routes through the screen edges. A predicted rocket pickup takes priority over a spring. A PPO policy helps rank intermediate landings. The pilot releases steering and fire on pickup and waits for thrust to end before taking control again. Existing momentum may still carry the player sideways. Some rockets can scroll away or be out of reach.

Manual play pauses on focus loss. With the pilot enabled, switching tabs keeps the flight running while the browser allows background work. Press P or use Pause to stop it deliberately.

A hidden Cosmic Barracuda tab keeps a local session checkpoint for browser reloads. If the pilot loses while you are away, the final altitude stays on screen until you start a new flight.

The two new pilots are opt-in. They use the normal game clock and save progress in this browser. They also advance game menus and answer in-game quizzes using the games' own answer keys. Those steps are scripted.

- In Barra-Man V3, starting at the title screen starts an Expert run, including secret bosses as they unlock. To choose another difficulty, start a fight yourself before enabling autopilot. On a fresh run it unlocks Bar Quake before Ice Guard. The learned policy scores movement and jumps. The pilot simulates candidate inputs on copies of the combat state, prioritizing damage avoidance and then quick clears. It uses unlocked skills and can temporarily equip Aurora armor. **HP lost** totals damage since you enabled the pilot, including hits later healed. Random attacks and taking over a fight in progress can affect results.
- In Geography Gold Mine, the pilot completes the tutorial and continues through Expert. It keeps mining after quota, prioritizing valuable reachable finds and routes that uncover treasure. Near the deadline it compares the value of trips that fit the remaining time and cart space. It tries legal claw nudges for a direct hit before waiting for the swing. At each outpost it buys Turbo Reel and Wide Grip first, then Strength Potion, Cart Extension, Lift Spring, Storm Winch, Lucky Pouch and Rock Study Guide as stock and earned game coins allow. Optional exhibits remain manual.

### Training and evaluation

The policy tables ship with the games. To reproduce training from the repository root, use Node.js, Google Chrome and Playwright (`npm install --no-save playwright`). Run each command separately.

```sh
node training/train.mjs barramanv3
node training/train.mjs geographygoldminer
```

Add `--evaluate` to evaluate the installed policy without writing files. The trainer runs the actual game logic in a disposable headless browser with accelerated simulation time, rendering and audio suppressed. It uses epsilon-greedy tabular Q-learning with a 0.92 discount factor. Training fixtures start individual encounters directly. The validation seed is separate from training.

With the local launcher running, use `node training/check.mjs` to test both full campaigns, including taking control and switching games. It uses a separate browser profile and advances the game clock for testing.

With a local server on port 8765, run `node training/cosmic-field.mjs 8765` to check platform and pickup density, resizing and black hole limits. Use `node training/background.mjs 8765 --cosmic` to check flight continuity across tab switches and hidden reloads.

Run `node training/cosmic-pilot.mjs 8765` to check pickup choices, edge crossings and black hole avoidance. Add `--bench` for 24 seeded flights of 45 simulated seconds each. Run with `--extra` for 12 more flights at 390×844, 1366×768 and 2560×1440. Use `--bench --html=/path/to/previous.html` to run the same benchmark on a previous build. Climb is measured in vertical pixels scrolled to account for different altitude scales across stages. Pull counts ticks inside a gravity field without rocket protection.

Use `--pursuit` for 48 branching rocket courses or `--supercluster` for 24 flights starting at 312.2K LY. Use `--endurance` to extend the six 542×423 Supercluster cases to 60 seconds. The tests track steering and firing during rocket thrust.

Run `node training/cosmic-ppo.mjs 600 training/cosmic-ppo.json` to resume training for another ten minutes. A new output path starts from the initial heuristic. Training uses the game's landing predictor on randomized courses of up to six jumps. Replace `600` with `--evaluate` to compare the initial and trained policies on 2,000 fixed test courses, or with `--install` to embed the trained weights in the game. Run the browser tests after installing.

Run `node training/background.mjs` with the local server running to check actual tab changes, hidden play and manual takeover. Run `node training/background.mjs 8765 --blackline` to check the Godot race, including tab switches, music controls, WASD takeover and explicit pause. Add `--long` to verify that the car stops at the math pit after using its initial 60 E and any perfect-bend rewards. Use `--boost` instead to check that the pilot earns and activates boost in a hidden Knockout race. Use `--boost --sprint` to check a longer burst in Sprint. The test launches a separate Chrome profile. Set `CHROME_PATH` for a custom browser location or add `--no-worker` after the port to test the timer fallback.

The combat agent trained for 2,200 fights with rewards for damage and victories and penalties for lost health, captures, elapsed time and defeats. Mining used 960 full shifts. The reward counts every haul, including those after quota, with a one-time bonus for meeting the target, a mineral variety bonus and penalties for elapsed time and missed quotas. Each validation run tests ten episodes per boss or mine. Combat evaluation uses previously earned skills for each stage, reports cumulative damage separately from end health and measures combat time without menus. The mining evaluation includes representative gear after the first stage. Positive combat scores show health remaining and positive mining scores show total haul. Losses show remaining boss health or partial haul as negative numbers.

Training preloads an explicit list of local scripts and styles for the selected game. The browser can only request entries from this in-memory list. Run `node --test training/resources.test.mjs` to check resource isolation. Update `training/resources.mjs` if you add game dependencies.

### Rebuilding Blackline Web

For the matching December 26 Blackline source, apply `patch -d /path/to/godot -p1 < tools/blackline-web.patch` to a working copy before exporting Web with Godot 4.7.2. Check the changes manually if the source has moved. Keep the arcade HTML wrapper, shared engine loader and `games/blackline/pilot.js`. Replace `index.pck`, update its byte count in the wrapper and regenerate the asset inventory. This patch leaves the native editions unchanged.

To compare boost timing, run `godot --headless --path /path/to/godot --script "$PWD/training/blackline-boost.gd"` from this repository with the patched project. The benchmark uses stock cars and the in-game clock, keeping steering and passing identical across strategies. It runs both events at 11 frame rates for each strategy and reports the charge used for every boost.
