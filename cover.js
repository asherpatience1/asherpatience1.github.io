// Duck and Cover: a first-person shooter that looks like an early home console. A rail runs you from one firefight to the next;
// inside a firefight you walk freely in a marked zone, and cover is simply whatever stands between you and a bullet.
// Your shots land at once. Theirs fly, so they can be seen, sidestepped and ducked.
import { world, Stage, STAND, cast, push, spot, hand } from './coverworld.js';
import { STAGES } from './coverlevels.js';
import { Body } from './coverfall.js';
import { play, hover, fetchSounds } from './coversounds.js';
import { music, compose } from './covermusic.js';
import { play as chime } from './sounds.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches;
const { abs, atan2, ceil, cos, exp, hypot, max, min, PI, random, round, sin, sign } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (k, dt) => 1 - exp(-k * dt), wrap = a => atan2(sin(a), cos(a)), any = (a, b) => a + random() * (b - a), pick = l => l[random() * l.length | 0];

// what you carry: damage, shots a second, spread, kick; rounds in the gun, seconds to reload (none: what you pick up is all there is)
const GUNS = {
    pistol: { name: 'Pistol', hurt: 1, rate: 5.5, spread: 0.004, kick: 0.016, size: 12, reload: 1 },
    rifle: { name: 'Machine gun', hurt: 0.8, rate: 11, spread: 0.016, kick: 0.008, size: 60, most: 180 },
    shotgun: { name: 'Shotgun', hurt: 0.7, rate: 1.5, spread: 0.05, kick: 0.05, size: 10, most: 30, pellets: 9 },
    launcher: { name: 'Grenades', hurt: 7, rate: 1.1, spread: 0, kick: 0.06, size: 4, most: 12, blast: 3.6 },
};
const ORDER = Object.keys(GUNS);
// who you meet: which model, how tall, how tough, how fast, points; then how they shoot: how wide of you, how fast it flies (metres
// a second), shots in a burst, seconds of aiming
const KIND = {
    grunt: { id: 'grunt', size: 1.8, hp: 2, run: 5, points: 100, miss: 0.045, speed: 26, burst: 3, aim: 0.75 },
    elite: { id: 'elite', size: 1.84, hp: 3, run: 5.6, points: 200, miss: 0.016, speed: 34, burst: 2, aim: 0.6 },
    crate: { id: 'crate', size: 1.8, hp: 1, run: 5.2, points: 300 },
    bomber: { id: 'elite', size: 1.84, hp: 3, run: 4.8, points: 250, aim: 0.9 },
    riot: { id: 'riot', size: 1.9, hp: 5, run: 3, points: 300, miss: 0.035, speed: 27, burst: 3, aim: 0.7 },
    heavy: { id: 'heavy', size: 2.15, hp: 18, run: 2.6, points: 1000, miss: 0.05, speed: 27, burst: 22, aim: 1.2 },
    claw: { id: 'claw', size: 1.8, hp: 2, run: 6.6, points: 200 },
    docker: { id: 'docker', size: 2.1, hp: 75, run: 5, points: 5000, miss: 0.03, speed: 27, burst: 3, aim: 0.8, name: 'The Dockmaster' },
    silver: { id: 'silver', size: 1.98, hp: 75, run: 7.4, points: 8000, miss: 0.012, speed: 22, burst: 1, aim: 0.55, name: 'The Count' },
    general: { id: 'general', size: 1.95, hp: 45, run: 5.6, points: 12000, miss: 0.018, speed: 34, burst: 6, aim: 0.6, name: 'The General' },
};
const LIVES = 5, EYE = 1.62, LOW = 0.86;

// ---- writing: a tiny alphabet of 5 by 7 dots, each column one byte
const FONT = { '!': '00005F0000', '%': '2313086462', "'": '0000070000', '+': '08083E0808', ',': '0050300000', '-': '0808080808', '.': '0060600000', '/': '2010080402', ':': '0000360000', '?': '0201510906', 0: '3E5149453E', 1: '00427F4000', 2: '4261514946', 3: '2141454B31', 4: '1814127F10', 5: '2745454539', 6: '3C4A494930', 7: '0171090503', 8: '3649494936', 9: '064949291E', A: '7E1111117E', B: '7F49494936', C: '3E41414122', D: '7F4141221C', E: '7F49494941', F: '7F09090901', G: '3E4149497A', H: '7F0808087F', I: '00417F4100', J: '2040413F01', K: '7F08142241', L: '7F40404040', M: '7F020C027F', N: '7F0408107F', O: '3E4141413E', P: '7F09090906', Q: '3E4151215E', R: '7F09192946', S: '4649494931', T: '01017F0101', U: '3F4040403F', V: '1F2040201F', W: '3F4038403F', X: '6314081463', Y: '0708700807', Z: '6151494543' };
const sheets = {};
function letters(colour) {
    if (sheets[colour]) return sheets[colour];
    const c = document.createElement('canvas'), keys = Object.keys(FONT); c.width = keys.length * 6; c.height = 8; const x = c.getContext('2d'), at = {}; x.fillStyle = colour;
    keys.forEach((k, i) => { at[k] = i * 6; for (let q = 0; q < 5; q++) { const b = parseInt(FONT[k].substr(q * 2, 2), 16); for (let r = 0; r < 7; r++) if (b >> r & 1) x.fillRect(i * 6 + q, r, 1, 1); } });
    return sheets[colour] = { c, at };
}
let hud, ink;
function write(text, x, y, colour = '#fff', k = 1, align = 0) {          // align: 0 left, .5 middle, 1 right
    text = String(text).toUpperCase(); x = round(x - (text.length * 6 - 1) * k * align); y = round(y);
    for (const [c, o] of [['#000', k], [colour, 0]]) { const s = letters(c); for (let i = 0; i < text.length; i++) if (text[i] in s.at) ink.drawImage(s.c, s.at[text[i]], 0, 5, 7, x + i * 6 * k + o, y + o, 5 * k, 7 * k); }
}
const bar = (x, y, w, h, v, c) => { ink.fillStyle = '#000'; ink.fillRect(round(x) - 1, round(y) - 1, round(w) + 2, h + 2); ink.fillStyle = c; ink.fillRect(round(x), round(y), round(w * clamp(v, 0, 1)), h); };

// ---- the state of play
let G, S, saved = null, listening = false;                // saved: the stage and section to continue from
const me = { x: 0, z: 0, eye: EYE, yaw: 0, pitch: 0 }, keys = new Set(), fingers = new Map();
let fire = false, want = 0, aiming = false, k = 4, fine = 2, shown = null;      // k: screen pixels to a dot of writing; fine: dots of the picture in one of those
const size = () => [world.w / fine, world.h / fine];

function fresh(stage, section) {
    S = { stage, n: section, mode: 'intro', t: 0, clock: 0, lives: LIVES, ammo: { pistol: 12, rifle: 0, shotgun: 0, launcher: 0 }, gun: 'pistol', wait: 0, load: 0, kick: 0, rise: 0, flash: 0, hurt: 0, red: 0, from: 0, combo: 0, comboT: 0, shots: 0, hits: 0, shake: 0, bob: 0,
        foes: [], bullets: [], bombs: [], sparks: [], marks: [], loose: [], barrels: [], gifts: [], queue: [], wave: -1, path: null, words: [], boss: null, mark: 0, fade: 1 };
    if (world.ready) build();
}
function build() {
    const def = STAGES[S.stage], b = new Stage(); S.places = []; let x = 0, z = 0, yaw = 0;
    for (const sec of def.sections) { b.from(x, z, yaw); b.tone = def.tone; sec.build(b); S.places.push({ x, z, yaw, sec, solid: b.solid.slice(b.first) }); if (sec.exit) { [x, z] = b.at(...sec.exit); yaw += sec.exit[2] || 0; } }
    S.floors = b.floors.filter(q => q.y > -0.5); S.barrels = S.places.flatMap(p => (p.sec.barrels || []).map(([r, f]) => { const [x, z] = out(r, f, p); return { x, z, hp: 1.5 }; }));
    world.set(b, def.look); shown = S; enter(S.n); waiting(S.n); const p = out(0, 2.4); me.x = p[0]; me.z = p[1]; me.yaw = S.here.yaw; me.pitch = 0; me.eye = EYE;
}
const out = (r, f, p = S.here) => { const a = cos(p.yaw), b = sin(p.yaw); return [p.x + r * a - f * b, p.z - r * b - f * a]; };                 // a section's own metres to the world's, and back
const back = (x, z) => { const p = S.here, a = cos(p.yaw), b = sin(p.yaw), dx = x - p.x, dz = z - p.z; return [dx * a - dz * b, -dx * b - dz * a]; };
function enter(n) {
    S.n = n; S.here = S.places[n]; S.sec = S.here.sec; S.solid = [...(S.places[n - 1]?.solid || []), ...S.here.solid, ...(S.places[n + 1]?.solid || [])]; S.wave = -1; S.queue = []; S.taken = new Map(); S.grid = null;
}
// a boss is there, waiting, before you can see the place
function waiting(n) { const p = S.places[n], e = p?.sec.boss && p.sec.waves[0][0]; if (!e || e[0] === 'heli') return; const m = add(e[0], 0, 0, 0, { still: true }); [m.x, m.z] = out(...e[2], p); m.yaw = p.yaw; }

// ---- finding a way: a grid of half metres round the section, and a search across it
const GW = 62, GH = 118, G0 = -15.5, F0 = -7;
function grid() {
    const g = new Uint8Array(GW * GH), solid = S.solid.filter(b => b.y0 < 1.9 && b.y1 > 0.3);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
        const [x, z] = out(G0 + i / 2, F0 + j / 2); if (!S.floors.some(q => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1)) { g[j * GW + i] = 1; continue; }
        for (const b of solid) { const px = x - b.x, pz = z - b.z; if (px * px + pz * pz > (b.r + 0.5) ** 2) continue; const u = abs(px * b.c - pz * b.s) - b.w, v = abs(px * b.s + pz * b.c) - b.d; if (hypot(max(u, 0), max(v, 0)) < 0.4) { g[j * GW + i] = 1; break; } }
    }
    for (const b of S.barrels) { const [r, f] = back(b.x, b.z), i = round((r - G0) * 2), j = round((f - F0) * 2); if (i < 1 || i > GW - 2 || j < 1 || j > GH - 2) continue; for (const [a, c] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) g[(j + c) * GW + i + a] = 1; }
    return g;
}
const cellOf = (r, f) => clamp(round((f - F0) * 2), 0, GH - 1) * GW + clamp(round((r - G0) * 2), 0, GW - 1), placeOf = c => [G0 + c % GW / 2, F0 + (c / GW | 0) / 2];
function open(c) {                                        // the nearest free square
    const g = S.grid; if (!g[c]) return c; let best = c, d = 1e9; const i = c % GW, j = c / GW | 0;
    for (let q = max(0, j - 5); q < min(GH, j + 6); q++) for (let p = max(0, i - 5); p < min(GW, i + 6); p++) if (!g[q * GW + p]) { const e = (p - i) ** 2 + (q - j) ** 2; if (e < d) { d = e; best = q * GW + p; } }
    return best;
}
function route(from, to) {                                // both in the section's metres; the answer is in the world's
    S.grid ||= grid(); const g = S.grid, a = open(cellOf(...from)), b = open(cellOf(...to)), cost = new Float32Array(GW * GH).fill(1e9), prev = new Int32Array(GW * GH).fill(-1), rings = [[b]]; cost[b] = 0;
    for (let d = 0; d < rings.length && cost[a] > d / 2; d++) for (const c of rings[d] || []) {
        if (cost[c] < d / 2 - 1) continue; const i = c % GW, j = c / GW | 0;
        for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q || i + p < 0 || j + q < 0 || i + p >= GW || j + q >= GH) continue; const n = c + q * GW + p; if (g[n] || p && q && (g[c + p] || g[c + q * GW])) continue; const e = cost[c] + (p && q ? 1.42 : 1); if (e < cost[n] - 1e-4) { cost[n] = e; prev[n] = c; const o = ceil(e * 2); (rings[o] ||= []).push(n); } }
    }
    const cells = [a]; for (let c = a; prev[c] >= 0 && cells.length < 500;) cells.push(c = prev[c]);
    if (cells[cells.length - 1] !== b) return null;
    const clear = (p, q) => { const [r0, f0] = placeOf(p), [r1, f1] = placeOf(q), n = ceil(hypot(r1 - r0, f1 - f0) * 5); for (let i = 1; i < n; i++) if (g[cellOf(mix(r0, r1, i / n), mix(f0, f1, i / n))]) return false; return true; };
    const way = []; for (let i = 0; i < cells.length - 1;) { let j = min(cells.length - 1, i + 40); while (j > i + 1 && !clear(cells[i], cells[j])) j--; way.push(out(...placeOf(cells[j]))); i = j; }
    return way;
}
const inView = (x, z) => [1.7, 1, 0.4].some(y => [0, -0.35, 0.35].some(s => { const a = atan2(x - me.x, z - me.z); return reach([me.x, EYE, me.z], [x + cos(a) * s, y, z - sin(a) * s]); }));
// the nearest square (of every fourth, to be quick) to a place that you cannot see and that leads to `to`; `apart`: how far from there at least
function unseen(from, to, apart = 0) {
    S.grid ||= grid(); const g = S.grid, start = open(cellOf(...to)), [r0, f0] = placeOf(start), met = new Uint8Array(GW * GH), list = [start]; met[start] = 1;
    for (const c of list) { const i = c % GW, j = c / GW | 0; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = c + q * GW + p; if (i + p < 0 || i + p >= GW || j + q < 0 || j + q >= GH || met[n] || g[n]) continue; met[n] = 1; list.push(n); } }
    const far = list.filter(c => c % 2 && (c / GW | 0) % 2).map(c => { const [r, f] = placeOf(c); return [hypot(r - from[0], f - from[1]), r, f]; }).filter(([, r, f]) => f > S.sec.zone[1] + 3 && hypot(r - r0, f - f0) >= apart).sort((a, b) => a[0] - b[0]);
    for (const [, r, f] of far) if (!inView(...out(r, f))) return [r, f]; return null;
}
const under = (x, y, z) => { const h = cast(S.solid, [x, y + 0.3, z], [0, -1, 0], 0.5); return !!h; };        // something to stand on up there
const reach = (o, p) => { const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], l = hypot(...d) || 1; return !cast(S.solid, o, d.map(v => v / l), l - 0.05); };
const head = () => [me.x, me.eye, me.z], chest = () => [me.x, me.eye - 0.22, me.z];

// ---- sparks, smoke, noise and points
function spark(p, n, c, speed = 3, size = 0.05, life = 0.5) { for (let i = 0; i < n && S.sparks.length < 160; i++) S.sparks.push({ x: p[0], y: p[1], z: p[2], a: any(-1, 1) * speed, b: any(0, 1.3) * speed, c: any(-1, 1) * speed, s: size * any(0.6, 1.5), life: life * any(0.6, 1.2), c0: c }); }
function smoke(p, n, size, c = [0.5, 0.48, 0.46]) { for (let i = 0; i < n && S.sparks.length < 190; i++) S.sparks.push({ x: p[0] + any(-1, 1) * size, y: p[1] + any(0, 1) * size, z: p[2] + any(-1, 1) * size, a: any(-0.6, 0.6), b: any(0.6, 1.8), c: any(-0.6, 0.6), s: size * any(0.5, 1), life: any(0.5, 1), c0: c, puff: 1 }); }
const side = p => -sin(wrap(atan2(me.x - p[0], me.z - p[2]) - me.yaw)), off = p => hypot(me.x - p[0], me.eye - p[1], me.z - p[2]), sound = (n, p, loud) => p ? play(G.audio, n, side(p), off(p), loud) : play(G.audio, n, 0, 0, loud), shake = v => { if (!calm) S.shake = max(S.shake, v); }, glare = (p, v) => { const u = world.shared.uFlash.value; if (v > u.w) u.set(p[0], p[1], p[2], calm ? v * 0.4 : v); };
const tell = (text, ms = 1600, small = '') => { S.big = { text, small, until: S.t + ms / 1000 }; };
const note = text => { S.note = { text, until: S.t + 1.4 }; };
const points = (n, p, label = '') => { G.add(n); S.words.push({ p, text: label + n, life: 0.9 }); };
function blast(p, radius, hurt, mine = true) {
    sound('boom', p); shake(0.5); glare(p, 1.6); spark(p, 18, [2, 1.2, 0.4], 7, 0.09, 0.7); smoke(p, 9, radius * 0.24, [1.4, 0.8, 0.35]); smoke(p, 7, radius * 0.28);
    if (hurt) for (const m of [...S.foes]) { if (m.dead) continue; const d = hypot(m.x - p[0], (m.y + 0.9 - p[1]) * 0.7, m.z - p[2]); if (d < radius + 0.4) wound(m, hurt * (1 - d / (radius + 0.4) * 0.5), 'blast', [m.x - p[0], 0, m.z - p[2]]); }
    for (const b of [...S.barrels]) if (hypot(b.x - p[0], b.z - p[2]) < radius) b.fuse ??= any(0.08, 0.25);
    if (hurt && S.heli && hypot(S.heli.x - p[0], S.heli.y - p[1], S.heli.z - p[2]) < radius + 2.5) harmHeli(hurt);
    if (!mine && hypot(me.x - p[0], me.eye - 0.5 - p[1], me.z - p[2]) < radius * 0.75 && reach([p[0], p[1] + 0.2, p[2]], head())) ouch(p);
}
function pop(b) { const i = S.barrels.indexOf(b); if (i < 0) return; S.barrels.splice(i, 1); S.grid = null; G.add(50); blast([b.x, 0.6, b.z], 4, 8, false); }
function ouch(p) {
    if (S.hurt > 0 || S.mode !== 'fight') return;
    S.lives--; S.hurt = 1.2; S.red = 1; S.combo = 0; S.from = atan2(p[0] - me.x, p[2] - me.z); sound('ouch'); shake(0.4);
    if (S.lives <= 0) lose('You went down');
}
function lose(reason) { S.mode = 'lost'; saved = [S.stage, S.n]; rest(); G.end(reason, null, 'Continue'); document.exitPointerLock?.(); }

// ---- your gun: the shot lands the moment you fire
function swap(id) { if (!id || id === S.gun || S.ammo[id] <= 0 && id !== 'pistol') return; S.gun = id; S.load = 0; S.wait = 0.25; S.draw = 0.25; sound('swap'); }
function reload() { if (S.gun !== 'pistol' || S.load > 0 || S.ammo.pistol >= GUNS.pistol.size) return; S.load = GUNS.pistol.reload; sound('reload'); }
const near = (o, d, a, b) => {                            // how close a ray passes to a stick from a to b, and how far along
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [a[0] - o[0], a[1] - o[1], a[2] - o[2]], uu = u[0] ** 2 + u[1] ** 2 + u[2] ** 2, ud = u[0] * d[0] + u[1] * d[1] + u[2] * d[2], wd = w[0] * d[0] + w[1] * d[1] + w[2] * d[2], wu = w[0] * u[0] + w[1] * u[1] + w[2] * u[2], q = uu - ud * ud;
    const s = clamp(q > 1e-6 ? (ud * wd - wu) / q : 0, 0, 1), t = wd + s * ud; return [hypot(w[0] + u[0] * s - d[0] * t, w[1] + u[1] * s - d[1] * t, w[2] + u[2] * s - d[2] * t), t];
};
function touched(m, o, d, give) {                         // where a shot meets somebody
    const z = m.size, top = spot(m, 0, 0.93, 0.02), neck = spot(m, 0, 0.8, 0), hip = spot(m, 0, 0.48, 0), wide = m.kind === 'heavy' ? 0.19 : 0.135; let best = null;
    for (const [a, b, r, part] of [[spot(m, 0, 0.9, 0.02), top, 0.075, 'head'], [hip, neck, wide, 'body'], [[m.x, m.y + 0.1, m.z], hip, 0.12, 'legs']]) { const [q, t] = near(o, d, a, b); if (q < r * z * give && t > 0.1 && (!best || t < best.t - 0.3)) { best = { t, part }; if (part === 'head') break; } }
    return best;
}
function shootRay(o, d, hurt, give) {
    let far = 90, hit = null; const wall = cast(S.solid, o, d, far); if (wall) { far = wall.t; hit = { wall }; }
    if (d[1] < 0 && -o[1] / d[1] < far) { far = -o[1] / d[1]; hit = { ground: 1 }; }
    for (const b of S.barrels) { const [q, t] = near(o, d, [b.x, 0.25, b.z], [b.x, 0.85, b.z]); if (q < 0.42 && t > 0 && t < far) { far = t; hit = { barrel: b }; } }
    for (const b of S.bombs) if (!b.mine) { const [q, t] = near(o, d, [b.x, b.y, b.z], [b.x, b.y + 0.01, b.z]); if (q < (b.big || 0.22) + 0.14 * give && t > 0 && t < far) { far = t; hit = { bomb: b }; } }
    for (const m of S.foes) if (!m.dead) { const h = touched(m, o, d, give); if (h && h.t < far) { far = h.t; hit = { man: m, part: h.part }; } }
    if (S.heli && !S.heli.down) for (const [a, b, r] of heliBody()) { const [q, t] = near(o, d, a, b); if (q < r && t > 0 && t < far) { far = t; hit = { heli: 1 }; } }
    const p = [o[0] + d[0] * far, o[1] + d[1] * far, o[2] + d[2] * far]; if (!hit) return false;
    if (hit.man) wound(hit.man, hurt, hit.part, d, p);
    else if (hit.barrel) { hit.barrel.hp -= hurt; spark(p, 3, [2, 1, 0.4]); if (hit.barrel.hp <= 0) hit.barrel.fuse ??= 0.02; }
    else if (hit.bomb) hit.bomb.shot = true;
    else if (hit.heli) { harmHeli(hurt); spark(p, 3, [1.8, 1.6, 1], 4); }
    else { spark(p, 3, [0.9, 0.85, 0.7], 2.5, 0.04, 0.35); if (random() < 0.4) sound('ricochet', p); if (hit.wall) { if (S.marks.length > 59) S.marks.shift(); S.marks.push([0, 1, 2].map(i => p[i] + hit.wall.n[i] * 0.02)); } return false; }
    return true;
}
// every press counts, however short: it is kept until the gun can answer it, and a quick finger beats holding the button down
function press() { want = 0.3; if (S.gun === 'pistol') S.wait = max(0, S.wait - 0.1); }
function shoot() {
    const g = GUNS[S.gun]; if (S.wait > 0 || S.load > 0) return; want = 0;
    if (S.ammo[S.gun] <= 0) { if (S.gun === 'pistol') reload(); else swap(ORDER.slice().reverse().find(id => S.ammo[id] > 0) || 'pistol'); return; }
    const o = head(), dir = s => { const a = me.yaw + any(-s, s), b = me.pitch + any(-s, s) * 0.8; return [-sin(a) * cos(b), sin(b), -cos(a) * cos(b)]; };
    S.ammo[S.gun]--; S.wait = 1 / g.rate; S.kick = 1; S.flash = 0.05; S.shots++; sound(S.gun); glare([o[0] - sin(me.yaw) * 0.8, o[1], o[2] - cos(me.yaw) * 0.8], 0.8);
    if (g.blast) { const d = dir(0); S.bombs.push({ x: o[0] + d[0] * 0.6, y: o[1] - 0.12, z: o[2] + d[2] * 0.6, a: d[0] * 26, b: d[1] * 26 + 1.6, c: d[2] * 26, mine: true, fuse: 2.5, fall: 9 }); S.hits++; }
    else { let hit = false; for (let i = 0; i < (g.pellets || 1); i++) hit = shootRay(o, dir(g.spread * (aiming ? 0.35 : 1)), g.hurt, touch ? 1.6 : 1.25) || hit; if (hit) S.hits++; }
    const up = g.kick * (aiming ? 0.6 : 1); me.pitch = min(1.3, me.pitch + up); S.rise += up;              // the kick, which settles by itself
    if (!S.ammo[S.gun] && S.gun === 'pistol') reload();
}
function wound(m, hurt, part, d, p) {
    if (m.dead || m.still) return; const K = KIND[m.kind], boss = !!K.name, front = -(d[0] * sin(m.yaw) + d[2] * cos(m.yaw)) / (hypot(d[0], d[2]) || 1);
    if (m.kind === 'riot' && m.shield && part !== 'head' && part !== 'blast' && front > 0.2) { if (p) spark(p, 4, [1.6, 1.6, 1.2], 4); sound('clank', p); m.push = 0.12; return; }
    if (part === 'head') hurt *= boss || m.kind === 'heavy' ? 1.8 : 3;
    m.hp -= hurt; m.white = 0.09; S.mark = 0.14; const skull = part === 'head'; sound(skull ? 'head' : 'hit'); if (p) if (skull) { spark(p, 18, [0.35, 0.95, 2.6], 5, 0.05, 0.55); S.sparks.push({ x: p[0], y: p[1], z: p[2], a: 0, b: 0, c: 0, s: 1.1, life: 0.12, c0: [0.8, 1.6, 2.6], puff: 1 }); } else spark(p, 4, [1.2, 0.25, 0.2], 2.5, 0.045, 0.4);
    if (m.hp > 0) { if (!boss && (m.kind !== 'heavy' || hurt >= 3)) { m.stun = 0.35; m.state = 'stun'; } if (boss) stirred(m); return; }
    S.combo = min(8, S.comboT > 0 ? S.combo + 1 : 1); S.comboT = 2.2; drop(m, d, part === 'blast' ? 5.5 : hurt > 2 ? 3.6 : 2.8, part);
    points(K.points * S.combo + (part === 'head' ? 100 : 0), spot(m, 0, 1.06, 0), part === 'head' ? 'HEAD ' : '');
    if (m.kind === 'crate') S.gifts.push({ x: m.x, y: m.y + 1, z: m.z, what: S.lives < LIVES && random() < 0.4 ? 'life' : S.given ? pick(['rifle', 'shotgun', 'launcher']) : 'rifle', t: 0 }), S.given = true; if (boss) bossDown(m);
}

function drop(m, push, speed, part) {                     // dead: from here on the body falls by itself
    m.dead = 0.001; release(m); sound('die', [m.x, m.y + 1, m.z], m.size > 1.94 ? 1.4 : 1); const at = hand(m); m.body = new Body(m, S.solid, push, speed, part, part === 'blast' ? 1.5 : 0.6);
    if (m.kind !== 'crate' && m.kind !== 'claw' && m.kind !== 'bomber') S.loose.push({ x: at[0], y: at[1], z: at[2], a: push[0] + any(-1, 1), b: any(1, 2.5), c: push[2] + any(-1, 1), turn: any(0, 6), spin: any(-9, 9), life: 4.2 });
}

// ---- them
function add(kind, r, f, y = 0, extra) { const [x, z] = out(r, f), K = KIND[kind], m = { kind, id: K.id, size: K.size, hp: K.hp * (1 + S.stage * 0.1), x, y, z, yaw: S.here.yaw, pose: { ...STAND }, want: STAND, t: 0, state: 'go', white: 0, step: random() * 6, ...extra }; m.full = m.hp; S.foes.push(m); return m; }
function arrive([kind, place, from, , y = 0]) {
    if (kind === 'heli') { const [x, z] = out(...from); S.heli = { x, z, y: 14, yaw: 0, hp: 95, full: 95, t: 0, next: 3, act: '', turn: 0 }; return; }
    const goal = typeof place === 'number' ? S.sec.spots[place] : place;
    if (y) {                                              // up on something: walk along it, or climb up from behind
        const s = sign(goal[0]) || 1, way = (S.sec.up || []).map(([r, f]) => [r * s, f]), [start] = way.splice(0, 1), m = add(kind, ...(start || goal), start ? y : y - 1.7, { high: y, rise: !start, pose: { ...(start ? STAND : DUCK) } });
        m.path = start ? [...way, goal].map(q => out(...q)) : []; return;
    }
    const K = KIND[kind], here = K.name && S.foes.find(m => m.still), m = here || add(kind, from[0], from[1]); if (typeof place === 'number' && !S.taken.has(place)) { m.spot = place; S.taken.set(place, m); }
    S.grid ||= grid(); if (here) { m.still = false; from = back(m.x, m.z); } else { from = unseen(from, goal) || placeOf(open(cellOf(...from))); [m.x, m.z] = out(...from); }
    if (kind === 'crate') m.end = unseen(goal, from, 9) || goal; m.path = route(from, m.end || goal) || [out(...goal)]; if (K.name) { S.boss = m; tell(KIND[kind].name, 2400); }
}
const release = m => { if (m.spot !== undefined && S.taken.get(m.spot) === m) S.taken.delete(m.spot); m.spot = undefined; };
function move(m, dt, speed) {                             // along the path; true when there
    let left = speed * dt; while (m.path?.length && left > 0) { const [x, z] = m.path[0], dx = x - m.x, dz = z - m.z, l = hypot(dx, dz); if (l > 0.02) m.yaw += wrap(atan2(dx, dz) - m.yaw) * ease(14, dt); if (l <= left) { m.x = x; m.z = z; left -= l; m.path.shift(); } else { m.x += dx / l * left; m.z += dz / l * left; left = 0; } }
    m.step += speed * dt * 2.1; const s = sin(m.step), c = cos(m.step); m.want = { ...STAND, lL: s * 0.8, lR: -s * 0.8, kL: 0.3 + 0.9 * max(0, c), kR: 0.3 + 0.9 * max(0, -c), aL: -s * 0.8, bL: 1.2, aR: 0.55 + s * 0.2, bR: 1.1, lean: 0.24, twist: -s * 0.15 }; return !m.path?.length;
}
const DUCK = { ...STAND, lL: 1.75, kL: 2.5, lR: 1.5, kR: 2.6, aL: 1.1, bL: 1.1, aR: 0.9, bR: 1.3, lean: 0.42, nod: -0.1, in: 0.2 }, AIM = { ...STAND, aL: 1.46, bL: 0.12, aR: 1.5, bR: 0.05, in: 0.42, lL: 0.16, kL: 0.2, lR: -0.2, kR: 0.14, lean: 0.06 }, HIT = { ...STAND, lean: -0.35, aL: 0.7, bL: 0.6, aR: 0.5, bR: 0.9, lL: 0.3, kL: 0.6, lR: -0.15, kR: 0.3, nod: 0.3 };
const face = (m, dt, k = 9) => { m.yaw += wrap(atan2(me.x - m.x, me.z - m.z) - m.yaw) * ease(k, dt); };
const toward = (m, p, k, dt) => { m.x += (p[0] - m.x) * ease(k, dt); m.z += (p[1] - m.z) * ease(k, dt); };
function away(m) {                                        // somewhere else to hide
    const free = S.sec.spots.map((s, i) => i).filter(i => !S.taken.has(i) && i !== m.last && (!KIND[m.kind].name || S.sec.spots[i][1] < 24.5));      // bosses stay close
    if (!free.length) return false;
    const i = pick(free), way = route(back(m.x, m.z), S.sec.spots[i]); if (!way) return false; release(m); m.last = m.spot = i; S.taken.set(i, m); m.path = way; m.state = 'go'; return true;
}
function peek(m) {                                        // which way to lean out to see you, if any
    const [r, f] = back(m.x, m.z); for (const s of [0, 0.7, -0.7, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4]) { const [x, z] = out(r + s, f); if (s && (m.high ? !under(x, m.y, z) : S.grid?.[cellOf(r + s, f)])) continue; if (reach([x, m.y + m.size * 0.8, z], [me.x, EYE - 0.1, me.z])) return [x, z]; } return null;
}
function shot(m, miss, speed, size = 1) {                 // one of theirs, from the gun in their hand: it has to fly to you
    miss *= 1.7 - S.stage * 0.3; const o = hand(m), [tx, ty, tz] = chest(); o[0] += sin(m.yaw) * 0.45; o[2] += cos(m.yaw) * 0.45; const l = hypot(tx - o[0], ty - o[1], tz - o[2]), a = atan2(tx - o[0], tz - o[2]) + any(-miss, miss), b = Math.asin((ty - o[1]) / l) + any(-miss, miss) * 0.5;
    const q = { x: o[0], y: o[1], z: o[2], a: sin(a) * cos(b), b: sin(b), c: cos(a) * cos(b), v: speed, life: 3, size }; S.bullets.push(q); m.flash = 0.06; glare(o, 0.6); sound('theirs', o); return q;
}
function lob(m, opt = {}) {                               // thrown so that it lands at your feet
    const o = hand(m), T = clamp(hypot(me.x - o[0], me.z - o[2]) / 13, 0.9, 1.7), fall = 9; S.bombs.push({ x: o[0], y: o[1] + 0.2, z: o[2], a: (me.x + any(-0.5, 0.5) - o[0]) / T, c: (me.z + any(-0.5, 0.5) - o[2]) / T, b: (0.12 - o[1] + fall * T * T / 2) / T, fall, fuse: T + 0.9, radius: 3.2, ...opt }); sound('throw', o);
}
const busy = () => S.foes.filter(m => !m.dead && (m.state === 'aim' || m.state === 'fire')).length;

function think(m, dt) {
    const K = KIND[m.kind], far = hypot(me.x - m.x, me.z - m.z), over = S.mode !== 'fight'; m.t += dt; m.white = max(0, m.white - dt); m.flash = max(0, (m.flash || 0) - dt); m.push = max(0, (m.push || 0) - dt);
    if (m.still) return; if (m.dead) { m.dead += dt; m.body.step(dt, p => sound('fall', p)); return; }
    if (!m.high && m.y > 0) return leap(m, dt);
    if (m.state === 'stun') { m.stun -= dt; m.want = HIT; if (m.stun <= 0) { m.state = m.path?.length || ['claw', 'riot', 'heavy', 'crate'].includes(m.kind) ? 'go' : 'hide'; m.t = 0; m.rest = any(0.3, 0.9); } return; }
    if (m.kind === 'crate') { if (move(m, dt, K.run)) { const at = back(m.x, m.z), to = inView(m.x, m.z) && (m.tries = (m.tries || 0) + 1) < 4 && unseen(at, at); if (to) m.path = route(at, to); else m.gone = true; } return; }
    if (m.kind === 'claw') return claw(m, dt, K, far, over);
    if (m.kind === 'riot' || m.kind === 'heavy') return tank(m, dt, K, far, over);
    if (K.name) return boss(m, dt, K, far, over);
    if (m.state === 'go') {
        if (m.rise && m.y < m.high) { m.y = min(m.high, m.y + dt * 2.6); m.want = DUCK; face(m, dt); return; }
        if (move(m, dt, K.run)) { m.state = 'hide'; m.t = 0; m.rest = any(0.1, 0.7); m.home = [m.x, m.z]; }
    } else if (m.state === 'hide') {
        m.want = DUCK; face(m, dt); if (m.home) toward(m, m.home, 7, dt);
        if (m.t > m.rest && !over && busy() < 2 + S.stage) {
            if ((m.turns = (m.turns || 0) + 1) > 2 && !m.high && random() < 0.5) { m.turns = 0; if (away(m)) return; }
            m.lean = peek(m); if (!m.lean) { m.t = 0; m.rest = 0.6; if (m.high && (m.lost = (m.lost || 0) + 1) > 3) { m.high = 0; m.home = null; return; } if (!m.high) away(m); return; } m.state = 'aim'; m.t = 0; m.left = K.burst || 1;
        }
    } else if (m.state === 'aim') {
        m.want = m.kind === 'bomber' ? { ...AIM, aR: 2.6, bR: 0.6, aL: 1.2, lean: -0.12, in: 0.1 } : AIM; face(m, dt, 12); toward(m, m.lean, 8, dt);
        if (m.t > K.aim * (1 - S.stage * 0.1)) { m.state = 'fire'; m.t = 0; m.next = 0; }
    } else if (m.state === 'fire') {
        face(m, dt, 6); m.next -= dt; m.want = { ...AIM, aR: 1.5 + (m.flash > 0 ? 0.1 : 0), aL: 1.46 + (m.flash > 0 ? 0.1 : 0) };
        if (m.left > 0 && m.next <= 0 && !over) { m.left--; if (m.kind === 'bomber') { lob(m); m.next = 0.5; } else { shot(m, K.miss, K.speed + S.stage * 2); m.next = 0.16; } }
        if (m.left <= 0 && m.next <= -0.35) { m.state = 'hide'; m.t = 0; m.rest = any(1, 2.4) - S.stage * 0.2; }
    }
}
function leap(m, dt) {                                    // up there with no view of you: over the edge and down
    if (!m.land) { const c = cellOf(...back(m.x, m.z)); let d = 1e9; S.grid ||= grid(); for (let n = 0; n < GW * GH; n++) { if (S.grid[n]) continue; const e = hypot(n % GW - c % GW, (n / GW | 0) - (c / GW | 0)); if (e >= d) continue; const [x, z] = out(...placeOf(n)); if (!cast(S.solid, [x, m.y + 0.3, z], [0, -1, 0], m.y + 0.2)) { d = e; m.land = [x, z]; } } m.land ||= [m.x, m.z]; m.sink = 0; }
    const dx = m.land[0] - m.x, dz = m.land[1] - m.z, l = hypot(dx, dz), go = min(l, 4.5 * dt); if (l > 0.01) { m.x += dx / l * go; m.z += dz / l * go; m.yaw += wrap(atan2(dx, dz) - m.yaw) * ease(14, dt); }
    m.want = DUCK; if (l < 0.1 || !under(m.x, m.y, m.z)) { m.sink += 14 * dt; m.y -= m.sink * dt; } if (m.y <= 0) { m.y = 0; m.land = null; if (!away(m)) { m.state = 'hide'; m.t = 0; } }
}
function claw(m, dt, K, far, over) {                      // runs at you, and has to be stopped
    if (m.state === 'hide') m.state = 'go';
    if (m.state === 'back') { if (move(m, dt, K.run)) m.state = 'go'; return; }
    if (m.state === 'strike') {
        face(m, dt, 12); m.want = m.t < 0.5 ? { ...AIM, aR: 2.7, aL: 2.5, bR: 0.3, bL: 0.3, in: 0, lean: -0.15 } : { ...AIM, aR: 0.6, aL: 0.5, lean: 0.5, lL: 0.7, in: 0.3 };
        if (m.t > 0.5 && !m.done) { m.done = true; sound('swish', [m.x, 1.2, m.z]); if (far < 2.3 && !over) ouch([m.x, 0, m.z]); }
        if (m.t > 0.95) { const [r, f] = back(m.x, m.z); m.path = route([r, f], [clamp(r + any(-5, 5), -S.sec.zone[0], S.sec.zone[0]), f + 5]); m.state = m.path ? 'back' : 'go'; m.t = 0; m.done = false; } return;
    }
    m.look = (m.look || 0) - dt; if (far < 1.9) { m.state = 'strike'; m.t = 0; m.done = false; return; }
    if (m.look <= 0 && (far < 9 || !m.path?.length)) { m.look = 0.35; m.path = route(back(m.x, m.z), back(me.x, me.z)) || m.path; } if (m.path?.length) move(m, dt, K.run); else { face(m, dt); m.want = AIM; }
}
function tank(m, dt, K, far, over) {                      // walks in the open: one behind a shield, one in armour
    const heavy = m.kind === 'heavy'; m.shield = !heavy && m.state !== 'fire' && m.state !== 'aim'; if (m.state === 'hide') m.state = 'go';
    const hold = heavy ? { ...AIM, aR: 0.75, bR: 0.9, aL: 0.85, bL: 0.9, lean: 0.04, in: 0.3 } : { ...AIM, aL: 1.35, bL: 0.5, aR: 0.5, bR: 1.3 };
    if (m.state === 'go') { const there = move(m, m.push > 0 ? 0 : dt, K.run); m.want = { ...m.want, aR: hold.aR, bR: hold.bR, aL: hold.aL, bL: hold.bL, in: hold.in, lean: 0.12, twist: 0 }; if (there) { m.state = 'wait'; m.t = 0; m.rest = heavy ? 0.4 : any(0.6, 1.4); } else if (far < 18 && !heavy) face(m, dt, 14); }
    else if (m.state === 'wait') { face(m, dt); m.want = hold; if (m.t > m.rest && !over) { m.t = 0; if (!reach([m.x, m.size * 0.8, m.z], [me.x, EYE - 0.1, me.z])) { m.path = route(back(m.x, m.z), [any(-3, 3), any(12, 18)]); m.state = 'go'; return; } m.left = K.burst; m.state = 'aim'; if (heavy) sound('spin', [m.x, 1.2, m.z]); } }
    else if (m.state === 'aim') { face(m, dt, 10); m.want = heavy ? hold : AIM; if (m.t > K.aim) { m.state = 'fire'; m.t = 0; m.next = 0; } }
    else if (m.state === 'fire') {
        face(m, dt, heavy ? 1.6 : 6); m.next -= dt; m.want = heavy ? hold : AIM;
        if (m.left > 0 && m.next <= 0 && !over) { m.left--; m.next = heavy ? 0.085 : 0.16; shot(m, K.miss, K.speed); }
        if (m.left <= 0 && m.next < -0.5) { const [r, f] = back(m.x, m.z), to = heavy ? [clamp(r + any(-6, 6), -8, 8), clamp(f + any(-3, 1), 13, 24)] : [clamp(r + any(-3, 3), -6, 6), max(S.sec.zone[1] + 1.4, f - 2.5)]; m.path = route([r, f], to); m.state = 'go'; m.t = 0; }
    }
}
const COUNT = () => S.foes.filter(m => !m.dead && !m.still && m.kind !== 'crate').length;
function call(...list) { note('Reinforcements'); S.queue.push(...list); S.since = 0; }
function stirred(m) {                                     // a boss calls for help at two thirds and at one third
    for (const q of [0.66, 0.33]) if (m.hp < m.full * q && !(m.called ||= {})[q]) { m.called[q] = 1; const c = m.kind === 'silver', kind = c ? 'claw' : 'grunt'; call([kind, c ? [-3, 12] : 0, [-6, 30], 0.2], [kind, c ? [3, 12] : 1, [6, 30], 0.8], ['crate', [-9, 14], [9, 14], 2.5]); }
}
function boss(m, dt, K, far, over) {
    const silver = m.kind === 'silver';
    if (m.state === 'go') { if (move(m, dt, K.run)) { m.state = 'hide'; m.t = 0; m.rest = any(0.3, 0.8); } }
    else if (m.state === 'hide') {
        m.want = silver ? STAND : DUCK; face(m, dt);
        if (m.t > m.rest && !over) { m.lean = peek(m); if (!m.lean) { if (!away(m)) m.t = 0; return; } m.act = silver ? pick(['fan', 'fan', 'lunge']) : random() < 0.4 ? 'throw' : 'burst'; m.state = 'aim'; m.t = 0; m.left = m.act === 'burst' ? K.burst : m.act === 'fan' ? 3 : 1; }
    } else if (m.state === 'aim') {
        m.want = m.act === 'burst' ? AIM : { ...AIM, aR: 2.5, bR: 0.7, lean: -0.12, in: 0 }; face(m, dt, 12); toward(m, m.lean, 8, dt);
        if (m.t > K.aim) { m.state = m.act === 'lunge' ? 'lunge' : 'fire'; m.t = m.next = m.cut = 0; m.done = false; }
    } else if (m.state === 'lunge') {                     // across the room, for one cut
        m.look = (m.look || 0) - dt;
        if (far > 2 && m.t < 3 && !m.cut) { if (m.look <= 0) { m.look = 0.3; m.path = route(back(m.x, m.z), back(me.x, me.z)); } if (m.path?.length) move(m, dt, 10); else m.t = 9; }
        else { m.cut += dt; face(m, dt, 12); m.want = m.cut < 0.35 ? { ...AIM, aR: 2.7, bR: 0.3, in: 0 } : { ...AIM, aR: 0.6, lean: 0.5, lL: 0.7, in: 0.3 }; if (m.cut > 0.35 && !m.done) { m.done = true; sound('swish', [m.x, 1.2, m.z]); if (far < 2.5 && !over) ouch([m.x, 0, m.z]); } if (m.cut > 0.8 && !away(m)) { m.state = 'hide'; m.t = 0; m.rest = 0.5; } }
    } else if (m.state === 'fire') {
        face(m, dt, 6); m.next -= dt; m.want = m.act === 'burst' ? { ...AIM, aR: m.flash > 0 ? 1.62 : 1.5 } : { ...AIM, aR: m.next > 0.2 ? 0.7 : 2.4, in: 0, lean: 0.15 };
        if (m.left > 0 && m.next <= 0 && !over) {
            m.left--; if (m.act === 'throw') { lob(m, m.kind === 'docker' ? { big: 0.45, barrel: true, radius: 3.4 } : {}); m.next = 0.6; }
            else if (m.act === 'fan') { for (const a of [-0.16, -0.08, 0, 0.08, 0.16]) { const b = shot(m, 0, K.speed), c = cos(a), s = sin(a); [b.a, b.c] = [b.a * c + b.c * s, b.c * c - b.a * s]; b.knife = true; } m.next = 0.55; }
            else if (m.kind === 'docker') { for (let i = 0; i < 6; i++) shot(m, 0.07, K.speed); m.next = 0.7; } else { shot(m, K.miss, K.speed); m.next = 0.15; }
        }
        if (m.left <= 0 && m.next < -0.3 && !away(m)) { m.state = 'hide'; m.t = 0; m.rest = 0.8; }
    }
}
function bossDown(m) { S.queue = []; for (const o of S.foes) if (!o.dead && o !== m) { o.hp = 0; drop(o, [o.x - m.x, 0, o.z - m.z], 1.5, 'body'); } S.bullets = []; S.bombs = S.bombs.filter(b => b.mine); S.boss = null; shake(0.4); tell('Boss down', 2200); }

// ---- the last boss arrives by helicopter
const heliAt = (r, u, f) => { const h = S.heli, a = cos(h.yaw), b = sin(h.yaw), y = u * cos(h.turn) - r * sin(h.turn) * 0.4; return [h.x + r * a + f * b, h.y + y, h.z - r * b + f * a]; };       // steps to one side, up, and towards its nose
const heliBody = () => [[heliAt(0, 0, 2), heliAt(0, 0, -1.6), 1.05], [heliAt(0, 0.3, -2), heliAt(0, 0.7, -6), 0.35]];
function harmHeli(hurt) {
    const h = S.heli; if (!h || h.down) return; h.hp -= hurt; h.white = 0.06; S.mark = 0.12; sound('hit');
    for (const q of [0.7, 0.4]) if (h.hp < h.full * q && !(h.called ||= {})[q]) { h.called[q] = 1; call(['elite', 0, [-14, 22], 0.2], ['elite', 1, [14, 24], 0.8], ['crate', [-12, 13], [12, 13], 2]); }
    if (h.hp <= 0) { h.down = 0.001; points(5000, [h.x, h.y, h.z]); sound('boom', [h.x, h.y, h.z]); }
}
function fly(dt) {
    const h = S.heli; h.t += dt; h.spin = (h.spin || 0) + dt * 31; h.white = max(0, (h.white || 0) - dt);
    if (h.down) {
        h.down += dt; h.yaw += dt * 4; h.y -= dt * (2 + h.down * 3); if (random() < 0.6) smoke([h.x, h.y, h.z], 1, 0.7, [0.3, 0.28, 0.28]);
        if (h.y < 1) { const p = [h.x, 1, h.z], [r, f] = back(h.x, h.z); S.heli = null; blast(p, 5, 9); S.wreck = p; const m = add('general', clamp(r, -6, 6), clamp(f, 16, 26)); m.state = 'hide'; m.rest = 1.2; S.boss = m; tell(KIND.general.name, 2400); } return;
    }
    const [tx, tz] = out(sin(h.t * 0.45) * 11, 23 + sin(h.t * 0.31) * 5), ty = 5.6 + sin(h.t * 0.8) * 1.1, e = ease(1.4, dt), dx = clamp((tx - h.x) * e, -34 * dt, 34 * dt); h.x += dx; h.z += (tz - h.z) * e; h.y += (ty - h.y) * e; h.turn += (clamp(dx / dt * 0.05, -0.3, 0.3) - h.turn) * ease(3, dt);
    const to = atan2(me.x - h.x, me.z - h.z) + (h.act === 'rocket' ? 0 : PI / 2 - 0.25); h.yaw += wrap(to - h.yaw) * ease(2.2, dt); h.next -= dt; if (S.mode !== 'fight' || h.next > 0) return;
    if (!h.act) { h.act = random() < 0.6 ? 'sweep' : 'rocket'; h.left = h.act === 'sweep' ? 26 : 3; h.next = h.act === 'sweep' ? 0.9 : 1.1; h.side = random() < 0.5 ? 1 : -1; if (h.act === 'sweep') sound('spin', [h.x, h.y, h.z], 1.5); return; }
    const gun = h.act === 'sweep', o = gun ? heliAt(-1.3, -0.3, 0.2) : heliAt(h.left % 2 ? 1.3 : -1.3, -0.6, 1.5), c = chest(), l = hypot(c[0] - o[0], c[1] - o[1], c[2] - o[2]), a = atan2(c[0] - o[0], c[2] - o[2]) + (gun ? (h.left / 13 - 1) * h.side * 0.2 : any(-0.02, 0.02)), b = Math.asin((c[1] - o[1]) / l), d = [sin(a) * cos(b), sin(b), cos(a) * cos(b)];
    if (gun) { S.bullets.push({ x: o[0], y: o[1], z: o[2], a: d[0], b: d[1], c: d[2], v: 30, life: 3, size: 1.2 }); glare(o, 0.6); sound('theirs', o); h.next = 0.07; }
    else { S.bombs.push({ x: o[0], y: o[1], z: o[2], a: d[0] * 13, b: d[1] * 13, c: d[2] * 13, rocket: true, fuse: 5, fall: 0, radius: 2.8, big: 0.3 }); sound('launcher', o, 1.5); h.next = 0.55; }
    if (--h.left <= 0) { h.act = ''; h.next = any(1.4, 2.4); }
}

// ---- one moment of everything that flies
function flights(dt) {
    for (const b of S.bullets) {
        b.life -= dt; const step = b.v * dt, w = cast(S.solid, [b.x, b.y, b.z], [b.a, b.b, b.c], step), go = w ? w.t : step;
        const [q, t] = near([b.x, b.y, b.z], [b.a, b.b, b.c], [me.x, 0.2, me.z], [me.x, me.eye + 0.06, me.z]);
        if (q < 0.27 && t >= -0.1 && t <= go) { ouch([b.x - b.a * 5, 0, b.z - b.c * 5]); b.life = 0; continue; }
        if (!b.near && q < 1.1 && t >= 0 && t <= go) { b.near = true; sound('whiz', [b.x + b.a * t, b.y, b.z + b.c * t]); }
        b.x += b.a * go; b.y += b.b * go; b.z += b.c * go; if (w || b.y < 0) { const p = [b.x, max(0.02, b.y), b.z]; spark(p, 3, [1, 0.9, 0.7], 2.2, 0.04, 0.3); if (random() < 0.3) sound('ricochet', p); b.life = 0; }
    }
    S.bullets = S.bullets.filter(b => b.life > 0);
    for (const b of S.bombs) {
        b.fuse -= dt; b.b -= b.fall * dt; const v = hypot(b.a, b.b, b.c), step = v * dt; let end = b.fuse <= 0 || b.shot;
        if (step > 1e-4) {
            const d = [b.a / v, b.b / v, b.c / v], w = cast(S.solid, [b.x, b.y, b.z], d, step), go = w ? max(0, w.t - 0.03) : step; b.x += d[0] * go; b.y += d[1] * go; b.z += d[2] * go;
            if (w) { if (b.mine || b.rocket) end = true; else { const n = w.n, k = b.a * n[0] + b.b * n[1] + b.c * n[2]; b.a = (b.a - 2 * k * n[0]) * 0.4; b.b = (b.b - 2 * k * n[1]) * 0.4; b.c = (b.c - 2 * k * n[2]) * 0.4; } }
            if (b.y < 0.12) { b.y = 0.12; if (b.mine || b.rocket) end = true; else { b.b = abs(b.b) * 0.3; b.a *= 0.45; b.c *= 0.45; } }
            if (b.mine) { const p = [b.x, b.y, b.z]; if (S.foes.some(m => !m.dead && abs(touched(m, p, d, 1.5)?.t ?? 9) < step + 0.4) || S.barrels.some(c => hypot(c.x - b.x, c.z - b.z) < 0.5 && b.y < 1.2) || S.heli && hypot(S.heli.x - b.x, S.heli.y - b.y, S.heli.z - b.z) < 2) end = true; }
            else if (b.rocket && hypot(me.x - b.x, me.eye - 0.4 - b.y, me.z - b.z) < 0.9) end = true;
        }
        if (b.rocket && random() < 0.7) smoke([b.x, b.y, b.z], 1, 0.14);
        if (end) { b.over = true; if (b.shot) G.add(150); blast([b.x, b.y, b.z], b.mine ? GUNS.launcher.blast : b.radius, b.mine ? GUNS.launcher.hurt : b.shot ? 4 : 0, b.mine || b.shot && hypot(b.x - me.x, b.z - me.z) > 3); }
    }
    S.bombs = S.bombs.filter(b => !b.over);
    for (const b of [...S.barrels]) if (b.fuse !== undefined && (b.fuse -= dt) <= 0) pop(b);
    for (const p of S.sparks) { p.life -= dt; if (!p.puff) p.b -= 9 * dt; p.x += p.a * dt; p.y = max(0.02, p.y + p.b * dt); p.z += p.c * dt; } S.sparks = S.sparks.filter(p => p.life > 0);
    for (const q of S.loose) { q.life -= dt; if (q.y > 0.05) { q.b -= 9.8 * dt; q.x += q.a * dt; q.y = max(0.05, q.y + q.b * dt); q.z += q.c * dt; q.turn += q.spin * dt; } } S.loose = S.loose.filter(q => q.life > 0);      // guns let go of
    for (const q of S.gifts) {                            // what the orange ones drop comes to you
        q.t += dt; if (q.t < 0.7) continue; const e = ease(1.5 + q.t * 3, dt); q.x += (me.x - q.x) * e; q.y += (me.eye - 0.3 - q.y) * e; q.z += (me.z - q.z) * e; if (hypot(q.x - me.x, q.z - me.z) > 0.7) continue;
        q.got = true; sound('item'); if (q.what === 'life') { S.lives = min(LIVES, S.lives + 1); note('Health'); } else { const g = GUNS[q.what]; S.ammo[q.what] = min(g.most, S.ammo[q.what] + g.size); note(g.name); if (S.gun === 'pistol') swap(q.what); }
    }
    S.gifts = S.gifts.filter(q => !q.got); for (const w of S.words) w.life -= dt; S.words = S.words.filter(w => w.life > 0);
}

// ---- you
const held = role => { for (const f of fingers.values()) if (f.role === role) return f; return null; };
function walk(dt) {
    const a = G.axis(), stick = held('stick'); let x = stick ? stick.dx : a.x, z = stick ? stick.dz : -a.z; const l = hypot(x, z); if (l > 1) { x /= l; z /= l; }
    const low = keys.has('duck'); me.eye += ((low ? LOW : EYE) - me.eye) * ease(14, dt);
    const speed = (low ? 2.1 : aiming ? 2.8 : 4.6) * dt, s = sin(me.yaw), c = cos(me.yaw); S.vx = mix(S.vx || 0, x, ease(12, dt)); S.vz = mix(S.vz || 0, z, ease(12, dt)); const p = { x: me.x + (S.vx * c - S.vz * s) * speed, z: me.z + (-S.vx * s - S.vz * c) * speed };
    const [r, f] = back(p.x, p.z), [zr, zf] = S.sec.zone; [p.x, p.z] = out(clamp(r, -zr, zr), clamp(f, 0.8, zf)); push(S.solid, p, 0.34); push(S.solid, p, 0.34); me.x = p.x; me.z = p.z; if (l > 0.1) S.bob += dt * (low ? 5 : 9) * min(1, l);
}
function ride(dt) {                                       // the rail
    me.eye += (EYE - me.eye) * ease(8, dt); let left = 6.4 * dt * min(1, 0.25 + S.t - S.rode); const way = S.path; S.bob += dt * 11;
    while (way.length && left > 0) { const [x, z] = way[0], dx = x - me.x, dz = z - me.z, l = hypot(dx, dz); if (l <= left) { me.x = x; me.z = z; left -= l; way.shift(); } else { me.x += dx / l * left; me.z += dz / l * left; left = 0; } }
    push(S.solid, me, 0.36, 0.3, 1.9);                    // never through a corner
    if (S.t - (S.turned || 0) > 0.5) { let to = S.here.yaw; for (const [x, z] of way) if (hypot(x - me.x, z - me.z) > 1.5) { to = atan2(me.x - x, me.z - z); break; } me.yaw += wrap(to - me.yaw) * ease(3, dt); me.pitch -= me.pitch * ease(3, dt); }
    if (!way.length) { if (S.off) { S.off = false; enter(S.n + 1); S.path = route(back(me.x, me.z), [0, 2.4]) || [out(0, 2.4)]; } else fight(); }
}
function fight() { S.mode = 'fight'; S.clock = min(S.clock, 20) + S.sec.time; tell('Action', 1300); chime(G.audio, 'start'); next(); }
function next() { S.wave++; const w = S.sec.waves[S.wave]; if (!w) return false; S.queue = w.map(e => [...e]); S.since = 0; return true; }
function leave() { S.mode = 'rail'; S.rode = S.t; aiming = false; const [r, f] = S.sec.exit; S.off = true; S.foes = S.foes.filter(m => m.dead); waiting(S.n + 1); S.bullets = []; S.grid = null; S.path = route(back(me.x, me.z), [r, f]) || [out(r, f)]; }
function clear() {
    const spare = round(S.clock); G.add(spare * 20); S.lives = min(LIVES, S.lives + 1); S.ammo.pistol = GUNS.pistol.size; S.load = 0; chime(G.audio, 'level'); S.mode = 'clear'; S.at = S.t;
    if (S.sec.boss) { S.mode = 'tally'; S.tally = { spare, rate: round(S.hits / max(1, S.shots) * 100) }; G.add(S.tally.rate * 50); saved = S.stage + 1 < STAGES.length ? [S.stage + 1, 0] : null; } else { saved = [S.stage, S.n + 1]; tell('Clear', 1300, `Time left ${spare}`); }
}
function look(dx, dy) { const s = world.zoom || 1; me.yaw -= dx * s; me.pitch = clamp(me.pitch - dy * s, -1.3, 1.3); if (dy > 0) S.rise = 0; if (dx || dy) S.turned = S.t; }
const score = () => Number((document.getElementById('g-score').textContent || '0').replace(/\D/g, ''));

function step(g, dt) {
    if (!S || !world.ready) return; if (shown !== S) build();
    const h = S.heli, at = h && [h.x, h.y, h.z]; if (h && g.running && !h.down) hover(g.audio, side(at), off(at)); else hover();
    music(g.audio, g.running && !['tally', 'lost'].includes(S.mode) && { fight: S.mode === 'fight', left: S.clock, whole: S.sec.time, boss: !!S.sec.boss });
    if (!g.running) { S.idle = (S.idle || 0) + dt; return; }
    dt = min(dt, 0.05); S.t += dt; if (S.mode !== 'tally') S.fade = max(0, S.fade - dt * 2);
    if (S.mode === 'intro') { S.mode = 'arrive'; S.at = S.t; tell(`Stage ${S.stage + 1}`, 2200, STAGES[S.stage].name); }
    if (S.mode === 'arrive') { walk(dt); if (S.t - S.at > 2.2) fight(); }
    else if (S.mode === 'fight') {
        walk(dt); S.since += dt; let one = false; S.queue = S.queue.filter(e => { if (one || (e[3] || 0) > S.since) return true; one = true; arrive(e); return false; }); if (S.heli) fly(dt); S.clock -= dt; if (S.clock < 10 && ceil(S.clock) !== ceil(S.clock + dt)) chime(G.audio, 'click');
        if (!S.queue.length && !S.heli && S.mode === 'fight') { const n = COUNT(), more = S.wave + 1 < S.sec.waves.length; if (more ? n <= 1 && S.since > 3 : n === 0 && !S.bombs.some(b => !b.mine)) if (!next()) clear(); }
        if (S.clock <= 0 && S.mode === 'fight') lose('Out of time');
    } else if (S.mode === 'clear') { walk(dt); if (S.t - S.at > 1.5) leave(); }
    else if (S.mode === 'rail') ride(dt);
    else if (S.mode === 'tally') {
        walk(dt); const t = S.t - S.at; S.fade = clamp((t - 5) * 2, 0, 1);
        if (t > 5.6) { if (saved) { const { ammo, gun } = S; fresh(...saved); S.ammo = ammo; S.gun = gun; } else { S.mode = 'lost'; rest(); g.end('The General is down', `All three stages, start to finish. You scored ${score().toLocaleString('en-US')}.`, 'Play again'); document.exitPointerLock?.(); } return; }
    }
    if (S.mode === 'lost') return;
    for (const p of ['wait', 'flash', 'hurt', 'comboT', 'mark', 'draw']) S[p] = max(0, (S[p] || 0) - dt); S.kick *= exp(-dt * 14); S.red *= exp(-dt * 3); S.shake *= exp(-dt * 7); const down = S.rise * ease(8, dt); S.rise -= down; me.pitch -= down;
    if (S.load > 0 && (S.load -= dt) <= 0) { S.load = 0; S.ammo.pistol = GUNS.pistol.size; }
    want -= dt; if ((fire || want > 0 || held('fire')) && S.mode !== 'rail') shoot();
    for (const m of S.foes) think(m, dt); S.foes = S.foes.filter(m => !m.gone && !(m.dead > 4.2));
    for (const m of S.foes) if (!m.dead) for (const key in STAND) m.pose[key] += (m.want[key] - m.pose[key]) * ease(15, dt);
    flights(dt); world.shared.uFlash.value.w *= exp(-dt * 22); world.zoom = mix(world.zoom || 1, aiming ? 0.45 : 1, ease(12, dt));
}

// ---- drawing it
const STEEL = [0.28, 0.29, 0.33], BLACK = [0.13, 0.13, 0.16], WOOD = [0.42, 0.26, 0.15], SKIN = [0.80, 0.56, 0.42], CLOTH = [0.16, 0.24, 0.34];
const star = (B, x, y, z, r, yaw) => { const a = random() * 3; for (let i = 0; i < 3; i++) B.box(x, y, z, r, r * 0.22, 0.004, [2.4, 1.5, 0.5], yaw, 0, a + i * PI / 3); B.flat(x + sin(yaw) * 0.01, y, z + cos(yaw) * 0.01, r * 0.34, [2.6, 2.4, 1.8], yaw, a); };       // a muzzle flash
function armed(B, m) {                                    // what somebody holds
    const [x, y, z] = hand(m), t = m.yaw + m.pose.twist * 0.6, sx = sin(t), cz = cos(t), p = -m.pose.lean * 0.6 + clamp((m.pose.aR - 1) * 1.2, -0.7, 0), q = cos(p), w = sin(p), box = (d, u, a, b, l, c) => B.box(x + sx * d * q, y + u + w * d, z + cz * d * q, a, b, l, c, t, p), tip = d => [x + sx * d * q, y + 0.04 + w * d, z + cz * d * q];
    if (m.kind === 'crate') B.box(...spot(m, 0, 0.66, -0.16), 0.5, 0.5, 0.3, [1, 1, 1], m.yaw, 0, 0, 3);
    else if (m.kind === 'claw') for (const s of [-0.04, 0.04]) B.box(x + sx * 0.2 + cz * s, y, z + cz * 0.2 - sx * s, 0.015, 0.05, 0.42, [1.2, 1.2, 1.3], t, p);
    else if (m.kind === 'silver') box(0.4, 0, 0.03, 0.04, 0.85, [1.2, 1.2, 1.35]);
    else if (m.kind === 'bomber') { if (m.state !== 'fire') B.box(x, y + 0.06, z, 0.14, 0.14, 0.14, m.state === 'aim' && m.t * 10 % 2 > 1 ? [2, 0.6, 0.3] : [0.25, 0.4, 0.2]); }
    else if (m.kind === 'heavy') { box(0.25, 0.02, 0.24, 0.24, 0.6, STEEL); for (let i = 0; i < 3; i++) { const a = i * 2.1 + (m.state === 'fire' || m.state === 'aim' ? m.t * 30 : 0); B.box(x + sx * 0.8 + cz * cos(a) * 0.06, y + 0.02 + sin(a) * 0.06 + w * 0.8, z + cz * 0.8 - sx * cos(a) * 0.06, 0.05, 0.05, 0.7, BLACK, t, p); } }
    else if (m.kind === 'docker') { box(0.3, 0.03, 0.06, 0.08, 0.95, BLACK); box(0.02, 0, 0.07, 0.12, 0.4, WOOD); }
    else { box(0.18, 0.04, 0.06, 0.12, 0.62, BLACK); box(0.16, -0.08, 0.05, 0.18, 0.08, STEEL); if (m.kind === 'elite' || m.kind === 'general') box(0.5, 0.05, 0.04, 0.04, 0.4, STEEL); }
    if (m.kind === 'riot') { const up = m.shield, s = spot(m, up ? 0 : -0.32, up ? 0.42 : 0.36, up ? 0.3 : 0.1), a = m.yaw - (up ? 0 : 0.9), plate = (u, b, h, c) => B.box(s[0] + sin(a) * 0.03, s[1] + u, s[2] + cos(a) * 0.03, b, h, 0.05, c, a); B.box(...s, 0.86, 1.35, 0.05, [0.22, 0.30, 0.24], a); plate(0.4, 0.6, 0.2, [0.5, 0.8, 0.9]); plate(-0.1, 0.7, 0.14, [1.1, 1.1, 1.1]); }
    if (m.state === 'aim' && m.kind !== 'bomber') B.flat(...tip(0.7), 0.17 + 0.12 * sin(m.t * 26), [2, 0.25, 0.2], me.yaw, PI / 4);       // a glint before they fire
    if (m.flash > 0) { const q = tip(m.kind === 'heavy' ? 1.25 : 0.75); star(B, ...q, 0.75, me.yaw); }
}
function props() {
    const { bits: B } = world, yaw = me.yaw, drum = (x, y, z, w, h, c, t = 0, p = 0) => { for (const a of [0, PI / 4]) B.box(x, y, z, w, h, w, c, a + t, p); };
    for (const b of S.barrels) { const lit = b.fuse !== undefined ? 2 : 1; drum(b.x, 0.5, b.z, 0.62, 1, [0.72 * lit, 0.14, 0.1]); drum(b.x, 0.72, b.z, 0.64, 0.08, [0.9, 0.75, 0.2]); }
    for (const m of S.foes) { if (m.dead > 3.4 && m.dead * 12 % 2 > 1) continue; world.man(m, m.white > 0 ? 0.75 : 0); if (!m.dead) armed(B, m); }
    for (const b of S.bullets) { const y = atan2(b.a, b.c), p = Math.asin(clamp(b.b, -1, 1)); if (b.knife) B.box(b.x, b.y, b.z, 0.05, 0.1, 0.5, [1.6, 1.6, 1.9], y, p, S.t * 20); else { B.box(b.x, b.y, b.z, 0.1 * b.size, 0.1 * b.size, 0.9, [2.2, 0.7, 0.25], y, p); B.box(b.x + b.a * 0.3, b.y + b.b * 0.3, b.z + b.c * 0.3, 0.13 * b.size, 0.13 * b.size, 0.3, [2.6, 2.2, 1.4], y, p); } }
    for (const b of S.bombs) {
        const blink = b.fuse * 8 % 2 > 1;
        if (b.rocket) { const y = atan2(b.a, b.c), p = Math.asin(clamp(b.b / 13, -1, 1)); B.box(b.x, b.y, b.z, 0.16, 0.16, 0.7, [0.9, 0.9, 0.95], y, p); B.box(b.x + b.a * 0.028, b.y + b.b * 0.028, b.z + b.c * 0.028, 0.18, 0.18, 0.16, [1.6, 0.3, 0.2], y, p); B.flat(b.x - b.a * 0.04, b.y - b.b * 0.04, b.z - b.c * 0.04, 0.36, [2.4, 1.5, 0.5], yaw, random() * 3); }
        else if (b.barrel) drum(b.x, b.y + 0.2, b.z, 0.55, 0.9, blink ? [1.9, 0.7, 0.4] : [0.72, 0.14, 0.1], 0, S.t * 7);
        else B.box(b.x, b.y, b.z, 0.2, 0.2, 0.2, b.mine ? [0.3, 0.32, 0.28] : blink ? [2.4, 0.5, 0.3] : [0.2, 0.34, 0.16], S.t * 9, S.t * 7);
    }
    for (const p of S.sparks) B.flat(p.x, p.y, p.z, p.s * (p.puff ? min(1, p.life * 2) * 2.2 : 1.6), p.c0, yaw, p.puff ? p.x * 9 : PI / 4);
    for (const q of S.loose) if (q.life > 0.8 || q.life * 12 % 2 > 1) { B.box(q.x, q.y, q.z, 0.06, 0.12, 0.62, BLACK, q.turn, q.y > 0.06 ? q.turn : 0, q.y > 0.06 ? 0 : PI / 2); }
    for (const p of S.marks) B.box(...p, 0.035, 0.035, 0.035, [0.06, 0.06, 0.07]);
    for (const q of S.gifts) { B.box(q.x, q.y, q.z, 0.34, 0.22, 0.34, { life: [1.7, 0.3, 0.3], rifle: [1.5, 1.2, 0.3], shotgun: [1.6, 0.6, 0.2], launcher: [0.4, 1.4, 0.5] }[q.what], S.t * 4); B.box(q.x, q.y, q.z, 0.36, 0.06, 0.36, BLACK, S.t * 4); }
    if (S.wreck) { const [x, , z] = S.wreck; B.box(x, 0.6, z, 2, 1.3, 3.6, [0.16, 0.15, 0.16], 0.6, 0.12); B.box(x + 2, 0.5, z - 2, 0.4, 0.4, 4, [0.14, 0.14, 0.15], 2.2, 0.1); if (random() < 0.25) smoke([x, 1.4, z], 1, 0.5, [0.3, 0.28, 0.28]); }
    if (S.heli) heliDraw(B);
    if (S.mode === 'fight') {                             // the edge of where you may walk, shown when you are near it
        const [r, f] = back(me.x, me.z), [zr, zf] = S.sec.zone, tick = (a, b, along) => { const [x, z] = out(a, b); B.box(x, 0.03, z, along ? 0.5 : 0.09, 0.03, along ? 0.09 : 0.5, [1.9, 1.3, 0.3], S.here.yaw); };
        if (f > zf - 2.2) for (let a = -zr + 0.5; a <= zr; a++) if (abs(a - r) < 4) tick(a, zf + 0.4, true); for (const s of [-1, 1]) if (r * s > zr - 1.6) for (let b = 0.5; b <= zf; b++) if (abs(b - f) < 4) tick(s * (zr + 0.4), b, false);
    }
}
function heliDraw(B) {
    const h = S.heli, w = h.white > 0 ? 2.2 : 1, G1 = [0.30 * w, 0.36 * w, 0.28 * w], box = (r, u, f, a, b, c, col) => B.box(...heliAt(r, u, f), a, b, c, col, h.yaw, 0, -h.turn * 0.4);
    box(0, 0, 0, 1.9, 1.7, 3.4, G1); box(0, -0.15, 2.1, 1.6, 1.2, 1, G1); box(0, 0.35, 2, 1.5, 0.7, 1, [0.12, 0.2, 0.3]); box(-0.96, 0.1, -0.1, 0.08, 1.2, 1.3, BLACK); box(0, 0.45, -3.8, 0.5, 0.5, 4.6, G1); box(0, 1.1, -6, 0.14, 1.5, 0.8, [0.7, 0.2, 0.16]); box(0, 1.1, -0.2, 0.9, 0.5, 1.5, G1); box(0, 1.5, -0.2, 0.16, 0.5, 0.16, STEEL);
    for (const s of [-1, 1]) { box(s * 1.3, -0.45, 0.6, 0.35, 0.35, 1.5, [0.2, 0.22, 0.2]); box(s * 0.8, -1.15, 0, 0.1, 0.1, 3.2, STEEL); box(s * 0.8, -0.9, 0.8, 0.08, 0.5, 0.08, STEEL); box(s * 0.8, -0.9, -0.8, 0.08, 0.5, 0.08, STEEL); }
    const [x, y, z] = heliAt(0, 1.75, -0.2), t = heliAt(0.2, 1.4, -6), p = heliAt(-0.75, -0.75, -0.1); for (const a of [0, PI / 2]) B.box(x, y, z, 0.24, 0.05, 9, [0.16, 0.16, 0.18], h.spin + a); B.box(...t, 0.05, 1.6, 0.14, [0.2, 0.2, 0.22], h.yaw, 0, h.spin * 1.4);
    if (!h.down) world.man({ id: 'general', size: 1.6, x: p[0], y: p[1], z: p[2], yaw: h.yaw - PI / 2, pose: { ...AIM, lL: 0, lR: 0, kL: 0, kR: 0 } });
}
function gun() {                                          // in your hands, drawn over everything
    const B = world.gun, id = S.gun, moving = S.mode === 'rail' || hypot(S.vx || 0, S.vz || 0) > 0.2, bob = calm ? 0 : sin(S.bob) * 0.006 * (moving ? 1 : 0), dip = calm || !moving ? 0 : abs(cos(S.bob)) * 0.006, drop = S.load > 0 ? sin(min(1, S.load / GUNS.pistol.reload) * PI) * 0.09 : (S.draw || 0) * 0.5, K = S.kick;
    S.gx = mix(S.gx ?? 0.13, aiming ? 0 : world.cam.aspect > 1 ? 0.13 : 0.08, 0.2); const x = S.gx + bob, y = (aiming ? -0.105 : -0.145) - drop + dip, z = -0.36 + K * 0.05, p = K * 0.16 - drop * 3;
    const box = (a, b, c, w, h, l, col) => B.box(x + a, y + b * cos(p) - c * sin(p), z + c * cos(p) + b * sin(p), w, h, l, col, 0, -p), hands = c => { box(0, -0.05, c, 0.052, 0.075, 0.07, SKIN); box(0.02, -0.09, c + 0.13, 0.065, 0.07, 0.2, CLOTH); };
    if (id === 'pistol') { box(0, 0.012, -0.07, 0.028, 0.034, 0.19, STEEL); box(0, -0.012, -0.06, 0.026, 0.02, 0.16, BLACK); box(0, 0.034, -0.155, 0.006, 0.01, 0.008, [1.6, 0.5, 0.2]); box(0, -0.05, 0.005, 0.026, 0.08, 0.04, BLACK); hands(0.015); }
    else if (id === 'rifle') { box(0, 0, -0.08, 0.04, 0.06, 0.34, BLACK); box(0, 0.005, -0.3, 0.018, 0.018, 0.16, STEEL); box(0, -0.075, -0.1, 0.028, 0.1, 0.045, STEEL); box(0, 0.042, -0.1, 0.012, 0.02, 0.1, STEEL); hands(0.02); box(-0.01, -0.045, -0.2, 0.06, 0.05, 0.07, SKIN); }
    else if (id === 'shotgun') { box(0, 0.012, -0.2, 0.03, 0.03, 0.5, STEEL); box(0, -0.018, -0.22, 0.034, 0.03, 0.16, WOOD); box(0, -0.012, 0.02, 0.034, 0.05, 0.14, WOOD); hands(0.03); box(-0.01, -0.045, -0.22, 0.06, 0.045, 0.08, SKIN); }
    else { for (const a of [0, PI / 4]) B.box(x, y + 0.01, z - 0.14, 0.07, 0.07, 0.3, [0.22, 0.3, 0.2], 0, -p, a); box(0, 0.01, -0.3, 0.045, 0.045, 0.01, [0.02, 0.02, 0.02]); hands(0.02); box(-0.01, -0.06, -0.16, 0.06, 0.05, 0.07, SKIN); }
    if (S.flash > 0) { const big = world.cam.aspect > 1 ? 1.5 : 0.9, l = { pistol: -0.2, rifle: -0.42, shotgun: -0.5, launcher: -0.36 }[id], s = calm ? 0.07 : 0.12; star(B, x, y + 0.012 - l * sin(p), z + l, s * big, 0); }
}
// what is written over the picture, in the same big dots
const pads = () => { const [w, h] = size(), u = 1 / k, wide = w > h; return { fire: [w - 62 * u, h - (wide ? 70 : 104) * u, 40 * u], duck: [w - 152 * u, h - (wide ? 44 : 60) * u, 31 * u], reload: [w - 56 * u, h - (wide ? 160 : 198) * u, 23 * u], swap: [w - 118 * u, h - (wide ? 124 : 150) * u, 23 * u] }; };
const ring = (x, y, r, c, on) => { ink.fillStyle = on ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.25)'; ink.beginPath(); ink.arc(x, y, r, 0, 7); ink.fill(); ink.strokeStyle = c; ink.lineWidth = 1; ink.stroke(); };
function panel(g) {
    const [W, H] = size(), mid = W / 2, wide = W > H, b = wide ? 2 : 1, GOLD = '#f4b942', RED = '#ff5040'; if (hud.width !== world.w || hud.height !== world.h) { hud.width = world.w; hud.height = world.h; } ink.setTransform(fine, 0, 0, fine, 0, 0); ink.clearRect(0, 0, W, H); ink.imageSmoothingEnabled = false; if (!g.running) return;
    const top = 8 + (wide ? 0 : ceil(46 / k)), low = top + 10 + b * 8;
    if (S.red > 0.05) { ink.fillStyle = `rgba(200,20,20,${(calm ? 0.12 : 0.3) * S.red})`; ink.fillRect(0, 0, W, H); const a = wrap(S.from - me.yaw - PI), r = min(W, H) * 0.22; ink.fillStyle = RED; for (let i = -3; i <= 3; i++) ink.fillRect(round(mid - sin(a + i * 0.07) * r) - 2, round(H / 2 - cos(a + i * 0.07) * r) - 2, 4, 4); }      // where it came from
    write('Score', 8, top, GOLD); write(score(), 8, top + 10, '#fff', b);
    for (let i = 0; i < LIVES; i++) { ink.fillStyle = '#000'; ink.fillRect(8 + i * 9, low + 3, 8, 6); ink.fillStyle = i < S.lives ? S.hurt > 0 && S.t * 12 % 2 > 1 ? '#fff' : '#4be08a' : '#333a46'; ink.fillRect(9 + i * 9, low + 4, 6, 4); }
    if (S.mode === 'fight' || S.mode === 'clear') { const s = max(0, S.clock); write('Time', mid, top, GOLD, 1, 0.5); write(`${String(s | 0).padStart(2, '0')}.${s * 10 % 10 | 0}`, mid, top + 10, s < 10 && S.t * 4 % 2 > 1 ? RED : '#fff', wide ? 3 : 2, 0.5); }
    const n = S.ammo[S.gun], bx = !touch ? W - 8 : wide ? mid : 8, al = !touch ? 1 : wide ? 0.5 : 0, by = H - (touch && !wide ? 18 : 30); write(S.load > 0 ? 'Reloading' : GUNS[S.gun].name, bx, by - 10, GOLD, 1, al); write(S.load > 0 ? '--' : n, bx, by, n <= 3 ? RED : '#fff', touch && !wide ? 1 : 3, al);
    if (!touch) ORDER.forEach((id, i) => { if (id === 'pistol' || S.ammo[id]) write(`${i + 1} ${GUNS[id].name}`, 8, H - 14 - (ORDER.length - 1 - i) * 10, id === S.gun ? '#fff' : '#8b93a6'); });
    if (S.combo > 1 && S.comboT > 0) write(`${S.combo} in a row`, 8, low + 16, GOLD);
    const who = S.heli || S.boss; if (who && !who.dead) { const w = min(160, W * 0.5), y = top + (wide ? 38 : 32); write(S.heli ? 'Gunship' : KIND[who.kind].name, mid, y, '#fff', 1, 0.5); bar(mid - w / 2, y + 10, w, 4, who.hp / who.full, '#e0483a'); }
    for (const w of S.words) { const [x, y, ok] = world.seen([w.p[0], w.p[1] + (0.9 - w.life) * 0.6, w.p[2]]); if (ok) write(w.text, x / fine, y / fine, '#ffe08a', 1, 0.5); }
    for (const m of S.foes) if (!m.dead && (m.kind === 'claw' || m.state === 'lunge')) { const a = wrap(atan2(me.x - m.x, me.z - m.z) - me.yaw); if (abs(a) > world.fov * 0.009 * world.cam.aspect && hypot(m.x - me.x, m.z - me.z) < 9) write('!', a > 0 ? 10 : W - 16, H / 2, RED, 2); }      // someone beside you
    if (S.mode !== 'rail' && S.mode !== 'tally') {
        const c = S.mark > 0 ? '#ff6a50' : '#fff', x = round(world.w / 2), y = round(world.h / 2), o = 4 + round(S.kick * 6) + (S.gun === 'shotgun' ? 8 : 0); ink.setTransform(1, 0, 0, 1, 0, 0);               // finer than the rest, to see past
        for (const [col, q] of [['#000', 1], [c, 0]]) { ink.fillStyle = col; for (const [a, d, w, h] of [[-o - 5, 0, 5, 1], [o + 1, 0, 5, 1], [0, -o - 5, 1, 5], [0, o + 1, 1, 5]]) ink.fillRect(x + a + q, y + d + q, w, h); } ink.fillRect(x, y, 1, 1); ink.setTransform(fine, 0, 0, fine, 0, 0);
        if (S.gun === 'pistol' && !S.load && n <= 3) write('Reload', mid, H / 2 + 16, RED, 1, 0.5);
    }
    if (S.big && S.t < S.big.until) { const y = H * (wide ? 0.3 : 0.28), l = S.big.text.length * 6, size = [wide ? 4 : 3, 2, 1].find(s => l * s < W - 10) || 1; write(S.big.text, mid, y, '#fff', size, 0.5); if (S.big.small) write(S.big.small, mid, y + size * 8 + 6, GOLD, 1, 0.5); }
    if (S.note && S.t < S.note.until) write(S.note.text, mid, H * 0.64, GOLD, b, 0.5);
    if (S.mode === 'rail' && S.t - S.rode > 0.4 && S.t * 2 % 2 < 1.4) write('Move out', mid, H * 0.3, GOLD, b, 0.5);
    if (S.mode === 'tally') { const t = S.t - S.at, y = H * 0.42; if (t > 1.2) write(`Stage ${S.stage + 1} clear`, mid, y, '#fff', wide ? 3 : 2, 0.5); if (t > 2) write(`Time left   ${S.tally.spare}`, mid, y + 34, GOLD, 1, 0.5); if (t > 2.6) write(`Accuracy   ${S.tally.rate}%`, mid, y + 46, GOLD, 1, 0.5); }
    if (touch && S.mode !== 'tally') {
        const p = pads(), stick = held('stick'); for (const [id, text] of [['fire', 'Fire'], ['duck', 'Duck'], ['reload', 'Load'], ['swap', 'Gun']]) { if (id === 'swap' && !ORDER.some(i => i !== 'pistol' && S.ammo[i] > 0)) continue; ring(...p[id], id === 'fire' ? '#ff7a5a' : '#cfd6e6', id === 'duck' ? keys.has(id) : !!held(id)); write(text, p[id][0] + 0.5, p[id][1] - 3, '#fff', 1, 0.5); }
        if (stick) { ring(stick.x0 / k, stick.y0 / k, 40 / k, '#cfd6e6'); ring(stick.x0 / k + stick.dx * 30 / k, stick.y0 / k - stick.dz * 30 / k, 17 / k, '#fff', true); }
    }
    if (S.fade > 0) { ink.fillStyle = `rgba(0,0,0,${S.fade})`; ink.fillRect(0, 0, W, H); }
}
function render(g, renderer, W, H) {
    if (!world.ready || !S?.here) { renderer.setRenderTarget(null); renderer.clear(); return; }
    const dot = world.size(W, H); fine = max(1, round(max(2, round(min(W, H) / 250)) / dot)); k = dot * fine; const c = world.cam, sway = !g.running && !calm && S.mode === 'intro' ? sin((S.idle || 0) * 0.35) * 0.22 : 0, q = S.shake * 0.05, bob = calm ? 0 : abs(sin(S.bob)) * (S.mode === 'rail' ? 0.05 : 0.025);
    c.position.set(me.x, me.eye + bob, me.z); c.rotation.set(me.pitch + any(-q, q), me.yaw + sway + any(-q, q), S.mode === 'rail' && !calm ? sin(S.bob) * 0.006 : 0); c.updateMatrixWorld(); props(); if (g.running && S.mode !== 'lost') gun(); world.draw(renderer, [0, 0, 0, g.running ? S.fade : 0]); panel(g);
}

// ---- mouse and keys, or fingers
function input(g, kind, e) {
    if (e.pointerType === 'mouse') { if (kind === 'down' && g.running && !document.pointerLockElement) lock(); if (kind === 'move' && g.running) look(e.movementX * 0.0021, e.movementY * 0.0021); const left = g.running && !!(e.buttons & 1); if (left && !fire) press(); fire = left; aiming = g.running && !!(e.buttons & 2); return; }
    const id = e.pointerId, x = e.clientX, y = e.clientY;
    if (kind === 'down') { if (!g.running) return; const p = pads(); let role = x < innerWidth * 0.42 ? 'stick' : 'look'; for (const n in p) if (hypot(x / k - p[n][0], y / k - p[n][1]) < p[n][2] + 12 / k) role = n; if (role === 'fire') press(); if (role === 'reload') reload(); if (role === 'swap') cycle(1); if (role === 'duck' && !keys.delete('duck')) keys.add('duck'); fingers.set(id, { role, x0: x, y0: y, x, y, dx: 0, dz: 0 }); }
    else if (kind === 'move') { const f = fingers.get(id); if (!f) return; if (f.role === 'stick') { f.dx = clamp((x - f.x0) / 40, -1, 1); f.dz = clamp((f.y0 - y) / 40, -1, 1); } else if (g.running) look((x - f.x) * 0.0062, (y - f.y) * 0.0052); f.x = x; f.y = y; }
    else fingers.delete(id);
}
const cycle = d => { const own = ORDER.filter(id => id === 'pistol' || S.ammo[id] > 0); swap(own[(own.indexOf(S.gun) + d + own.length) % own.length]); };
const lock = () => { if (!touch) try { document.getElementById('c').requestPointerLock()?.catch?.(() => { /* looks with the bare mouse instead */ }); } catch { /* same */ } };
const rest = () => { keys.clear(); fingers.clear(); fire = aiming = false; want = 0; };
const halt = () => { if (G?.running) { rest(); G.pause('Paused', 'The clock has stopped.', 'Resume'); document.exitPointerLock?.(); } };
const unlocked = () => { if (!document.pointerLockElement) halt(); }, hidden = () => { if (document.hidden) halt(); }, wheel = e => { if (G?.running) cycle(e.deltaY > 0 ? 1 : -1); }, menu = e => e.preventDefault();
const listen = on => { if (on === listening) return; listening = on; const f = on ? 'addEventListener' : 'removeEventListener'; document[f]('pointerlockchange', unlocked); document[f]('visibilitychange', hidden); window[f]('blur', halt); window[f]('wheel', wheel); window[f]('contextmenu', menu); };

export const cover = {
    name: 'Duck and Cover', help: { mouse: 'Mouse aims, click shoots, right button looks closer.', touch: 'Left thumb walks, right thumb aims. Duck behind cover, beat the clock.' }, keys: 'WASD walks, hold C or Shift to duck, R reloads, the wheel changes guns. Beat the clock.',
    arena: () => ({ hx: 1, hz: 1, cz: 0 }),
    start(g) { G = g; if (!hud) { hud = document.createElement('canvas'); hud.id = 'd-hud'; hud.setAttribute('aria-hidden', 'true'); ink = hud.getContext('2d'); document.getElementById('game').prepend(hud); } rest(); listen(true); fresh(...(saved || [0, 0])); world.load(); fetchSounds(); compose(); },
    begin: lock, step, render, input,
    key(g, code) { if (code === 'KeyC' || code.startsWith('Shift')) keys.add('duck'); else if (g.running && code === 'KeyR') reload(); else if (g.running && /^Digit[1-4]$/.test(code)) swap(ORDER[code[5] - 1]); },
    keyup(g, code) { if (code === 'KeyC' || code.startsWith('Shift')) keys.delete('duck'); },
    stop() { hover(); music(); rest(); saved = null; listen(false); document.exitPointerLock?.(); hud?.remove(); hud = null; },           // leaving starts it over
};
