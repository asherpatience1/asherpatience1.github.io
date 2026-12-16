import { colossus } from './colossus.js';
import { ink } from './ink.js';

// Time-Killer: Colossus (its own file) and four small games played on the terrain. The ground bends (uBump) and every
// object is a swarm of the page's own particles (uObj). theSite.js draws; this file only plays.
// Positions are x, z on the ground, measured from the middle of the arena.

export const OBJECTS = 48, BUMPS = 64;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.random() * list.length | 0];
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

// an arena of about the same area whatever the shape of the screen
function field(aspect) {
    const ratio = clamp(1.35 / aspect, 0.52, 2.2), hx = Math.sqrt(40 / ratio);
    return { hx, hz: hx * ratio, cz: 0 };
}
const corners = a => [[-a.hx, 0, -a.hz], [a.hx, 0, -a.hz], [-a.hx, 0, a.hz], [a.hx, 0, a.hz]];

const GAMES = {
    colossus,
    // ---------------------------------------------------------------- push lights into a hole
    gravity: {
        name: 'Gravity Well',
        help: { mouse: 'The ground rises under your pointer. Roll the lights into the hole.', touch: 'The ground rises under your finger. Roll the lights into the hole.' },
        keys: 'Arrow keys work too.',
        arena: field, pitch: 1.0, tall: 1.2, points: corners,
        start(g) {
            this.t = 45; this.combo = 0; this.since = 9; this.got = 0;
            this.hill = { x: 0, z: g.arena.hz * 0.6, h: 0 };
            this.well = { x: 0, z: 0, d: 0 };
            this.balls = Array.from({ length: 7 }, () => this.spawn(g));
        },
        spawn(g) {
            const { hx, hz } = g.arena;
            let x, z;
            do { x = rand(-hx, hx) * 0.9; z = rand(-hz, hz) * 0.9; } while (Math.hypot(x - this.well.x, z - this.well.z) < 3);
            return { x, z, vx: rand(-1, 1), vz: rand(-1, 1), s: 0, big: Math.random() < 0.18 };
        },
        step(g, dt) {
            const { hx, hz } = g.arena, { hill, well } = this;
            if (g.running) { this.t -= dt; this.since += dt; }
            const axis = g.axis();
            if (axis.x || axis.z) { hill.x += axis.x * 11 * dt; hill.z += axis.z * 11 * dt; g.useKeys(); }
            else if (g.pointer.on) { const k = ease(16, dt); hill.x += (g.pointer.x - hill.x) * k; hill.z += (g.pointer.z - hill.z) * k; }
            hill.x = clamp(hill.x, -hx, hx); hill.z = clamp(hill.z, -hz, hz);
            hill.h += ((g.pointer.on || g.keyed ? 1.7 : 0) - hill.h) * ease(9, dt);
            well.d += (3.2 - well.d) * ease(4, dt);
            g.bump(0, hill.x, hill.z, hill.h, 1.45);
            g.bump(1, well.x, well.z, -well.d, 1.25);

            this.balls.forEach((b, i) => {
                if (g.running) {
                    const [gx, gz] = g.slope(b.x, b.z), weight = b.big ? 0.65 : 1;
                    b.vx -= gx * 11 * weight * dt; b.vz -= gz * 11 * weight * dt;
                    const drag = Math.exp(-0.75 * dt), v = Math.hypot(b.vx, b.vz), cap = v > 10 ? 10 / v : 1;
                    b.vx *= drag * cap; b.vz *= drag * cap;
                    b.x += b.vx * dt; b.z += b.vz * dt;
                    if (Math.abs(b.x) > hx - 0.3) { b.x = clamp(b.x, 0.3 - hx, hx - 0.3); b.vx *= -0.8; }
                    if (Math.abs(b.z) > hz - 0.3) { b.z = clamp(b.z, 0.3 - hz, hz - 0.3); b.vz *= -0.8; }
                }
                b.s += ((b.big ? 0.66 : 0.44) - b.s) * ease(5, dt);
                if (Math.hypot(b.x - well.x, b.z - well.z) < 0.6) {
                    this.combo = this.since < 2.5 ? this.combo + 1 : 1;
                    this.since = 0; this.got++;
                    const points = (b.big ? 30 : 10) * this.combo;
                    g.add(points); g.say(this.combo > 1 ? `+${points}  x${this.combo}` : `+${points}`);
                    this.t = Math.min(60, this.t + (b.big ? 3 : 1.5));
                    g.burst(b.x, b.z, 16); g.ripple(well.x, well.z, 0.8);
                    g.tone(330 * Math.pow(1.122, Math.min(this.combo, 12)), 0.22);
                    this.balls[i] = b = this.spawn(g);
                    if (this.got % 5 === 0) {                                   // the hole moves
                        well.x = rand(-hx, hx) * 0.65; well.z = rand(-hz, hz) * 0.65; well.d = 0;
                    }
                }
                g.glow(2 + i, b.x, b.z, b.s);
                g.object(i, b.x, b.z, b.s);
            });
            g.status('Time', Math.ceil(Math.max(this.t, 0)));
            if (g.running && this.t <= 0) g.end('Time is up');
        },
    },

    // ---------------------------------------------------------------- one tap, then watch
    chain: {
        name: 'Chain Reaction',
        help: { mouse: 'One click per round. Ripples set off every light they touch.', touch: 'One tap per round. Ripples set off every light they touch.' },
        keys: 'Arrow keys and Space work too.',
        arena: field, pitch: 1.05, tall: 1.2, points: corners,
        start(g) { this.level = 0; this.aim = { x: 0, z: 0 }; this.next(g); },
        next(g) {
            this.level++;
            const { hx, hz } = g.arena, n = Math.min(14 + this.level * 2, 40);
            this.need = Math.min(n - 1, Math.round(n * Math.min(0.22 + this.level * 0.07, 0.9)));
            this.got = 0; this.fired = false; this.wait = 0; this.rings = [];
            this.dots = Array.from({ length: n }, () => {
                const a = rand(0, 6.283), v = rand(0.9, 1.7);
                return { x: rand(-hx, hx) * 0.92, z: rand(-hz, hz) * 0.92, vx: Math.cos(a) * v, vz: Math.sin(a) * v, s: 0, on: true };
            });
        },
        ring(g, x, z, depth) {
            if (this.rings.length < 31) this.rings.push({ x, z, t: 0, depth });
            g.burst(x, z, 9);
            g.tone(262 * Math.pow(2, [0, 2, 4, 7, 9][depth % 5] / 12 + Math.min(depth / 5 | 0, 3)), 0.35);
        },
        step(g, dt) {
            const { hx, hz } = g.arena, { aim } = this, axis = g.axis();
            if (axis.x || axis.z) { aim.x = clamp(aim.x + axis.x * 8 * dt, -hx, hx); aim.z = clamp(aim.z + axis.z * 8 * dt, -hz, hz); g.useKeys(); }
            else if (g.pointer.on) { aim.x = clamp(g.pointer.x, -hx, hx); aim.z = clamp(g.pointer.z, -hz, hz); }
            const tap = g.tap();
            if (tap.x !== undefined) { aim.x = clamp(tap.x, -hx, hx); aim.z = clamp(tap.z, -hz, hz); }      // a quick tap is over before this runs
            if (g.running && tap && !this.fired) { this.fired = true; this.ring(g, aim.x, aim.z, 0); g.ripple(aim.x, aim.z, 0.6); }
            g.bump(31, aim.x, aim.z, this.fired ? 0 : 0.45, 0.8);

            for (const r of this.rings) {
                r.t += dt;
                r.r = 1.95 * (1 - Math.pow(1 - Math.min(r.t / 0.8, 1), 3));
                r.h = r.t < 1.25 ? 1 : Math.max(0, 1 - (r.t - 1.25) / 0.4);
            }
            this.rings = this.rings.filter(r => r.h > 0);
            this.rings.forEach((r, i) => g.hoop(i, r.x, r.z, r.r, 0.75 * r.h));

            this.dots.forEach((d, i) => {
                if (!d.on) return;
                d.x += d.vx * dt; d.z += d.vz * dt;
                if (Math.abs(d.x) > hx - 0.2) { d.vx = -Math.sign(d.x) * Math.abs(d.vx); }
                if (Math.abs(d.z) > hz - 0.2) { d.vz = -Math.sign(d.z) * Math.abs(d.vz); }
                d.s += (0.36 - d.s) * ease(5, dt);
                const r = this.rings.find(r => Math.hypot(r.x - d.x, r.z - d.z) < r.r + 0.15);
                if (r && g.running) { d.on = false; this.got++; g.add(10 * (r.depth + 1)); this.ring(g, d.x, d.z, r.depth + 1); return; }
                if (i < 32) g.glow(32 + i, d.x, d.z, d.s);
                g.object(i, d.x, d.z, d.s);
            });
            g.status(`Round ${this.level}`, `${this.got} / ${this.need}`);
            if (g.running && this.fired && !this.rings.length) {
                this.wait += dt;
                if (this.got < this.need) { if (this.wait > 0.5) g.end(`${this.got} of ${this.need} in round ${this.level}`); }
                else if (this.wait > 0.5) { this.next(g); g.say(`Round ${this.level}: set off ${this.need}`); }
            }
        },
    },

    // ---------------------------------------------------------------- snake
    signal: {
        name: 'Long Signal',
        help: { mouse: 'Arrow keys or WASD to turn. Collect the beacons, avoid the edges and yourself.', touch: 'Swipe to turn. Collect the beacons, avoid the edges and yourself.' },
        keys: 'You can also click the side you want to turn to.',
        arena(aspect) { const f = field(aspect); return { hx: Math.round(f.hx * 0.86 * 2) / 2, hz: Math.round(f.hz * 0.86 * 2) / 2, cz: 0 }; },
        pitch: 1.05, tall: 1.2, points: corners,
        start(g) {
            this.cols = g.arena.hx * 2; this.rows = g.arena.hz * 2;
            const y = this.rows / 2 | 0;
            this.dir = { x: 1, z: 0 }; this.turns = []; this.f = 0;
            this.cells = [4, 3, 2, 1, 0].map(x => ({ x, z: y }));                   // the last one is where the tail just was
            this.eaten = 0; this.place();
        },
        place() {
            do this.food = { x: Math.random() * this.cols | 0, z: Math.random() * this.rows | 0, s: 0 };
            while (this.cells.some(c => c.x === this.food.x && c.z === this.food.z));
        },
        turn(d) {
            const last = this.turns[this.turns.length - 1] || this.dir;
            if (this.turns.length < 2 && d.x * last.x + d.z * last.z === 0) this.turns.push(d);
        },
        step(g, dt) {
            const { hx, hz } = g.arena, at = c => [c.x + 0.5 - hx, c.z + 0.5 - hz];
            for (const d of g.turns()) this.turn(d);
            if (g.tap()) {                                                          // a click or tap turns towards that side of the head
                const [x, z] = at(this.cells[0]), across = this.dir.x === 0, d = across ? g.pointer.x - x : g.pointer.z - z;
                this.turn(across ? { x: Math.sign(d) || 1, z: 0 } : { x: 0, z: Math.sign(d) || 1 });
            }
            if (g.running) this.f += dt * Math.min(6 + this.eaten * 0.22, 13);
            while (this.f >= 1 && g.running) {
                this.f -= 1;
                if (this.turns.length) this.dir = this.turns.shift();
                const h = { x: this.cells[0].x + this.dir.x, z: this.cells[0].z + this.dir.z };
                const out = h.x < 0 || h.z < 0 || h.x >= this.cols || h.z >= this.rows;
                if (out || this.cells.slice(0, -2).some(c => c.x === h.x && c.z === h.z)) {
                    const [x, z] = at(this.cells[0]);
                    this.f = 1; g.burst(x, z, 26); g.shake(1); g.end(out ? 'You hit the edge' : 'You crossed yourself');
                    break;
                }
                this.cells.unshift(h);
                if (h.x === this.food.x && h.z === this.food.z) {
                    const [x, z] = at(h);
                    this.eaten++; g.add(10 + Math.min(this.eaten, 40)); g.burst(x, z, 14); g.ripple(x, z, 0.4);
                    g.tone(pick([392, 440, 523, 587]), 0.2); this.place();
                } else this.cells.pop();
            }
            // the body is drawn as evenly spaced swarms and a ridge in the ground
            const n = this.cells.length - 1, f = Math.min(this.f, 1);
            const along = u => {
                const i = Math.min(u | 0, n - 1), k = u - i, p = j => {
                    const a = this.cells[Math.min(j, n)], b = this.cells[Math.min(j + 1, n)];
                    return [b.x + (a.x - b.x) * f, b.z + (a.z - b.z) * f];
                };
                const a = p(i), b = p(i + 1);
                return [a[0] + (b[0] - a[0]) * k + 0.5 - hx, a[1] + (b[1] - a[1]) * k + 0.5 - hz];
            };
            const swarms = Math.min(n * 2, OBJECTS - 2), ridges = Math.min(n, BUMPS - 2);
            for (let i = 0; i < ridges; i++) { const [x, z] = along(i * (n - 1) / Math.max(ridges - 1, 1)); g.bump(i, x, z, i ? 0.42 : 0.6, 0.6); }
            for (let i = 0; i < swarms; i++) { const [x, z] = along(i * (n - 1) / Math.max(swarms - 1, 1)); g.object(i, x, z, i ? 0.36 : 0.55); }
            const [x, z] = at(this.food);
            this.food.s += (0.5 - this.food.s) * ease(6, dt);
            g.bump(BUMPS - 1, x, z, 0.7, 0.75);
            g.object(OBJECTS - 1, x, z, this.food.s, 0.25 + Math.sin(g.time * 4) * 0.12);
            g.status('Length', n);
        },
    },

    // ---------------------------------------------------------------- dodge
    ridge: {
        name: 'Ridge Run',
        help: { mouse: 'Steer with the mouse. Follow the lights, miss the peaks.', touch: 'Slide your finger to steer. Follow the lights, miss the peaks.' },
        keys: 'Left and right keys work too.',
        arena: aspect => ({ hx: aspect > 1 ? 5.5 : 3.1, hz: 18, cz: -12 }),
        pitch: 0.42, tall: 0.8, points: a => [[-a.hx * 0.92, 0, 6.5], [a.hx * 0.92, 0, 6.5], [0, 2, -27]],
        start(g) {
            this.v = 10; this.x = 0; this.want = 0; this.path = 0; this.gap = 0; this.run = 0; this.streak = 0;
            this.peaks = []; this.lights = []; this.tail = [0, 0, 0, 0, 0, 0];
            g.scroll(0, 0);
        },
        step(g, dt) {
            const { hx } = g.arena, lane = hx - 0.5, axis = g.axis();
            if (axis.x) { this.want = clamp(this.want + axis.x * 13 * dt, -lane, lane); g.useKeys(); }
            else if (g.pointer.on) this.want = clamp(g.pointer.x, -lane, lane);
            const move = g.running ? this.v * dt : 0;
            if (g.running) {
                this.v = Math.min(this.v + dt * 0.28, 25); this.run += move;
                this.x += (this.want - this.x) * ease(11, dt);
                this.gap -= move;
                if (this.gap <= 0) {                                                // one row: a clear path, peaks beside it
                    this.gap = 5.2 + this.v * 0.12;
                    this.path = clamp(this.path + rand(-1, 1) * Math.min(2.4 + this.v * 0.06, hx), -lane, lane);
                    const many = Math.min(1 + (this.run / 90 | 0), hx > 4 ? 4 : 2);
                    for (let i = 0, tries = 0; i < many && tries < 20; tries++) {
                        const x = rand(-hx, hx), z = -29 + rand(-0.4, 0.4);
                        if (Math.abs(x - this.path) < 1.9 || this.peaks.some(p => Math.hypot(p.x - x, p.z - z) < 1.6)) continue;
                        this.peaks.push({ x, z, h: rand(1.9, 2.9), slot: this.free(this.peaks, 40) }); i++;
                    }
                    if (this.lights.length < 14) this.lights.push({ x: this.path, z: -30.3,       // just after the peaks, so going for it is safe
                        slot: this.free(this.lights, 14) });
                }
            }
            g.scroll(this.run, g.running ? this.v : 0);
            const SHIP = 3;
            for (const p of this.peaks) {
                p.z += move;
                const up = clamp((p.z + 29) / 9, 0, 1);
                g.bump(p.slot, p.x, p.z, p.h * up * up * (3 - 2 * up), 0.85);
                if (g.running && Math.abs(p.x - this.x) < 0.78 && Math.abs(p.z - SHIP) < 0.62) {
                    g.burst(this.x, SHIP, 34); g.shake(1); g.tone(70, 0.6, 'sawtooth'); g.end(`${Math.round(this.run)} m`);
                }
            }
            for (const l of this.lights) {
                l.z += move;
                if (g.running && Math.abs(l.z - SHIP) < 0.8 && Math.abs(l.x - this.x) < 0.95) {
                    l.gone = true; this.streak++; g.add(20 + Math.min(this.streak, 20) * 2); g.burst(l.x, SHIP, 10);
                    g.tone(392 * Math.pow(1.0595, [0, 2, 4, 7, 9, 12][this.streak % 6]), 0.18);
                } else if (l.z > 6) { l.gone = true; this.streak = 0; }
                else { const s = 0.5 * clamp((l.z + 30) / 6, 0, 1); g.glow(41 + l.slot, l.x, l.z, s); g.object(16 + l.slot, l.x, l.z, s, 0.3); }
            }
            this.peaks = this.peaks.filter(p => p.z < 8);
            this.lights = this.lights.filter(l => !l.gone);
            this.metres = (this.metres || 0) + move;
            if (this.metres > 1) { g.add(this.metres | 0); this.metres %= 1; }
            // the ship: a bright head with a tail that follows its turns
            if (!g.over) {
                this.tail[0] = this.x;
                for (let i = 1; i < 6; i++) this.tail[i] += (this.tail[i - 1] - this.tail[i]) * ease(24, dt);
                g.bump(BUMPS - 1, this.x, SHIP, 0.3, 1);
                this.tail.forEach((x, i) => g.object(i, x, SHIP + i * 0.36, 0.5 - i * 0.07, 0.3));
            }
            g.status('Speed', Math.round(this.v * 10));
        },
        free(list, n) { for (let i = 0; i < n; i++) if (!list.some(o => o.slot === i)) return i; return n - 1; },
    },
};

// ---------------------------------------------------------------------------
// The machine the games run on
// ---------------------------------------------------------------------------

export function createArcade({ uniforms, origin, pulse, kick, glitch, changed, small, project }) {
    const $ = id => document.getElementById(id);
    const touch = matchMedia('(pointer: coarse)').matches;
    const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
    const best = id => +store.get('best-' + id) || 0;
    const bumps = uniforms.uBump.value, objects = uniforms.uObj.value;
    const held = new Set();
    let id = null, game = null, score = 0, tapped = false, queue = [], swipe = null, sound = store.get('sound') !== 'off', audio = null, sayTimer = 0, endedAt = 0, popAt = 0, noise = null, fresh = false;

    const g = {
        arena: null, cam: null, small, store, running: false, over: false, keyed: false, time: 0,
        pointer: { x: 0, z: 0, u: 0, v: 0, on: false, touch: false, id: 0 },       // x, z on the ground; u, v on the screen, -1 to 1
        bump(i, x, z, h, w) { bumps[i].set(x, z, h, 1 / (w * w)); },
        hoop(i, x, z, r, h) { bumps[i].set(x, z, h, -Math.max(r, 0.01)); },          // negative width means a ring of that radius
        glow(i, x, z, size) { bumps[i].set(x, z, size * 0.5, 2.2); },                // a light shines on, and lifts, the ground under it
        object(i, x, z, size, lift = 0) { objects[i].set(x, this.height(x, z) + size * 0.8 + lift, z, size); },
        orb(i, x, y, z, size) { objects[i].set(x, y, z, size); },
        height(x, z) {
            let y = 0, hoop = 0;
            for (const b of bumps) if (b.z) {
                const dx = x - b.x, dz = z - b.y, d2 = dx * dx + dz * dz;
                if (b.w > 0) y += b.z * Math.exp(-d2 * b.w); else hoop = Math.max(hoop, b.z * Math.exp(-((Math.sqrt(d2) + b.w) ** 2) * 3));
            }
            return y + hoop;
        },
        slope(x, z) { const e = 0.05; return [(this.height(x + e, z) - this.height(x - e, z)) / (2 * e), (this.height(x, z + e) - this.height(x, z - e)) / (2 * e)]; },
        axis() {
            const on = (...k) => k.some(c => held.has(c)) ? 1 : 0;
            return { x: on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), z: on('ArrowDown', 'KeyS') - on('ArrowUp', 'KeyW') };
        },
        useKeys() { this.keyed = true; this.pointer.on = false; },
        tap() { const t = tapped; tapped = false; return t; },
        turns() { const q = queue; queue = []; return q; },
        set(n) { score = 0; this.add(n); },
        add(n) { score += n; $('g-score').textContent = score.toLocaleString('en-US'); },
        status(label, value) { if ($('g-label').textContent !== label) $('g-label').textContent = label; if ($('g-value').textContent !== String(value)) $('g-value').textContent = value; },
        say(text, ms = 1300) { $('g-say').textContent = text; $('g-say').classList.remove('pop'); void $('g-say').offsetWidth; $('g-say').classList.add('pop'); clearTimeout(sayTimer); sayTimer = setTimeout(() => { $('g-say').classList.remove('pop'); }, ms); },
        meters(hull, shield, power, foe) {           // 0 to 1; foe below 0 means there is none
            $('m-hull').style.transform = `scaleX(${hull})`; $('m-shield').style.transform = `scaleX(${shield})`; $('m-power').style.transform = `scaleX(${power})`;
            $('g-power').classList.toggle('ready', power >= 1 && this.running);
            $('g-foe').hidden = foe < 0; if (foe >= 0) $('m-foe').style.transform = `scaleX(${foe})`;
        },
        tags(list) {                                 // labels that follow things in the scene
            [...$('g-tags').children].forEach((el, i) => {
                const t = list[i]; el.hidden = !t;
                if (!t) return;
                const [px, py] = project(origin[0] + t.x, t.y, origin[1] + t.z);
                if (el.firstChild.textContent !== t.title) { el.firstChild.textContent = t.title; el.lastChild.textContent = t.text; }
                el.style.transform = `translate(${px}px, ${py}px) translate(-50%, 0)`;
            });
        },
        pop(size) {                                  // an explosion: filtered noise
            const now = performance.now();
            if (!sound || !audio || now - popAt < 45) return;
            popAt = now;
            if (!noise) { noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
            const s = audio.createBufferSource(), f = audio.createBiquadFilter(), v = audio.createGain(), t = audio.currentTime, len = 0.18 + size * 0.6;
            s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(120, t + len);
            v.gain.setValueAtTime(0.05 + size * 0.1, t); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
            s.connect(f).connect(v).connect(audio.destination); s.start(t, Math.random() * 0.2); s.stop(t + len);
        },
        burst(x, z, power) { kick(origin[0] + x, 0.4, origin[1] + z, power); },
        ripple(x, z, power) { pulse(origin[0] + x, origin[1] + z, power); },
        shake(power) { glitch(power); },
        scroll(m, v) { uniforms.uScroll.value = m; uniforms.uFlow.value = v; },
        tone(freq, len, type = 'triangle') {
            if (!sound || !audio) return;
            const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
            o.type = type; o.frequency.setValueAtTime(freq, t);
            if (type === 'sawtooth') o.frequency.exponentialRampToValueAtTime(30, t + len);
            v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.07, t + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
            o.connect(v).connect(audio.destination); o.start(t); o.stop(t + len + 0.05);
        },
        end(reason, text, button) {
            if (!this.running) return;
            this.running = false; this.over = true; endedAt = performance.now();
            const record = score > best(id), go = button || 'Play again';
            if (record) store.set('best-' + id, score);
            if (text) card(reason, text, go);
            else card(record ? 'New best' : reason, `${record ? reason + '. ' : ''}You scored ${score.toLocaleString('en-US')}.${record ? '' : ` Your best is ${best(id).toLocaleString('en-US')}.`}`, go);
            showBest();
        },
    };

    function card(title, text, button, other) {
        $('g-new').hidden = !other; $('g-new').textContent = other || '';
        $('g-title').textContent = title; $('g-text').textContent = text; $('g-go').textContent = button;
        $('g-card').hidden = false;
    }
    function showBest() {
        for (const b of document.querySelectorAll('[data-game]')) { const n = best(b.dataset.game); b.querySelector('em').textContent = GAMES[b.dataset.game].badge ? GAMES[b.dataset.game].badge(g) : n ? `Best ${n.toLocaleString('en-US')}` : ''; }
        if (id) $('g-best').textContent = best(id).toLocaleString('en-US');
    }
    function clear() { for (const b of bumps) b.set(0, 0, 0, 1); for (const o of objects) o.w = 0; }
    function setup() {
        clear();
        g.arena = game.arena(innerWidth / Math.max(innerHeight - 70, 200));
        uniforms.uArena.value.set(g.arena.hx, g.arena.hz, g.arena.cz);
        g.scroll(0, 0);
        score = 0; g.over = false; g.running = false; g.keyed = false; g.cam = null; g.pointer.on = false; tapped = false; queue = []; swipe = null;
        g.add(0); $('g-say').textContent = '';
        g.tags([]);
        game.start(g, fresh); fresh = false;
    }
    function open(next) {
        id = next; game = GAMES[id];
        setup(); showBest();
        const help = touch ? game.help.touch : `${game.help.mouse} ${game.keys}`, saved = game.card?.(g);
        card(game.name, saved ? `${saved.text} ${help}` : help, saved?.go || 'Start', saved?.alt);
        document.body.classList.toggle('deep', !!game.deep);
        document.body.classList.add('playing');
        $('game').hidden = false;
        $('g-go').focus({ preventScroll: true });
        changed();
    }
    function begin() {
        if (!game || g.running || performance.now() - endedAt < 450) return;       // a late tap should not skip the result
        if (g.over) setup();
        if (!audio && sound) try { audio = new AudioContext(); } catch { /* no sound */ }
        audio?.resume();
        $('g-card').hidden = true;
        document.activeElement?.blur();
        g.running = true; tapped = false;
        g.tone(220, 0.15);
    }
    function close() {
        if (!game) return;
        const was = id;
        game = id = null; g.running = false; g.cam = null; held.clear(); clear(); g.scroll(0, 0); g.tags([]);
        document.body.classList.remove('playing', 'deep');
        showBest();
        $('game').hidden = true;
        changed();
        document.querySelector(`[data-game="${was}"]`)?.focus({ preventScroll: true });
    }

    $('g-go').addEventListener('click', begin);
    $('g-new').addEventListener('click', () => { fresh = true; setup(); begin(); });
    $('g-power').addEventListener('pointerdown', e => { e.preventDefault(); if (g.running) tapped = true; });
    $('g-exit').addEventListener('click', close);
    $('g-sound').addEventListener('click', () => { sound = !sound; store.set('sound', sound ? 'on' : 'off'); label(); if (sound && !audio) try { audio = new AudioContext(); } catch { /* no sound */ } });
    const label = () => { $('g-sound').textContent = sound ? 'Sound on' : 'Sound off'; $('g-sound').setAttribute('aria-pressed', String(sound)); };
    label(); showBest();
    for (const b of document.querySelectorAll('[data-game]')) b.addEventListener('click', () => open(b.dataset.game));

    const TURN = { ArrowRight: [1, 0], KeyD: [1, 0], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowDown: [0, 1], KeyS: [0, 1], ArrowUp: [0, -1], KeyW: [0, -1] };
    addEventListener('keydown', e => {
        if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === 'Escape') return close();
        if (TURN[e.code]) { e.preventDefault(); held.add(e.code); if (!e.repeat && g.running) queue.push({ x: TURN[e.code][0], z: TURN[e.code][1] }); }
        if ((e.code === 'Space' || e.code === 'Enter') && document.activeElement?.tagName !== 'BUTTON') {
            e.preventDefault();
            if (e.repeat) return;
            if (g.running) tapped = true; else begin();
        }
    });
    addEventListener('keyup', e => held.delete(e.code));
    addEventListener('blur', () => held.clear());

    return {
        get playing() { return !!game; },
        close,
        // pointer events from the canvas, with the spot on the ground already worked out
        point(kind, e, x, z) {
            if (!e.isPrimary) { if (kind === 'down' && game.deep && g.running) tapped = true; return; }
            Object.assign(g.pointer, { x, z, u: e.clientX / innerWidth * 2 - 1, v: 1 - e.clientY / innerHeight * 2, touch: e.pointerType !== 'mouse' });
            if (kind === 'down') { g.pointer.id++; if (game.deep && g.running && e.pointerType === 'mouse') tapped = true; }
            if (kind === 'leave' || kind === 'up' && e.pointerType !== 'mouse') g.pointer.on = false; else g.pointer.on = true;
            if (kind === 'down') { swipe = { x: e.clientX, y: e.clientY, used: false }; if (id === 'chain') tapped = { x, z }; }
            if (kind === 'move' && swipe) {
                const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
                if (Math.max(Math.abs(dx), Math.abs(dy)) > 22) {
                    queue.push(Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), z: 0 } : { x: 0, z: Math.sign(dy) });
                    swipe = { x: e.clientX, y: e.clientY, used: true };
                }
            }
            if (kind === 'up') {
                if (!g.running) begin(); else if (swipe && !swipe.used && id === 'signal') tapped = true;
                swipe = null;
            }
        },
        get cam() { return g.cam; },
        get deep() { return !!game?.deep; },
        step(dt) { ink.n = 0; if (game) { g.time += dt; for (const b of bumps) b.z = 0; for (const o of objects) o.w = 0; game.step(g, dt); } },

        // the closest camera that keeps the whole arena on screen, under the top bar
        view(fov, aspect, top) {
            const tan = Math.tan(fov * Math.PI / 360), pitch = aspect < 1 ? game.tall : game.pitch, s = Math.sin(pitch), c = Math.cos(pitch), pts = game.points(g.arena);
            const hi = 1 - 2 * top - 0.04, lo = -0.93;
            for (let dist = 5; ; dist += 0.4) {
                let best = null;
                for (let z = -24; z < 8; z += 0.25) {
                    let fits = true, y0 = 9, y1 = -9;
                    for (const [px, py, pz] of pts) {
                        const ry = py - s * dist, rz = pz - z - c * dist, depth = -ry * s - rz * c, y = (ry * c - rz * s) / depth / tan;
                        if (depth < 0.5 || Math.abs(px) / depth / tan / aspect > 0.95 || y < lo || y > hi) { fits = false; break; }
                        y0 = Math.min(y0, y); y1 = Math.max(y1, y);
                    }
                    const off = Math.abs(y0 + y1 - hi - lo);
                    if (fits && (!best || off < best.off)) best = { off, y: s * dist, z: z + c * dist, look: z };
                }
                if (best || dist > 60) return best || { y: 30, z: 20, look: 0 };
            }
        },
    };
}
