// Colossus: a hundred levels flown from behind, low over the moving ground. Things come out of
// the horizon, shots fly at you, and every level bolts another attachment to your ship.
// x is sideways, y is height, z is depth: the ship is at 0, the horizon at about -60.
import { dot, draw, each, eye, pose, within } from './ink.js';
import { PARTS, WEAPONS, SUPPORT, FORMS, formOf, KINDS, ROCKS, SECTORS, BOSSES, bossShapes, build, barrel, DRONE, CRATE, BONUS, ICONS } from './ship.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.random() * list.length | 0];
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const sum = parts => Object.values(parts).reduce((a, b) => a + b, 0);
const copy = o => JSON.parse(JSON.stringify(o));
const TAU = Math.PI * 2, LEVELS = 100, FAR = -58;

const ICE = [0.62, 0.78, 1], WHITE = [0.95, 0.97, 1], BLUE = [0.3, 0.46, 1], VIOLET = [0.66, 0.42, 1], PINK = [1, 0.5, 0.95];

export const colossus = {
    name: 'Colossus',
    help: {
        mouse: 'Move the mouse to fly and aim; your guns fire by themselves. Only your glowing core can be hurt. Click for overdrive when it is ready.',
        touch: 'Slide your finger to fly and aim; your guns fire by themselves. Only your glowing core can be hurt. Tap with a second finger for overdrive.',
    },
    keys: 'Arrow keys and Space work too.',
    deep: true,                                     // has its own camera and drawing, and keeps your progress

    // X and Y: how far the ship can fly. Upright phones get a narrower, taller space.
    arena: aspect => ({ hx: aspect > 1 ? 12 : 9, hz: 36, cz: -28, tall: aspect < 1, X: aspect > 1 ? 5.4 : 2.7, Y: aspect > 1 ? 4.7 : 6.4, cols: aspect > 1.3 ? 9 : aspect > 0.9 ? 7 : 5 }),

    // ------------------------------------------------------------------ progress
    blank: () => ({ level: 1, score: 0, parts: Object.fromEntries(Object.keys(PARTS).map(k => [k, 0])) }),
    load(g) {
        try { const s = JSON.parse(g.store.get('colossus')); if (s?.run?.level) return s; } catch { /* nothing saved */ }
        return null;
    },
    save(g) { g.store.set('colossus', JSON.stringify({ run: this.run, check: this.check, falls: this.falls })); },
    card(g) {                                       // what the start card says when there is a saved run
        const s = this.load(g);
        return s && s.run.level > 1 ? { text: `Level ${s.run.level} of ${LEVELS}, ${FORMS[formOf(sum(s.run.parts))][1]} class.`, go: 'Continue', alt: 'Start from level 1' } : null;
    },
    badge(g) { const s = this.load(g); return s && s.run.level > 1 ? `Level ${s.run.level}` : ''; },

    start(g, fresh) {
        const s = !fresh && this.load(g);
        this.run = s ? s.run : this.blank();
        this.check = s ? s.check : this.blank();
        this.falls = s ? s.falls : 0;               // times shot down since the last checkpoint: enemies then hit less hard
        Object.assign(this, { x: 0, y: 1.6, vx: 0, vy: 0, tx: 0, ty: 2.2, grab: null, speed: 16, dist: 0, slow: 0, power: 0, over: 0, combo: 0, comboT: 0, inv: 0, hurtT: 9, dead: false, time: 0, evolveT: 9, recoil: 0, form: undefined, phase: '' });
        this.sparks = []; this.waves = [];
        this.streaks = Array.from({ length: 46 }, () => ({ x: rand(-14, 14), y: rand(0.2, 9), z: rand(FAR, 6) }));
        this.peaks = Array.from({ length: 22 }, (_, i) => this.peak(g, { z: -60 + i * 3.1 }));
        this.tail = Array.from({ length: 9 }, () => ({ x: 0, y: 0 }));
        g.set(this.run.score);
        this.refit(g, true);
        this.level(g);
    },
    peak(g, p) { p.x = (Math.random() < 0.5 ? -1 : 1) * rand(g.arena.X + 2.6, g.arena.hx + 1.5); p.h = rand(0.8, 3.2); return p; },

    refit(g, full) {                                // after every new attachment
        const n = this.run.parts, was = this.form, tall = g.arena.tall;
        this.form = formOf(sum(n));
        this.pieces = build(n, this.form, g.small ? 2.4 : 1);
        this.size = (this.form < 3 ? 0.72 + this.form * 0.1 : 0.72 + (this.form - 3) * 0.12) * (tall ? 0.72 : 1);
        this.low = 0.55 + (this.form > 2 ? 1.7 * this.size : 0);             // legs stay clear of the ground
        this.maxHull = 100 + n.armour * 24; this.maxShield = 30 + n.shield * 22;
        if (full) this.hull = this.maxHull;
        this.shield = this.maxShield;
        if (was !== undefined && this.form > was) {
            this.evolveT = 0; g.say(`${FORMS[this.form][1]} class`, 2400); g.shake(1);
            [262, 330, 392, 523].forEach((f, i) => setTimeout(() => g.tone(f, 0.5), i * 110));
            return true;
        }
    },

    // ------------------------------------------------------------------ levels: ten sectors of ten, a boss at the end of each
    level(g, quiet) {
        const L = this.run.level, n = L % 10 || 10, sector = Math.ceil(L / 10) - 1;
        Object.assign(this, { L, phase: 'intro', phaseT: 0, foes: [], shots: [], bolts: [], beams: [], bonus: [], queue: [], offer: [], boss: null, dir: 1, fireT: 2, lanceT: 2, lanceOn: 0, missileT: 1, gunT: 0, sideT: 0, droneT: 0 });
        this.hpUnit = 17 * (1 + 0.14 * (L - 1) + 0.0062 * (L - 1) ** 2);
        this.harm = (20 + L * 0.42) * (1 - 0.08 * Math.min(this.falls, 5));
        this.pace = 11.5 + L * 0.085;               // how fast shots fly
        this.rate = 1.3 + L * 0.047;                  // shots a second from the whole formation
        this.more = n % 5 === 0 || n === 7 ? 0 : L < 3 ? 0 : L < 12 ? 1 : 2;       // formations still to come
        this.muster(g, n);
        const title = n === 10 ? BOSSES[sector].name : n === 1 ? SECTORS[sector][0] : n === 5 ? 'Incoming' : n === 7 ? 'Debris field' : '';
        if (!quiet) g.say(`Level ${L}${title ? `: ${title}` : ''}`, 2200);
        g.status('Level', L);
    },
    muster(g, n) {                                  // one formation
        const L = this.L, sector = Math.ceil(L / 10) - 1, pool = SECTORS[sector][1], a = g.arena;
        const small = () => { let k; do k = Math.random() < 0.45 ? pool[0] : pick(pool); while (k === 'carrier' || k === 'warder' && Math.random() < 0.6); return k; };
        Object.assign(this, { fx: 0, fz: -64, want: -22 });
        const count = Math.round(13 + L * 0.15), { cols, tall } = a, gap = tall ? 1.95 : 2.7;
        this.motion = 'march';
        if (n === 10) {
            const b = BOSSES[sector], hp = this.hpUnit * (40 + sector * 7), r = 2.2 + sector * 0.12;
            this.boss = { ...b, i: sector, hp: hp * 0.6, max: hp * 0.6, x: 0, y: 4.4, z: -70, r, t: 0, moveT: 3, n: -1, hit: 0, spin: 0, open: false };
            if (b.sides) this.boss.shapes = bossShapes(b, r, sector); else this.boss.pieces = build(Object.fromEntries(Object.keys(PARTS).map(k => [k, 8])), 7);
            for (let i = 0; i < b.guns; i++) this.spawn('star', { gun: i / b.guns * TAU + 0.4, hp: hp * 0.4 / b.guns / this.hpUnit, r: 1.1 });
        } else if (n === 5) {                       // two streams that fly past and come round again
            this.motion = 'stream';
            const kind = L > 30 ? 'weaver' : sector ? 'diver' : 'drone', many = Math.round(count * 1.25);
            for (let i = 0; i < many; i++) this.spawn(i % 6 === 5 ? small() : kind, { u: -i * 0.035 - (i >= many / 2 ? 0.25 : 0), lane: i < many / 2 ? 1 : -1 });
        } else if (n === 7) {                       // rocks
            this.motion = 'rocks'; this.left = Math.round(22 + L * 0.45); this.rockT = 0;
        } else if (n === 3 || n === 8) {            // rings that turn
            this.motion = 'ring'; this.mid = tall ? 7.2 : 7;
            const rings = n === 3 ? 2 : 3, per = Math.ceil(count / rings);
            for (let i = 0; i < count; i++) {
                const k = i % rings;
                this.spawn(k === 0 && L > 50 && i < rings ? 'warder' : small(), { a: (i / rings | 0) / per * TAU, rr: (tall ? 2 : 2.4) + k * (tall ? 1.2 : 1.7), zz: n === 8 ? -k * 5 : 0, w: k % 2 ? -1 : 1 });
            }
        } else for (let i = 0; i < count; i++) {    // ranks: 1 and 6 flat, 2 and 4 bent, 9 in depth with big ones in front
            const row = i / cols | 0, inRow = n === 2 || n === 4 ? cols : Math.min(cols, count - row * cols), k = i % cols - (inRow - 1) / 2;
            const y = n === 2 ? 3.4 + row * 2.1 + Math.abs(k) * 0.5 : n === 4 ? 5.6 + row * 2.1 - Math.abs(k) * 0.5 : 3.6 + row * 2.2;
            const kind = n === 9 && i % 9 === 4 ? pool.includes('carrier') ? 'carrier' : L > 50 ? 'warder' : 'crab' : small();
            this.spawn(kind, { sx: k * gap, sy: Math.max(y, 1), zz: n === 9 ? -row * 4 : n === 2 || n === 4 ? -Math.abs(k) * 1.2 : 0 });
        }
    },
    spawn(kind, more = {}) {
        const k = KINDS[kind], hp = (more.hp ?? k.hp) * this.hpUnit;
        const e = { kind, k, r: k.r, x: more.sx || 0, y: more.sy || 4, z: -64, vx: 0, vy: 0, hit: 0, ward: 0, t: rand(0, 9), mode: 'slot', way: this.motion, ...more, hp, max: hp };
        this.foes.push(e);
        return e;
    },
    release(kind, from, wait, spread) {             // one that flies at you on its own and leaves after three passes
        const p = { x: from.x + rand(-spread, spread), y: Math.max(0.8, from.y + rand(-spread, spread)), z: from.z };
        this.spawn(kind, { mode: 'dive', loose: true, passes: 0, k2: -wait, from: p, ...p });
    },

    // ------------------------------------------------------------------ enemy attacks, aimed at spots in the plane the ship flies in
    bolt(from, tx, ty, speed = this.pace) {
        const z = from.z + 0.6, T = Math.max(-z, 1) / speed;
        if (this.bolts.length < 260) this.bolts.push({ x: from.x, y: from.y, z, vx: (tx - from.x) / T, vy: (ty - from.y) / T, vz: speed, r: 0.2 });
    },
    attack(g, e, what) {
        const { x, y } = this, boss = !!e.moves, circle = (n, r, speed) => { for (let i = 0; i < n; i++) this.bolt(e, x + Math.sin(i / n * TAU) * r, y + Math.cos(i / n * TAU) * r, speed); };
        if (what === 'aimed') this.bolt(e, x + rand(-0.4, 0.4), y + rand(-0.3, 0.3));
        else if (what === 'pair') { this.bolt(e, x - 0.5, y); this.bolt(e, x + 0.5, y); }
        else if (what === 'fan') { const n = boss ? 5 + (e.i >> 1) : 3; for (let i = 0; i < n; i++) this.bolt(e, x + (i - (n - 1) / 2) * 1.15, y + (boss ? rand(-0.2, 0.2) : 0)); }
        else if (what === 'ring') { circle(boss ? 10 + e.i : 6, boss ? 1.5 : 1.25, this.pace * 0.85); if (boss && e.open) this.bolt(e, x, y, this.pace * 0.85); }
        else if (what === 'spiral') for (let i = 0; i < 16 + e.i * 2; i++) this.queue.push({ t: i * 0.085, run: () => this.bolt(e, this.x + Math.sin(i * 0.62) * (0.35 + i * 0.07), this.y + Math.cos(i * 0.62) * (0.35 + i * 0.07)) });
        else if (what === 'wall') {                 // a sheet of shots with one way through
            const { X, Y, tall } = g.arena, nx = tall ? 5 : 8, ny = tall ? 7 : 5, hx = Math.random() * nx | 0, hy = Math.random() * ny | 0;
            for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) if (Math.abs(i - hx) > 1 || Math.abs(j - hy) > 1) this.bolt(e, (i / (nx - 1) * 2 - 1) * X, this.low + j / (ny - 1) * (Y - this.low), this.pace * 0.72);
        } else if (what === 'beam') {               // a thin line first, then the real thing
            for (let i = 0; i < (boss ? 2 + (e.i > 7) : 1); i++) this.beams.push({ e, tx: i ? x + rand(-1.6, 1.6) : x, ty: i ? y + rand(-1.2, 1.2) : y, t: -0.95 - i * 0.28, len: 0.4 });
            g.tone(880, 0.12, 'sine');
        } else if (what === 'launch' && this.foes.length < 40) for (let i = 0; i < (boss ? 2 + (e.i >> 2) : 1); i++) this.release(this.L > 60 ? 'weaver' : 'diver', e, i * 0.15, 1);
    },

    // ------------------------------------------------------------------ damage
    hurt(g, amount) {
        if (this.inv > 0 || this.dead || this.phase === 'offer') return;
        this.hurtT = 0; this.combo = 0; this.inv = 0.55;
        const soak = Math.min(this.shield, amount);
        this.shield -= soak; amount -= soak;
        if (amount > 0) { this.hull -= amount; g.shake(0.7); g.tone(90, 0.35, 'sawtooth'); } else g.tone(180, 0.15);
        this.flash(this.x, this.y, 0.4, 14, WHITE, 5);
        if (this.hull > 0) return;
        Object.assign(this, { dead: true, phase: 'dead', phaseT: 0, slow: 1.6, hull: 0 });
        for (const p of this.pieces) each(p.shape, this.poseOf(p), 2, (x, y, z) => this.spark(x, y, z, (x - this.x) * 3 + rand(-2, 2), (y - this.y) * 3 + rand(-1, 4), rand(-5, 3), ICE, rand(1, 2.6)));
        g.shake(1); g.tone(60, 1.4, 'sawtooth'); this.wave(this.x, 0, 1);
    },
    damage(g, e, n) {
        if (e.gone) return;
        e.hp -= e.ward ? n * 0.45 : n; e.hit = 1;
        if (e.hp <= 0) this.kill(g, e);
    },
    kill(g, e) {
        const big = e.k.hp > 2.5;
        e.gone = true; this.comboT = 3;
        if (++this.combo % 10 === 0 && this.combo <= 70) g.say(`x${this.combo / 10 + 1}`);
        this.add(g, e.k.score * (1 + Math.min(this.combo / 10 | 0, 7)));
        this.charge(0.014 + this.run.parts.reactor * 0.0015);
        each(e.k.shape || ROCKS[e.rock], pose(e.x, e.y, e.z), 1, (x, y, z) => this.spark(x, y, z, (x - e.x) * rand(3, 9) + rand(-1, 1), (y - e.y) * rand(3, 9) + rand(-1, 1), rand(-2, 7), Math.random() < 0.4 ? WHITE : VIOLET, rand(0.35, 0.9)));
        this.wave(e.x, e.z, big ? 0.8 : 0.45); g.pop(big ? 0.5 : 0.22);
        for (let i = 0; i < (e.k.splits || 0); i++) this.release('shard', e, 0.15 * i, 0.8);
        const luck = Math.random();
        if (luck < 0.045 || luck > 0.985) this.bonus.push({ kind: luck < 0.5 ? 'repair' : 'surge', x: e.x, y: e.y, z: e.z });
    },
    harmBoss(g, n) {
        const b = this.boss;
        if (!b || b.dead) return;
        b.hit = 1; b.hp -= b.open ? n : n * 0.12;   // its guns keep it covered
        if (b.hp > 0) return;
        b.dead = true; this.slow = 1.8; this.power = 1;
        const apart = (shape, m) => each(shape, m, 1, (x, y, z) => this.spark(x, y, z, (x - b.x) * rand(0.6, 3), (y - b.y) * rand(0.6, 3), rand(-4, 12), Math.random() < 0.5 ? WHITE : VIOLET, rand(0.8, 2.4)));
        if (b.shapes) for (const s of b.shapes) apart(s, pose(b.x, b.y, b.z)); else for (const p of b.pieces) apart(p.shape, within(pose(b.x, b.y, b.z, Math.PI, 0, 0, 2.1), pose(...p.at)));
        for (const e of [...this.foes]) if (!e.gone) this.kill(g, e);
        this.bolts = []; this.beams = []; this.queue = [];
        this.add(g, 500 * (b.i + 1)); g.shake(1); g.tone(50, 2, 'sawtooth'); g.pop(1.2);
        for (let i = 0; i < 4; i++) this.wave(b.x, b.z + i * 4, 1.5);
    },
    overdrive(g) {
        if (this.power < 1 || this.phase !== 'fight' || this.dead) return;
        const n = this.run.parts.reactor;
        this.power = 0; this.over = this.overLen = 5 + n * 0.5; this.inv = 0.8;
        for (const b of this.bolts) this.flash(b.x, b.y, b.z, 3, PINK, 3);
        this.bolts = []; this.beams = []; this.queue = [];
        for (const e of [...this.foes]) if (e.z > -60) this.damage(g, e, this.hpUnit * (1 + n * 0.35));
        this.harmBoss(g, this.hpUnit * (2 + n));
        g.say('Overdrive'); g.shake(0.8); this.wave(this.x, 0, 1.4); this.wave(this.x, -12, 1.2); g.tone(220, 0.8, 'sawtooth'); g.tone(660, 0.5);
    },
    charge(n) { if (this.over > 0) return; const was = this.power; this.power = Math.min(1, was + n); },
    add(g, n) { this.run.score += n; g.add(n); },
    wave(x, z, h) { this.waves.push({ x, z, h, t: 0 }); if (this.waves.length > 8) this.waves.shift(); },
    spark(x, y, z, vx, vy, vz, c, life) { if (this.sparks.length < 5000) this.sparks.push({ x, y, z, vx, vy, vz, c, t: life, life }); },
    flash(x, y, z, n, c, v) {
        for (let i = 0; i < n; i++) { const a = rand(0, TAU), b = rand(-1, 1), s = Math.sqrt(1 - b * b), k = v * rand(0.4, 1); this.spark(x, y, z, Math.cos(a) * s * k, Math.sin(a) * s * k, b * k, c, rand(0.2, 0.5)); }
    },

    // ------------------------------------------------------------------ attachments on offer: fly into one of three
    offers(g) {
        const n = this.run.parts, bag = [], { X, Y, tall } = g.arena, mid = this.low + (Y - this.low) * 0.3;
        const take = list => { const open = list.filter(k => n[k] < PARTS[k].max && !bag.includes(k)); if (open.length) bag.push(pick(open)); };
        if (this.L === 1) bag.push('cannon', 'spread', 'shield'); else { take(WEAPONS); take(SUPPORT); take([...WEAPONS, ...SUPPORT]); }
        bag.sort(() => Math.random() - 0.5);
        const side = X * (tall ? 0.66 : 0.72), spots = [[-side, mid], [0, tall ? Y * 0.85 : Y * 0.74], [side, mid]];
        this.offer = bag.map((id, i) => ({ id, x: spots[i][0], y: spots[i][1], z: -34 - i * 2, hold: 0 }));
    },
    choose(g, dt) {
        for (const o of this.offer) {
            o.z += -o.z * ease(2.6, dt); if (o.z > -0.05) o.z = 0;
            const near = Math.hypot(o.x - this.x, o.y - this.y) < 0.95;
            if (o.z < -1.2) o.wait = near; else if (!near || this.phaseT > 3.5) o.wait = false;       // not the one you happened to be sitting at
            o.hold = clamp(o.hold + (o.z > -1.2 && near && !o.wait ? dt : -dt * 2), 0, 1);
        }
        g.tags(this.offer.filter(o => o.z > -12).map(o => ({ x: o.x, y: o.y - 0.8, z: o.z, title: `${PARTS[o.id].name} ${this.run.parts[o.id] + 1}`, text: PARTS[o.id].note(this.run.parts[o.id]) })));
        const got = this.offer.find(o => o.hold > 0.4);
        if (!got && this.offer.length) return;
        if (got) {
            this.run.parts[got.id]++;
            for (const o of this.offer) this.flash(o.x, o.y, o.z, o === got ? 60 : 14, o === got ? WHITE : BLUE, o === got ? 6 : 3);
            g.tone(523, 0.25); setTimeout(() => g.tone(784, 0.4), 90);
        }
        const grew = this.refit(g, got?.id === 'armour');
        this.hull = Math.min(this.maxHull, this.hull + this.maxHull * 0.12);
        g.tags([]);
        this.run.level++;
        if (this.run.level % 5 === 1) { this.check = copy(this.run); this.falls = 0; }
        this.save(g);
        this.level(g, grew);
    },

    // ------------------------------------------------------------------ one frame
    step(g, dt) {
        this.time += dt; this.slow = Math.max(0, this.slow - dt);
        if (this.slow) dt *= 0.35;                  // a moment of slow motion for the big ones
        this.fly(g, dt);
        if (g.tap() && g.running) this.overdrive(g);
        if (g.running) {
            this.phaseT += dt; this.hurtT += dt; this.inv -= dt; this.over -= dt; this.evolveT += dt;
            if ((this.comboT -= dt) < 0) this.combo = 0;
            if (this.hurtT > 3.2 && !this.dead) this.shield = Math.min(this.maxShield, this.shield + this.maxShield * (0.07 + this.run.parts.shield * 0.008) * dt);
            for (const q of this.queue) if ((q.t -= dt) <= 0) { q.done = true; q.run(); }
            this.queue = this.queue.filter(q => !q.done);
            if (this.phase === 'intro' && this.phaseT > 1.1) this.phase = 'fight';
            this.move(g, dt); this.shoot(g, dt); this.hits(g, dt);
            if (this.phase === 'fight' && this.more > 0 && this.foes.length < 3) { this.more--; this.muster(g, pick([1, 2, 3, 4, 6, 8])); g.say(this.more ? 'More of them' : 'Last wave'); }
            if (this.phase === 'fight' && !this.foes.length && !(this.motion === 'rocks' && this.left > 0) && (!this.boss || this.boss.dead)) {
                this.phase = 'clear'; this.phaseT = 0;
                for (const b of this.bolts) this.flash(b.x, b.y, b.z, 2, PINK, 2);
                this.bolts = []; this.beams = []; this.queue = []; this.add(g, 50 + this.L * 10);
            }
            if (this.phase === 'clear' && this.phaseT > 1) {
                if (this.L >= LEVELS) { g.store.set('colossus', ''); g.end('You beat all 100 levels'); }
                else { this.phase = 'offer'; this.phaseT = 0; this.offers(g); if (this.L < 4) g.say('Fly into one to attach it', 2600); }
            }
            if (this.phase === 'offer') this.choose(g, dt);
            if (this.phase === 'dead' && this.phaseT > 1.3) {
                const { score } = this.run, at = this.L;
                this.run = copy(this.check); this.falls++; this.save(g);
                g.end(`Shot down on level ${at}`, `You scored ${score.toLocaleString('en-US')}. You go again from level ${this.run.level}.`, 'Go again');
            }
        }
        g.meters(this.hull / this.maxHull, this.shield / this.maxShield, this.over > 0 ? this.over / this.overLen : this.power, this.boss && !this.boss.dead ? this.bossLeft() : -1);
        this.paint(g, dt);
    },
    bossLeft() { let hp = Math.max(this.boss.hp, 0); for (const e of this.foes) if (e.gun !== undefined) hp += e.hp; return Math.min(1, hp * 0.6 / this.boss.max); },

    fly(g, dt) {
        const { X, Y, tall } = g.arena, { low } = this, p = g.pointer, axis = g.axis();
        const top = 8.5 + this.run.parts.thruster * 1.5 - sum(this.run.parts) * 0.035;      // every attachment weighs a little
        if (!g.running) { this.tx = tall ? Math.sin(this.time * 0.5) * X * 0.25 : X * 0.75 + Math.sin(this.time * 0.5) * 0.3; this.ty = low + 1 + Math.sin(this.time * 0.8) * 0.2; }        // beside the card
        else if (axis.x || axis.z) { g.useKeys(); this.tx = clamp(this.x + axis.x * 1.6, -X, X); this.ty = clamp(this.y - axis.z * 1.6, low, Y); }
        else if (p.on && p.touch) {                 // the ship moves as far as the finger does, so the finger need not cover it
            if (this.grab?.id !== p.id) this.grab = { id: p.id, u: p.u, v: p.v, x: this.tx, y: this.ty };
            const q = this.grab, x = q.x + (p.u - q.u) * X * 1.5, y = q.y + (p.v - q.v) * Y * 0.95;
            this.tx = clamp(x, -X, X); this.ty = clamp(y, low, Y);
            if (x !== this.tx) { q.x = this.tx; q.u = p.u; }
            if (y !== this.ty) { q.y = this.ty; q.v = p.v; }
        } else if (p.on) { this.tx = clamp(p.u * X * 1.25, -X, X); this.ty = clamp(low + (p.v + 0.75) / 1.45 * (Y - low), low, Y); }
        else if (g.keyed) { this.tx = this.x; this.ty = this.y; }
        let vx = (this.tx - this.x) * 11, vy = (this.ty - this.y) * 11;
        const v = Math.hypot(vx, vy); if (v > top) { vx *= top / v; vy *= top / v; }
        this.vx += (vx - this.vx) * ease(16, dt); this.vy += (vy - this.vy) * ease(16, dt);
        if (!this.dead) { this.x += this.vx * dt; this.y = Math.max(Math.min(low, this.y + 2 * dt), this.y + this.vy * dt); }
        const pace = (this.phase === 'offer' ? 11 : 15 + this.L * 0.06 + this.run.parts.thruster * 0.5) * (this.over > 0 ? 1.7 : 1);
        this.speed += (pace - this.speed) * ease(2, dt); this.dist = (this.dist + this.speed * dt) % 72;       // 72 is a whole number of grid squares
        g.scroll(this.dist + 0.001, this.speed);
        // the camera sits behind and a little above, further back as the ship grows
        const back = (tall ? 9.8 : 6.4) + this.form * (tall ? 0.4 : 0.36), shake = this.hurtT < 0.3 ? (0.3 - this.hurtT) * 0.5 : 0;
        const follow = this.phase === 'offer' ? 0.12 : 0.4;        // hold still while there is something to choose
        g.cam = { x: this.x * follow + rand(-shake, shake), y: 1.5 + this.y * 0.62 + this.form * 0.09 + rand(-shake, shake), z: back, lx: this.x * follow * 1.25, ly: 2.3 + this.y * 0.42 + this.form * 0.16, look: -16 };
    },

    move(g, dt) {
        const { X, Y, tall } = g.arena, { L, boss } = this, fight = this.phase === 'fight', few = this.foes.length < 5 ? 1.6 : 1;
        // the formation goes side to side and comes a step closer at every turn, like the old machines
        this.fz += (this.want - this.fz) * ease(1.5, dt);
        if (fight) {
            this.want += (0.22 + L * 0.004) * dt * few;
            this.fx += this.dir * (1.5 + L * 0.022) * few * dt;
            if (Math.abs(this.fx) > (tall ? 1.6 : 4.2)) { this.dir = -Math.sign(this.fx); this.fx = -this.dir * (tall ? 1.6 : 4.2); this.want += 1.1; }
            if (this.want > -4) { this.want = -22; this.fz = -64; }          // they went past: round again
        }
        if (this.motion === 'rocks' && fight && this.left > 0 && (this.rockT -= dt) <= 0) {
            this.rockT = Math.max(0.2, 0.62 - L * 0.004); this.left--;
            const aimed = Math.random() < 0.4, x = aimed ? this.x + rand(-0.5, 0.5) : rand(-1, 1) * X * 1.25, y = aimed ? this.y : rand(0.6, Y + 0.6);
            this.spawn('rock', { mode: 'rock', rock: Math.random() * 3 | 0, hp: rand(1, 2.4), z: -62, sx: x, sy: y, r: rand(0.8, 1.5), vz: rand(17, 22) + L * 0.12 });
        }
        if (boss && !boss.dead) {
            boss.t += dt; boss.spin += dt * (boss.open ? 1.4 : 0.6); boss.hit *= Math.exp(-8 * dt);
            boss.z += (-21 - boss.z) * ease(1.6, dt); boss.x = Math.sin(boss.t * 0.5) * X * 0.75; boss.y = 6.4 + Math.sin(boss.t * 0.77) * 1.1;
            if (!boss.open && !this.foes.some(e => e.gun !== undefined)) { boss.open = true; boss.moveT = 1.4; g.say('Its core is open'); this.wave(boss.x, boss.z, 1.2); }
            if (fight && (boss.moveT -= dt) <= 0) { this.attack(g, boss, boss.moves[++boss.n % boss.moves.length]); boss.moveT = (boss.open ? 1.35 : 2.2) - L * 0.004; }
        }
        const front = [];
        for (const e of this.foes) {
            const ox = e.x, oy = e.y; e.t += dt; e.hit *= Math.exp(-9 * dt); e.ward = 0;
            if (e.mode === 'rock') { e.z += e.vz * dt; if (e.z > 4) e.gone = true; }
            else if (e.mode === 'dive') {           // swoop at where you are, then out past the camera
                e.k2 += dt * (0.5 + L * 0.0025);
                const u = clamp(e.k2, 0, 1), f = e.from, arc = Math.sin(u * Math.PI) * (1 - u);
                if (u < 0.55 || e.ax === undefined) { e.ax = this.x; e.ay = this.y; }
                e.z = f.z + (7 - f.z) * u * u; e.x = f.x + (e.ax - f.x) * u + arc * (f.x > 0 ? 3 : -3); e.y = f.y + (e.ay - f.y) * u + arc * 2;
                if (u >= 1) {
                    if (!e.loose) { e.mode = 'slot'; e.back = 0; }
                    else if (++e.passes > 2) e.gone = true;
                    else { e.from = { x: rand(-X, X) * 1.5, y: rand(2, 7), z: -62 }; e.k2 = 0; }
                }
            }
            else if (e.gun !== undefined) { const r = boss.r * 1.75, a = e.gun + boss.t * 0.45; e.x = boss.x + Math.sin(a) * r * (tall ? 0.8 : 1.15); e.y = Math.max(0.9, boss.y + Math.cos(a) * r * 0.8); e.z = boss.z + 1.2; }
            else if (e.way === 'stream') {
                if (fight) e.u += dt * (0.1 + L * 0.0005) * few;
                const u = e.u - Math.floor(Math.max(e.u, 0)), a = u * 9 + this.time * 0.2;
                e.z = e.u < 0 ? -70 : -62 + u * 70; e.x = e.lane * (Math.sin(a) * X * 1.1 + (1 - u) * (tall ? 2 : 5)); e.y = 1.8 + (1 - u) * 4 + Math.cos(a * 0.8) * 2;
            } else {
                let x = e.sx + this.fx, y = e.sy + Math.sin(this.time * 1.3 + e.sx) * 0.25;
                if (e.way === 'ring') { const a = e.a + this.time * (0.35 + L * 0.003) * e.w; x = Math.sin(a) * e.rr * (tall ? 1 : 1.35) + this.fx * 0.6; y = this.mid + Math.cos(a) * e.rr; }
                e.back = Math.min((e.back ?? 1) + dt * 0.6, 1);
                e.x = x; e.y = Math.max(y, 0.8); e.z = -66 + (this.fz + e.zz + 66) * e.back;
            }
            if (dt) { e.vx = clamp((e.x - ox) / dt, -20, 20); e.vy = clamp((e.y - oy) / dt, -20, 20); }
            if (e.z > -56 && e.z < -7 && e.k.fire !== 'none') front.push(e);
            if (Math.abs(e.z) < 1 && !e.gone && !this.dead && Math.hypot(e.x - this.x, e.y - this.y) < e.r * 0.8 + 0.35) { this.hurt(g, this.harm * 1.7); this.damage(g, e, e.kind === 'rock' ? e.max : e.max * 0.5); }
        }
        for (const w of this.foes) if (w.k.wards) for (const e of this.foes) if (!e.k.wards && Math.hypot(e.x - w.x, e.y - w.y, e.z - w.z) < w.k.wards) e.ward = 1;
        this.foes = this.foes.filter(e => !e.gone);
        if (!fight || !front.length) return;
        if ((this.fireT -= dt * this.rate * (boss ? 0.6 : few)) <= 0) { this.fireT = rand(0.6, 1.4); const e = pick(front); this.attack(g, e, e.k.fire); }
        if (this.motion !== 'stream' && Math.random() < dt * (0.1 + L * 0.004)) { const e = pick(front); if (e.k.dives && e.mode === 'slot' && e.gun === undefined) Object.assign(e, { mode: 'dive', k2: 0, ax: undefined, from: { x: e.x, y: e.y, z: e.z } }); }
    },

    // ------------------------------------------------------------------ your weapons
    target(reach, skip = []) {                      // the enemy closest to the line of fire
        let best = null;
        const see = e => {
            if (e.z > -3 || e.z < -60 || skip.includes(e)) return;
            const k = -e.z / 26, d = Math.hypot(e.x - this.ax * k - this.x * (1 - k), e.y - this.ay * k - this.y * (1 - k)) - e.r;
            if (d < reach) { reach = d; best = e; }
        };
        this.foes.forEach(see);
        if (this.boss?.open && !this.boss.dead) see(this.boss);
        return best;
    },
    fire(x, y, z, t, v, dmg, kind = 0) {
        if (this.shots.length > 420) return;
        const T = t ? Math.max((z - t.z) / v, 0.02) : 26 / v, gx = t ? t.x + (t.vx || 0) * T : this.ax + (x - this.x) * 0.4, gy = t ? t.y + (t.vy || 0) * T : this.ay + (y - this.y) * 0.4;
        this.shots.push({ x, y, z, vx: (gx - x) / T, vy: (gy - y) / T, vz: -v, t, dmg, kind, life: 1.6 });
    },
    droneAt(i) {
        const a = i / Math.min(this.run.parts.drone, 6) * TAU + this.time * 1.1, r = (1.5 + this.form * 0.28) * (this.size + 0.2);
        return [this.x + Math.sin(a) * r, Math.max(0.4, this.y + Math.cos(a) * r * 0.6), -0.6 + Math.sin(a * 2) * 0.3];
    },
    shoot(g, dt) {
        const n = this.run.parts, { tall } = g.arena, hot = this.over > 0 ? 1.9 : 1, s = this.size;
        this.ax = this.x * (tall ? 2.3 : 2.1); this.ay = 3.2 + (this.y - this.low) * (tall ? 1.7 : 1.9);       // where the guns point, 26 ahead: up, so the ship is not in the way
        this.mark = this.target(tall ? 3.2 : 4);
        this.lanceOn -= dt;
        if (this.dead || this.phase !== 'fight' && (this.phase !== 'intro' || this.phaseT < 0.5)) { this.lanceOn = 0; return; }
        if ((this.gunT -= dt * hot) <= 0) {
            this.gunT = 0.2; this.recoil = 1;
            const dmg = 10 * (1 + Math.max(n.cannon - 7, 0) * 0.14) * (1 + this.form * 0.05);
            for (let i = 0; i < 1 + Math.min(n.cannon, 7); i++) { const [x, y] = barrel(i, this.form); this.fire(this.x + x * s, this.y + y * s, -1, this.mark, 62, dmg); }
        }
        if (n.spread && (this.sideT -= dt * hot) <= 0) {
            this.sideT = 0.34; const used = [this.mark];
            for (let i = 0; i < Math.ceil(n.spread / 2) * 2; i++) { const t = this.target(7, used) || this.mark; used.push(t); this.fire(this.x + (i % 2 ? 1 : -1) * (1 + i * 0.1) * s, this.y, -0.4, t, 50, 7 * (1 + n.spread * 0.13), 1); }
        }
        if (n.missile && (this.missileT -= dt * hot) <= 0) {
            this.missileT = 1.7;
            const by = this.foes.filter(e => e.z > -58 && e.z < -4).sort((p, q) => q.hp - p.hp); if (this.boss?.open && !this.boss.dead) by.unshift(this.boss);
            if (by.length) for (let i = 0; i < Math.min(n.missile, 8); i++) { const side = i % 2 ? 1 : -1; this.shots.push({ x: this.x + side * 0.5 * s, y: this.y + 0.8 * s, z: 0, vx: side * rand(3, 8), vy: rand(4, 9), vz: -10, t: by[i % Math.min(by.length, 5)], dmg: 24 * (1 + n.missile * 0.11), kind: 2, life: 2.6 }); }
        }
        if (n.drone && (this.droneT -= dt * hot) <= 0) {
            this.droneT = 0.42;
            for (let i = 0; i < Math.min(n.drone, 6); i++) this.fire(...this.droneAt(i), this.target(9, i ? [this.mark] : []) || this.mark, 55, 8 * (1 + n.drone * 0.12), 1);
        }
        if (n.laser) {
            if ((this.lanceT -= dt * (this.over > 0 ? 1.4 : 1)) <= 0) { this.lanceOn = 0.55 + n.laser * 0.09; this.lanceT = 4.6 + this.lanceOn; this.lx = undefined; g.tone(140, this.lanceOn, 'square'); }
            if (this.lanceOn <= 0) return;
            const m = this.mark, k = m ? -m.z / 26 : 1, wx = ((m ? m.x : this.ax) - this.x) / k, wy = ((m ? m.y : this.ay) - this.y) / k;
            this.lx = (this.lx ?? wx) + (wx - (this.lx ?? wx)) * ease(9, dt); this.ly = (this.ly ?? wy) + (wy - (this.ly ?? wy)) * ease(9, dt);
            const wide = 0.5 + n.laser * 0.06, dmg = 70 * n.laser * (1 + n.laser * 0.06) * dt, hit = e => e.z < -2 && Math.hypot(this.x + this.lx * -e.z / 26 - e.x, this.y + this.ly * -e.z / 26 - e.y) < wide + e.r;
            for (const e of [...this.foes]) if (hit(e)) this.damage(g, e, dmg);
            if (this.boss?.open && hit(this.boss)) this.harmBoss(g, dmg);
        }
    },

    hits(g, dt) {
        const boss = this.boss;
        for (const s of this.shots) {
            if ((s.life -= dt) < 0 || s.z < -62) { s.gone = true; continue; }
            if (s.kind === 2) {                     // missiles turn towards their target
                if (!s.t || s.t.gone || s.t.dead) s.t = this.target(30);
                if (s.t) { const dx = s.t.x - s.x, dy = s.t.y - s.y, dz = s.t.z - s.z, d = 34 / (Math.hypot(dx, dy, dz) || 1), k = ease(5, dt); s.vx += (dx * d - s.vx) * k; s.vy += (dy * d - s.vy) * k; s.vz += (dz * d - s.vz) * k; }
                if (Math.random() < 0.7) this.spark(s.x, s.y, s.z, rand(-0.4, 0.4), rand(-0.4, 0.4), 2, ICE, 0.35);
            }
            const before = s.z; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
            const far = Math.min(before, s.z), close = Math.max(before, s.z);
            for (const e of this.foes) if (!e.gone && e.z < close + e.r * 0.6 && e.z > far - e.r * 0.6 && Math.hypot(e.x - s.x, e.y - s.y) < e.r + 0.22) { this.flash(s.x, s.y, e.z + 0.4, 3, WHITE, 5); this.damage(g, e, s.dmg); s.gone = true; break; }
            if (!s.gone && boss && !boss.dead && s.z < boss.z + 1 && Math.hypot(boss.x - s.x, boss.y - s.y) < boss.r) { this.flash(s.x, s.y, boss.z + 1, 3, boss.open ? WHITE : BLUE, 6); this.harmBoss(g, s.dmg); s.gone = true; }
        }
        this.shots = this.shots.filter(s => !s.gone); this.foes = this.foes.filter(e => !e.gone);
        const core = 0.3 + this.form * 0.015;
        for (const b of this.bolts) {
            const before = b.z; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
            if (before < 0 && b.z >= 0 && !this.dead) {
                const d = Math.hypot(b.x - this.x, b.y - this.y);
                if (d < core + b.r) { this.hurt(g, this.harm); b.gone = true; }
                else if (d < 1) { this.charge(0.01); this.add(g, 1); }       // a near miss charges overdrive
            }
            if (b.z > 6) b.gone = true;
        }
        this.bolts = this.bolts.filter(b => !b.gone);
        for (const b of this.beams) { b.t += dt; if (b.e.gone || b.e.dead) b.t = 9; if (b.t > 0 && b.t < b.len && Math.hypot(b.tx - this.x, b.ty - this.y) < 0.62) this.hurt(g, this.harm * 1.5); }
        this.beams = this.beams.filter(b => b.t < b.len);
        for (const b of this.bonus) {
            const k = ease(b.z > -14 ? 5 : 0.4, dt); b.z = Math.min(b.z + 17 * dt, 0); b.x += (this.x - b.x) * k; b.y += (this.y - b.y) * k;
            if (b.z < -1 || this.dead || Math.hypot(b.x - this.x, b.y - this.y) > 1.2) continue;
            b.gone = true; g.tone(660, 0.2); this.flash(b.x, b.y, 0, 20, WHITE, 4);
            if (b.kind === 'repair') { this.hull = Math.min(this.maxHull, this.hull + this.maxHull * 0.16); g.say('Repaired'); } else { this.power = 1; g.say('Overdrive ready'); }
        }
        this.bonus = this.bonus.filter(b => !b.gone);
    },

    // ------------------------------------------------------------------ drawing
    poseOf({ at, motion: m }) {
        const t = this.time, side = m?.side || 1;
        let [x, y, z] = at, yaw = 0, pitch = 0, roll = 0;
        if (m) {
            const k = m.kind;
            if (k === 'leg') { pitch = 0.45 + Math.sin(t * 2 + side) * 0.07 + clamp(-this.vy * 0.04, -0.3, 0.3); roll = side * 0.2 + clamp(-this.vx * 0.03, -0.3, 0.3); }
            else if (k === 'arm') { pitch = Math.sin(t * 1.7 + (m.lag || 0) + side) * 0.07; roll = side * 0.12; yaw = -side * 0.1; }
            else if (k === 'wing') roll = side * (Math.sin(t * 2.4 - (m.lag || 0)) * m.amp + clamp(this.vy * 0.03, -0.25, 0.25));
            else if (k === 'head') { yaw = clamp(-this.vx * 0.05, -0.5, 0.5); pitch = 0.05; }
            else if (k === 'spin') roll = t * m.rate;
            else if (k === 'recoil') z += this.recoil * 0.16;
            else if (k === 'tail') { const q = this.tail[m.i]; x = q.x; y = -0.75 - m.i * 0.2 + q.y; z = 0.4 + m.i * 0.16; roll = (this.tail[Math.max(m.i - 1, 0)].x - q.x) * -2; pitch = -0.5; }
        }
        const grow = this.evolveT < 0.8 ? 1 + Math.sin(this.evolveT / 0.8 * Math.PI) * 0.35 : 1;
        const whole = pose(this.x, this.y, 0, clamp(-this.vx * 0.03, -0.3, 0.3), (this.form > 2 ? -0.22 : 0) + clamp(this.vy * 0.035, -0.3, 0.3), clamp(-this.vx * 0.055, -0.6, 0.6), this.size * grow);
        return within(whole, pose(x, y, z, yaw, pitch, roll));
    },
    paint(g, dt) {
        eye.y = 0.3; eye.z = 0.95;                  // seen from behind and a little above
        const t = this.time, big = g.small ? 1.5 : 1, flow = t * 0.25;
        // the ground: peaks at the sides, shock waves, a light under the ship
        this.peaks.forEach((p, i) => { p.z += this.speed * dt; if (p.z > 8) { p.z -= 68.2; this.peak(g, p); } g.bump(i, p.x, p.z, p.h * clamp((p.z + 60) / 14, 0.001, 1), 1.3); });
        this.waves.forEach((w, i) => { w.t += dt; w.z += this.speed * dt * 0.6; g.hoop(40 + i, w.x, w.z, 0.4 + w.t * 9, w.h * Math.exp(-w.t * 3)); });
        this.waves = this.waves.filter(w => w.t < 1.4);
        if (!this.dead) g.glow(50, this.x, 0, 0.9);
        for (const s of this.streaks) {             // speed
            s.z += this.speed * 2.2 * dt; if (s.z > 8) { s.z = FAR; s.x = this.x + rand(-14, 14); s.y = rand(0.2, 9); }
            if (Math.hypot(s.x - this.x, s.y - this.y) > 1.8) for (let i = 0; i < 4; i++) dot(s.x, s.y, s.z - i * (this.over > 0 ? 0.55 : 0.22), BLUE, 0.35 - i * 0.07, 0.03 * big);
        }
        this.paintShots(big, t, g.arena.tall ? 0.6 : 1);
        if (!this.dead) this.paintShip(g, dt, big, flow);
        this.paintFoes(g, big, flow);
        for (const o of this.offer) {
            const s = 1 + o.hold * 0.5, near = clamp((o.z + 34) / 10, 0.2, 1);
            draw(CRATE, pose(o.x, o.y, o.z, 0, 0, t * 0.6, s), o.hold ? WHITE : BLUE, (0.8 + o.hold) * near, 0.045 * big, flow);
            draw(ICONS[o.id], pose(o.x, o.y, o.z, Math.sin(t * 1.6) * 0.5, 0, 0, 1.15 * s), WHITE, 0.85 * near, 0.042 * big, flow);
        }
        for (const b of this.bonus) draw(BONUS[b.kind], pose(b.x, b.y, b.z, t * 3, 0, 0, 1.4), WHITE, 1, 0.06 * big, flow);
        for (const s of this.sparks) {              // last, so these give way when there is too much to draw
            s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += (s.vz + 2) * dt; s.vx *= 1 - 1.4 * dt; s.vy = (s.vy - 2.5 * dt) * (1 - 1.2 * dt);
            if (s.y < 0.05) { s.y = 0.05; s.vy *= -0.5; }
            dot(s.x, s.y, s.z, s.c, Math.min(1, s.t / s.life * 1.5), (s.z > -5 ? 0.045 : 0.08) * big);
        }
        this.sparks = this.sparks.filter(s => s.t > 0);
    },
    paintShots(big, t, dim) {
        const ring = (x, y, z, r, n, c, b, size, turn = 0) => { for (let i = 0; i < n; i++) dot(x + Math.sin(i / n * TAU + turn) * r, y + Math.cos(i / n * TAU + turn) * r, z, c, b, size); };
        for (const b of this.bolts) {
            dot(b.x, b.y, b.z, WHITE, 1.1, 0.2 * big); dot(b.x, b.y, b.z, PINK, 0.8, 0.46);
            ring(b.x, b.y, b.z, 0.22 + Math.sin(t * 22 + b.x) * 0.05, 7, PINK, 0.95, 0.06 * big, t * 6);
            for (let i = 1; i < 5; i++) dot(b.x - b.vx * i * 0.018, b.y - b.vy * i * 0.018, b.z - b.vz * i * 0.018, VIOLET, 0.8 - i * 0.15, 0.08 * big);
            const eta = -b.z / b.vz, hx = b.x + b.vx * eta, hy = b.y + b.vy * eta;      // a closing ring where it will pass: the cue for dodging
            if (eta > 0 && eta < 0.75 && Math.hypot(hx - this.x, hy - this.y) < 2.2) ring(hx, hy, 0, 0.22 + eta * 0.9, 14, PINK, 0.55 * (1 - eta / 0.75), 0.035 * big);
        }
        for (const b of this.beams) {
            const live = b.t > 0, e = b.e, reach = 1 + 5 / Math.max(-e.z, 4), j = () => live ? rand(-0.2, 0.2) : 0;
            for (let i = 0; i < 110; i++) { const u = (i / 110 + t * 0.03) % 1 * reach; dot(e.x + (b.tx - e.x) * u + j(), e.y + (b.ty - e.y) * u + j(), e.z * (1 - u), live ? WHITE : PINK, (live ? 1.1 : clamp(0.6 * (1 + b.t), 0, 0.6)) * (u > 1 ? 0.3 : 1), live ? 0.11 : 0.05 * big); }
            if (!live) ring(b.tx, b.ty, 0, 0.62, 22, PINK, 0.7, 0.04 * big, t * 3);
        }
        for (const s of this.shots) for (let i = 0, n = s.kind === 2 ? 3 : 5; i < n; i++) dot(s.x - s.vx * i * 0.007, s.y - s.vy * i * 0.007, s.z - s.vz * i * 0.007, i ? ICE : WHITE, ((s.kind === 1 ? 0.9 : 1.4) - i * 0.17) * dim, (s.kind ? 0.08 : 0.12) * big);
        if (this.lanceOn > 0 && this.lx !== undefined) {
            const w = 0.14 + this.run.parts.laser * 0.025;
            for (let i = 0; i < 420; i++) { const z = -1 - Math.pow((i + Math.random()) / 420, 1.6) * 58, a = i * 2.4 + t * 20, k = -z / 26; dot(this.x + this.lx * k + Math.sin(a) * w, this.y - 0.4 * this.size * Math.max(1 - k * 2, 0) + this.ly * k + Math.cos(a) * w, z, i % 3 ? ICE : WHITE, 0.9 * dim, 0.09 * big); }
        }
    },
    paintShip(g, dt, big, flow) {
        const t = this.time, s = this.size, hot = this.over > 0, blink = this.inv > 0 && this.hurtT < 0.6 && Math.sin(t * 60) > 0 ? 0.35 : 1, glow = this.evolveT < 1 ? 2.5 - this.evolveT * 1.5 : 1;
        this.recoil *= Math.exp(-22 * dt);
        this.tail.forEach((q, i) => {
            const p = i ? this.tail[i - 1] : { x: 0, y: 0 }, k = ease(14 - i, dt);
            q.x += (p.x + Math.sin(t * 2.2 - i * 0.5) * 0.06 - this.vx * 0.012 - q.x) * k; q.y += (p.y - this.vy * 0.008 - q.y) * k;
        });
        for (const p of this.pieces) draw(p.shape, this.poseOf(p), hot ? WHITE : ICE, (0.75 + Math.max(this.form - 3, 0) * 0.09) * p.lit * blink * glow * (g.running || !g.arena.tall ? 1 : 0.4) * (g.arena.tall ? 0.42 : g.small ? 0.62 : 1), 0.032 * big, flow);
        for (let i = 0; i < Math.min(this.run.parts.drone, 6); i++) draw(DRONE, pose(...this.droneAt(i), 0, 0, t * 2 + i), ICE, 0.8, 0.034 * big, flow);
        const r = (1.05 + this.form * 0.2) * (s + 0.12), struck = Math.max(0, 1 - this.hurtT * 2.5), full = this.shield / this.maxShield;        // the shield ring is as long as the shield is full
        for (let i = 0; i < 90 * full; i++) { const a = i / 90 * TAU + t * 0.5, w = r * (1 + Math.cos(a * 6) * 0.03); dot(this.x + Math.sin(a) * w, this.y + Math.cos(a) * w, 0.1, struck ? WHITE : BLUE, 0.35 + struck * 1.2, 0.035 * big); }
        g.orb(0, this.x, this.y, 0.05, g.running || !g.arena.tall ? 0.11 + this.form * 0.022 + (hot ? 0.08 : 0) : 0.001);
        const mech = this.form > 2, len = (0.5 + this.run.parts.thruster * 0.07) * (hot ? 1.8 : 1);
        for (const [jx, jy] of mech ? [[-0.55, -1.75], [0.55, -1.75], [-0.18, 0.3], [0.18, 0.3]] : [[-0.16, 0], [0.16, 0]]) for (let i = 0; i < 26; i++) {
            const u = Math.random(), w = (1 - u) * 0.11 * s, foot = jy < -1;
            dot(this.x + jx * s + rand(-w, w), this.y + jy * s + rand(-w, w) - (foot ? u * len * 0.8 : 0), 0.6 * s + u * len * (foot ? 0.6 : 1), u < 0.3 ? WHITE : BLUE, 1 - u * 0.8, 0.05 * big);
        }
        if (!g.running || this.phase === 'offer' || this.phase === 'clear') return;
        // the sight, and a bracket round the target
        for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + t; dot(this.ax + Math.sin(a) * 0.5, this.ay + Math.cos(a) * 0.5, -26, ICE, 0.5, 0.1 * big); }
        const m = this.mark;
        if (m) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (let i = 0; i < 5; i++) { const R = m.r + 0.45, d = i * 0.13; dot(m.x + sx * (R - d), m.y + sy * R, m.z + 0.5, WHITE, 0.7, 0.09 * big); dot(m.x + sx * R, m.y + sy * (R - d), m.z + 0.5, WHITE, 0.7, 0.09 * big); }
    },
    paintFoes(g, big, flow) {
        const t = this.time, b = this.boss;
        for (const e of this.foes) {
            if (e.z < -63) continue;
            const k = e.k, rock = e.kind === 'rock', c = e.hit > 0.25 ? WHITE : rock ? BLUE : VIOLET, bright = (1.5 + e.hit * 1.2) * (g.arena.tall ? 0.7 : 1) * clamp((e.z + 63) / 12, 0, 1) * (e.z > -4 ? 0.5 : 1), size = (0.04 + clamp(-e.z - 6, 0, 24) * 0.0034) * big;
            const m = rock ? pose(e.x, e.y, e.z, e.t * 0.9, e.t * 1.3, 0, e.r) : pose(e.x, e.y, e.z, clamp(e.vx * 0.04, -0.6, 0.6), 0, clamp(-e.vx * 0.05, -0.7, 0.7) + (k.spin ? e.t * k.spin : 0), e.r / k.r);
            draw(k.shape || ROCKS[e.rock], m, c, bright, size, flow);
            if (k.right) { const f = Math.sin(e.t * 5) * 0.28; draw(k.right, within(m, pose(0, 0, 0, 0, 0, f)), c, bright, size); draw(k.left, within(m, pose(0, 0, 0, 0, 0, -f)), c, bright, size); }
            if (k.core) draw(k.core, m, PINK, bright * 1.3, size);
            if (e.ward) for (let i = 0; i < 18; i++) { const a = i / 18 * TAU - t; dot(e.x + Math.sin(a) * (e.r + 0.3), e.y + Math.cos(a) * (e.r + 0.3), e.z, BLUE, 0.8, size); }
        }
        if (!b || b.dead) return;
        const c = b.hit > 0.3 && b.open ? WHITE : VIOLET, bright = (1.2 + b.hit * (b.open ? 1 : 0.3)) * clamp((b.z + 68) / 20, 0, 1), size = 0.085 * big;
        if (b.shapes) {
            draw(b.shapes[0], pose(b.x, b.y, b.z, 0, 0, b.spin * 0.5), c, bright, size, flow);
            draw(b.shapes[1], pose(b.x, b.y, b.z, 0, 0, -b.spin * 0.8), c, bright, size, flow);
            draw(b.shapes[2], pose(b.x, b.y, b.z + 0.3, 0, 0, b.spin), b.open ? PINK : BLUE, bright * 1.2, size, flow);
            draw(b.shapes[3], pose(b.x, b.y, b.z, 0, 0, Math.sin(b.t) * 0.18), c, bright * 0.9, size);
        } else {
            const all = pose(b.x, b.y, b.z, Math.PI + Math.sin(b.t * 0.6) * 0.2, 0, Math.sin(b.t) * 0.1, 2.1);
            for (const { shape, at, motion: m } of b.pieces) {
                const i = m?.i || 0, roll = m?.kind === 'wing' ? (m.side || 1) * Math.sin(b.t * 2) * m.amp : m?.kind === 'spin' ? b.t * m.rate : 0;
                draw(shape, within(all, m?.kind === 'tail' ? pose(Math.sin(b.t * 2 - i * 0.5) * 0.1 * i, -0.75 - i * 0.2, 0.4 + i * 0.16) : pose(...at, 0, m?.kind === 'leg' ? 0.4 : 0, roll)), c, bright * 0.8, 0.07 * big, flow);
            }
        }
        g.orb(12, b.x, b.y, b.z + 1, b.open ? 1.1 + b.hit * 0.3 : 0.5);
        g.bump(52, b.x, b.z, -1.6, 4);              // it weighs on the ground
    },
};
