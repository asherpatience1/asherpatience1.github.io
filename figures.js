// The Hexfront board and its bench, drawn as points along edges. The characters are in cast.js.
import { bake, ngon } from './ink.js';
import { place, BOARD, COLS, ROWS, BENCH } from './hexwar.js';

// the hexes of the board, yours and theirs, and the places on the bench
const ring = (x, z, r, n, turn = 0) => { const p = ngon(n, r, turn); return p.map(([a, b], i) => { const [c, d] = p[(i + 1) % n]; return [x + a, 0.02, z + b, x + c, 0.02, z + d, 0, 1, 0]; }); };
export const benchAt = i => [(i - (BENCH - 1) / 2) * 0.86, 4.72];
export function tiles(thin) {
    const list = k => Array.from({ length: COLS * ROWS / 2 }, (_, i) => ring(...place(i + k * BOARD), 0.5, 6)).flat();
    return { me: bake(list(1), 0.09 * thin), bench: bake(Array.from({ length: BENCH }, (_, i) => ring(...benchAt(i), 0.5, 4, Math.PI / 4)).flat(), 0.09 * thin), one: bake(ring(0, 0, 0.5, 6), 0.04 * thin) };
}
