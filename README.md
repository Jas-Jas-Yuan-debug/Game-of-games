# Game of Games

Open the sidebar to switch games. Use the full-screen button to give the current game the whole display. Switching games closes the previous one. Each game's own save system determines which progress persists in this browser.

## Play locally

Keep `index.html` and the `games` folder together. On a Mac with Python 3, double-click **Start Games.command**, then open [Game of Games](http://127.0.0.1:8765/). Keep the terminal window open while playing. Press Control-C to stop the server.

On other systems, run this from the folder containing `index.html` and use the same link.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

Blackline and Hogwarts need HTTP and WebGL 2. A static HTTP or HTTPS host can serve the directory unchanged. Keep the compressed files intact and serve them as ordinary binary files. The games decompress them in the browser.

## Games

- Cosmic Barracuda, Barra-Man V2, and Beyond the Duat retain the original launcher autopilot.
- [Barra-Man V3](https://barramanv3.netlify.app/) and [Geography Gold Mine](https://geographygoldminer.netlify.app/) include the Christmas editions and their game files, downloaded December 18, 2026. The Netlify hosting toolbar is omitted.
- Blackline uses the desktop web build.
- Hogwarts Web Edition opens in Classic. Choose **Graphics → Switch to Godot** for the other renderer. The viewer uses Open-Meteo for optional live weather and falls back to simulated conditions. See the [model and software credits](games/hogwarts/credits.txt).

Blackline and Hogwarts share the identical Godot WebAssembly engine in `games/engine`. The four added games load only when selected.

## Autopilot

Press **Start autopilot** in the launcher, then **Take control** whenever you want to play. The two new pilots are opt-in. They use the normal game clock and save progress in this browser. They also advance game menus and answer in-game quizzes using the games' own answer keys. Those steps are scripted.

- In Barra-Man V3, starting at the title screen starts an Expert run, including secret bosses as they unlock. To choose another difficulty, start a fight yourself before enabling autopilot. The learned policy chooses movement and jumps. A collision guard handles close threats. The pilot fires, uses the equipped skill and retries losses.
- In Geography Gold Mine, the pilot starts or resumes the expedition, plays the tutorial and continues to the Expert mines. Its learned policy chooses how to prioritize reachable targets for each cast. It uses ordinary marks, aim nudges and drops. It leaves shopping and optional exhibits to you.

### Training and evaluation

The policy tables ship with the games. To reproduce training from the repository root, use Node.js, Google Chrome and Playwright (`npm install --no-save playwright`). Run each command separately.

```sh
node training/train.mjs barramanv3
node training/train.mjs geographygoldminer
```

Add `--evaluate` to evaluate the installed policy without writing files. The trainer runs the actual game logic in a disposable headless browser with accelerated simulation time, rendering and audio suppressed. It uses epsilon-greedy tabular Q-learning with a 0.92 discount factor. Training fixtures start individual encounters directly. The validation seed is separate from training.

With the local launcher running, use `node training/check.mjs` to test both full campaigns, including taking control and switching games. It uses a separate browser profile and advances the game clock for testing.

The combat agent trained for 2,200 fights with rewards for damage and victories and penalties for lost health, captures, elapsed time and defeats. Mining used 960 shifts with rewards for haul, mineral variety and meeting quota, and penalties for elapsed time and missed quotas. Each validation run tests ten episodes per boss or mine. Positive combat scores show health remaining and positive mining scores show seconds used. Losses show remaining boss health or partial haul as negative numbers.

Training preloads an explicit list of local scripts and styles for the selected game. The browser can only request entries from this in-memory list. Run `node --test training/resources.test.mjs` to check resource isolation. Update `training/resources.mjs` if you add game dependencies.
