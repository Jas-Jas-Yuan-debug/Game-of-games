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
