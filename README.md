# asherpatience1.github.io

Personal site / portfolio, designed to show WebGL ability.

Plain HTML, CSS and ES modules, with no build step. To run it locally: `python -m http.server`, then open http://localhost:8000

- `theSite.js`: terrain, GPU particle simulation, camera, post-processing and navigation
- `games.js`: the Games section, which runs the three games
- `colossus.js`: a space shooter with 100 levels; `ship.js` holds its ships, enemies, bosses and attachments, `ink.js` draws them as points along edges
- `hexfront.js`: an auto-battler against seven computer players. `hexwar.js` holds its rules, `cast.js` the characters and how they move, `arena.js` the place around the board, `sounds.js` the sounds, `figures.js` the outlines of the tiles
- `assets/cast/`: Hexfront's models and paintings, loaded only when it is opened. Made with Meshy
- `cover.js`: Duck and Cover, a first-person shooter drawn like an early 3D console. `coverworld.js` draws it (low resolution, swimming textures, 15-bit colour), `coverlevels.js` holds its three stages, `coverfall.js` the falling bodies, `coversounds.js` the sounds
- `assets/cover/`: its people, textures and sounds, loaded only when it is opened. Models made with Meshy; sounds are CC0 recordings from freesound.org
- `assets/figure.bin`, `assets/figure-small.bin`: the About figure as moving points (gzip: position, then brightness, distance, glow and facing per frame)
- `vendor/three.bundle.min.js`: the parts of Three.js r187 that the site uses, bundled with esbuild
- `assets/land.bin`: land points for the globe, from Natural Earth 110m (Int16 lon/lat pairs, hundredths of a degree)
- `assets/saira.woff2`: Saira typeface (SIL Open Font License)

Perpetually under development.
