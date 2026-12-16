# asherpatience1.github.io

Personal site / portfolio, designed to show WebGL ability.

Plain HTML, CSS and ES modules, with no build step. To run it locally: `python -m http.server`, then open http://localhost:8000

- `theSite.js`: terrain, GPU particle simulation, camera, post-processing and navigation
- `games.js`: the Time-Killer section and its four small games, played on the same terrain with the same particles
- `colossus.js`: the big game, 100 levels; `ship.js` holds its ships, enemies, bosses and attachments, `ink.js` draws them as points along edges
- `assets/figure.bin`, `assets/figure-small.bin`: the About figure as moving points (gzip: position, then brightness, distance, glow and facing per frame)
- `vendor/three.bundle.min.js`: the parts of Three.js r187 that the site uses, bundled with esbuild
- `assets/land.bin`: land points for the globe, from Natural Earth 110m (Int16 lon/lat pairs, hundredths of a degree)
- `assets/saira.woff2`: Saira typeface (SIL Open Font License)

Perpetually under development.
