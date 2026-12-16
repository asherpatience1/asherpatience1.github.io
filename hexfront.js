// Hexfront: an auto-battler against seven rivals. Buy units, place them, watch them fight; last one standing wins.
// The rules are in hexwar.js, the characters in cast.js, the sounds in sounds.js. This file is the table: drawing, dragging, the shop.
import { dot, draw, eye, pose } from './ink.js';
import * as War from './hexwar.js';
import * as Cast from './cast.js';
import { arena } from './arena.js';
import { play } from './sounds.js';
import { tiles, benchAt } from './figures.js';

const { UNITS, TRAITS, BOARD, BENCH } = War;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2, ORDINAL = ['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
const ICE = [0.62, 0.78, 1], WHITE = [0.95, 0.97, 1], BLUE = [0.3, 0.46, 1], VIOLET = [0.66, 0.42, 1], PINK = [1, 0.5, 0.95], GOLD = [1, 0.78, 0.35];
const GROW = [0, 0.76, 1.0, 1.3];                 // how big one, two and three stars stand
const ICONS = 'e c l p h g ee ce ep el cc cp cl pp lp ll ch eh hh hl hp gh cg eg gg gl gp gold orb gem'.split(' ');
const STAR_INK = ['', '#c9a27c', '#dfe6f5', '#ffd35c'];
const stars = n => '★'.repeat(n);
const $ = s => document.querySelector(s);
const iconAt = k => { const i = ICONS.indexOf(k); return [i % 6, i / 6 | 0]; };
const icon = (k, cls = '') => { const [x, y] = iconAt(k); return `<i class="icon ${cls}" style="background-position:${x * 20}% ${y * 25}%"></i>`; };
const FACES = Object.fromEntries('You:gale Vesper:shade Orin:mountain Kestrel:squall Juno:breeze Maddox:cinder Sable:rift Tamsin:lagoon Rook:obelisk Ilya:hollow Wren:stinger Corvin:harpoon Nyx:singular Bram:geode Zephyr:static'.split(' ').map(s => s.split(':')));
const SIGN = { ring: '<circle cx="8" cy="8" r="5.2"/><circle cx="8" cy="2.8" r="1.6" fill="currentColor"/><circle cx="12.6" cy="10.6" r="1.6" fill="currentColor"/><circle cx="3.4" cy="10.6" r="1.6" fill="currentColor"/>', mobs: '<path d="M3 4l2.4 2.2M13 4l-2.4 2.2M3.4 8.2a4.6 4.6 0 0 0 9.2 0c0-2.400-2-3.600-4.600-3.600s-4.600 1.200-4.600 3.600zM6.200 8.200v.8M9.800 8.200v.8M6.400 11.200l1.600-.8 1.600.8"/>', war: '<path d="M3 3l8.500 8.500M13 3l-8.500 8.500M9.800 12.800l3-3M6.200 12.800l-3-3"/>' };
const sign = kind => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">${SIGN[kind]}</svg>`;

export const hexfront = {
    name: 'Hexfront',
    help: {
        mouse: 'Buy units, drag them onto your half of the board and press Fight. Three of a kind make a stronger one, shared traits help the whole team, and two item parts on one unit become a finished item. Click anyone to see their stats. Scroll to zoom, drag the ground to look around.',
        touch: 'Buy units, drag them onto your half of the board and press Fight. Three of a kind make a stronger one, shared traits help the team, and two item parts on one unit become a finished item. Tap anyone to see their stats. Pinch to zoom, drag the ground to look around.',
    },
    keys: '',
    table: true,                                    // has its own controls
    arena: () => ({ hx: 4.15, hz: 3.75, cz: 0 }),

    // ------------------------------------------------------------------ progress
    load(g) { try { const w = JSON.parse(g.store.get('hexfront')); if (w?.v === 2) return w; } catch { /* nothing saved */ } return null; },
    save(g) { if (this.phase === 'plan' || this.phase === 'ring') g.store.set('hexfront', JSON.stringify(this.w)); },
    rank: g => clamp(+g.store.get('hexfront-rank') || 0, 0, War.RANKS.length - 1),
    card(g) { Cast.ready(); const w = this.load(g); return w?.round > 1 ? { text: `Stage ${War.stageOf(w.round).join('-')}, ${w.players[0].hp} health left, ${War.RANKS[w.rank]} lobby.`, go: 'Continue', alt: 'Start a new game' } : { text: `${War.RANKS[this.rank(g)]} lobby.`, go: 'Start' }; },
    badge(g) { const w = this.load(g); return w?.round > 1 ? `Stage ${War.stageOf(w.round).join('-')}` : g.store.get('hexfront-rank') ? War.RANKS[this.rank(g)] : ''; },

    start(g, fresh) {
        Cast.ready();
        const saved = !fresh && this.load(g);
        this.w = saved || War.lobby(this.rank(g)); this.me = this.w.players[0];
        Object.assign(this, { phase: 'plan', fight: null, ring: null, sparks: [], waves: [], bolts: [], numbers: [], orbs: [], fallen: [], drag: null, pan: null, hover: null, pinned: null, scout: -1, fast: this.fast || 1, pops: new Map(), since: 0, hold: 0, note: '', tile: tiles(g.small ? 1.5 : 1), shown: {}, zoom: 1, px: 0, pz: 0, fingers: new Map() });
        this.build(g);
        if (!saved) War.nextRound(this.w);
        if (this.w.ring) this.circle(g); else this.ui(g);
        this.frame(g); this.save(g);
    },
    stop() { this.g.store.set('hexfront', ''); Cast.leave(); const el = $('#hex'); if (el) el.hidden = true; },
    sfx(name) { play(this.g.audio, name); },

    // ------------------------------------------------------------------ rounds
    plan(g) {
        Object.assign(this, { phase: 'plan', fight: null, ring: null, scout: -1, bolts: [], fallen: [], orbs: [], pinned: null });
        const pay = War.nextRound(this.w), total = pay.base + pay.interest + pay.streak + pay.win;
        if (this.w.ring) { this.note = ''; return this.circle(g); }
        this.frame(g);
        const kind = War.kindOf(this.w.round);
        g.say(kind === 'mobs' ? 'Monsters' : `Next: ${this.w.players[this.w.foe].name}`, 1800);
        this.note = pay.base ? `+${total} gold${pay.interest ? `, ${pay.interest} of it interest` : ''}` : ''; if (pay.base) this.sfx('coin');
        this.ui(g); this.save(g);
    },
    go(g) {                                         // the big button, or Space
        if (!g.running) return;
        if (this.phase === 'fight') { this.fast = this.fast === 1 ? 2.2 : 1; return this.ui(g); }
        if (this.phase !== 'plan' || this.w.augs) return;
        War.autoFill(this.me);
        if (!War.board(this.me).length) { g.say('Buy a unit first'); this.sfx('no'); return this.ui(g); }
        this.save(g);
        Object.assign(this, { drag: null, phase: 'fight', scout: -1, pinned: null, note: '', hold: 0.75 });
        this.fight = new War.Fight(War.board(this.me), War.enemyTeam(this.w), (kind, o) => this.event(g, kind, o), War.enemyGrow(this.w), War.fightAugs(this.w));
        this.sfx('start');
        this.ui(g);
    },
    settle(g) {                                     // the fight is over
        const out = War.endRound(this.w, this.fight);
        this.phase = 'after'; this.since = 0; this.wait = out.loot.length ? 2.9 : 2.1;
        g.say(out.won ? 'Victory' : `Defeat, ${out.hit} health lost`, 1900);
        this.sfx(out.won ? 'win' : 'lose'); if (!out.won) g.shake(0.5);
        out.loot.forEach((o, i) => this.orbs.push({ x: (i - (out.loot.length - 1) / 2) * 1.1 + rand(-0.2, 0.2), z: rand(-1.4, -0.4), t: -i * 0.16, o }));
        this.note = out.fell.length ? `${out.fell.join(' and ')} ${out.fell.length > 1 ? 'are' : 'is'} out` : '';
        this.ui(g);
    },
    finish(g) {
        const place = this.me.place, was = this.w.rank, rank = clamp(was + (place <= 4 ? 1 : place >= 7 ? -1 : 0), 0, War.RANKS.length - 1);
        g.store.set('hexfront', ''); g.store.set('hexfront-rank', rank);
        this.phase = 'done'; this.pinned = null; this.ui(g); this.sfx(place <= 4 ? 'level' : 'lose');
        const move = rank > was ? `You move up to ${War.RANKS[rank]}.` : rank < was ? `You drop to ${War.RANKS[rank]}.` : `You stay in ${War.RANKS[rank]}.`;
        g.end(place === 1 ? 'You won the lobby' : `You finished ${ORDINAL[place]}`, `You reached stage ${War.stageOf(this.w.round).join('-')} against seven rivals. ${move}`, 'Play again');
    },

    // ------------------------------------------------------------------ the carousel: units circle with an item each, the weakest players choose first
    circle(g) {
        this.phase = 'ring'; this.pinned = null; this.fight = null;
        const { turns } = this.w.ring, taken = this.w.ring.offers.some(o => o.who === 0);
        this.ring = { turn: 0, spin: 0, wait: 1.2, done: 0, pick: new Map(), walk: new Map(), mine: taken };
        g.say(turns.length === 1 ? 'Choose a unit and its item' : turns[0].includes(0) ? 'You choose first' : `You choose in turn ${turns.findIndex(t => t.includes(0)) + 1} of ${turns.length}`, 2600);
        this.ui(g); this.frame(g); this.save(g);
    },
    ringAt(k) { const a = k / 9 * TAU + this.ring.spin; return [Math.sin(a) * 2.35, Math.cos(a) * 2.35]; },
    homeAt(i) { const a = (i / 8) * TAU; return [Math.sin(a) * 3.5, Math.cos(a) * 3.5]; },
    claim(g, i, k) {                                // player i goes for offer k
        const r = this.ring; if (!War.take(this.w, i, k)) return false;
        r.walk.set(i, { k, t: 0 });
        if (i === 0) { r.mine = true; this.sfx('pick'); const o = this.w.ring.offers[k]; g.say(`${UNITS[o.id].name} with ${War.itemName(o.item)}`); this.me.units.forEach(u => { delete u.fresh; }); }
        this.save(g); return true;
    },
    circling(g, dt, t) {
        const r = this.ring, { offers, turns } = this.w.ring, mine = turns[r.turn]?.includes(0) && !r.mine;
        r.spin += dt * 0.34; r.wait -= dt;
        if (g.running && r.wait <= 0 && r.turn < turns.length) {
            let left = 0;
            for (const i of turns[r.turn]) {
                if (offers.some(o => o.who === i)) continue;
                left++; if (i === 0) continue;
                if (!r.pick.has(i)) r.pick.set(i, rand(0.5, turns.length === 1 ? 5 : 1.6));
                r.pick.set(i, r.pick.get(i) - dt); if (r.pick.get(i) <= 0) this.claim(g, i, War.wish(this.w, i));
            }
            if (!left) { r.turn++; r.wait = 0.5; if (turns[r.turn]?.includes(0)) { g.say('Your turn: choose one'); this.sfx('orb'); } this.ui(g); }
        }
        if (r.turn >= turns.length && (r.done += dt) > 1.1) return this.plan(g);
        // the platform and the players, who are slimes here
        offers.forEach((o, k) => {
            const [x, z] = this.ringAt(k), w = r.walk.get(o.who), gone = w ? clamp((w.t - 0.55) / 0.45, 0, 1) : 0; if (gone >= 1) return;
            const free = o.who < 0, hot = free && mine && this.over === k;
            this.body(g, { id: o.id, star: 1 }, x, w ? gone * 0.6 : 0, z, Math.sin(t * 0.6 + k) * 0.3, 0.98 * (hot ? 1.14 : 1), free ? BLUE : VIOLET, t, Cast.moves(o.id, t + k, { cheer: w ? 1 : 0 }), { gone, cast: hot ? 0.35 : 0, dim: mine || w ? 1 : 0.75 });
            if (gone < 0.5) this.tags.push({ z, draw: (c, s) => { const [X, Y] = g.screen(x, 1.22, z - 0.25), b = s * 0.3; this.chip(c, o.item, X - b / 2, Y - b, b); } });
        });
        this.w.players.forEach((p, i) => {
            if (p.hp <= 0) return;
            const w = r.walk.get(i), [hx, hz] = this.homeAt(i); let x = hx, z = hz, m = 0, gone = 0;
            if (w) { w.t += dt; const [ox, oz] = this.ringAt(w.k); m = smooth(w.t / 0.55); x += (ox * 1.15 - hx) * m; z += (oz * 1.15 - hz) * m; gone = clamp((w.t - 0.6) / 0.4, 0, 1); }
            const now = turns[r.turn]?.includes(i) && !w; if (gone >= 1) return;
            this.body(g, { id: 'mote', star: 1 }, x, 0, z, Math.atan2(-x, -z) * (w ? 1 : 0), 0.42, i ? VIOLET : WHITE, t, Cast.moves('mote', t + i, w ? { walk: (w.t * 2.4) % 1 } : { cheer: now ? 0.5 : 0 }), { gone, dim: now || w || !i ? 1 : 0.5 });
            this.tags.push({ z, draw: (c, s) => { const [X, Y] = g.screen(x, 0.62, z); this.text(c, p.name, X, Y, Math.max(11, s * 0.16), i ? now ? '#e0b5ff' : '#7f8db5' : '#fff'); } });
        });
    },

    // ------------------------------------------------------------------ the page around the board
    build(g) {
        let el = $('#hex'); this.g = g;
        if (!el) {
            el = document.createElement('div'); el.id = 'hex';
            el.innerHTML = '<canvas id="h-over"></canvas><div id="h-stage"></div><div id="h-side"><ul id="h-traits"></ul></div><div id="h-items"></div><ol id="h-rank"></ol><button type="button" id="h-view" data-act="view" hidden>Reset view</button>'
                + '<div id="h-pick" hidden></div><div id="h-info" hidden></div><div id="h-dock"><div id="h-bar"></div><div id="h-main"><div id="h-buy"></div><div id="h-shop"></div></div></div>';
            $('#game').insertBefore(el, $('#g-say'));
            this.icons = new Image(); this.icons.src = 'assets/cast/items.webp';
            let timer = 0, held = false;
            const at = e => e.target.closest('[data-act]'), read = (b, e) => { this.where = [e.clientX, e.clientY]; this.pinned = this.about(b); this.ui(this.g); };
            el.addEventListener('click', e => { const b = at(e); if (!b) return; b.blur(); if (held) { held = false; return; } this.where = [e.clientX, e.clientY]; this.act(this.g, b.dataset.act, b.dataset.n); });
            el.addEventListener('pointerdown', e => {
                held = false; clearTimeout(timer); const b = at(e); if (!b) return;
                if (b.dataset.act === 'item') return this.carry(e, +b.dataset.n);
                if (e.pointerType !== 'mouse') timer = setTimeout(() => { held = true; read(b, e); }, 320);
            });
            for (const k of ['pointerup', 'pointercancel']) el.addEventListener(k, () => clearTimeout(timer));
            el.addEventListener('contextmenu', e => { e.preventDefault(); const b = at(e); if (b && !held) read(b, e); });
            this.looking();
        }
        this.cv = $('#h-over'); this.c = this.cv.getContext('2d');
        el.hidden = false; this.shown = {};
    },
    carry(e, i) {                                   // an item is picked up from the page: its moves are passed on to the board
        if (!this.g.running || !this.me.items[i]) return;
        e.preventDefault(); this.where = [e.clientX, e.clientY];
        this.drag = { item: this.me.items[i], i, mine: true, moved: false, sx: e.clientX, sy: e.clientY, was: this.pinned };
        const cv = $('#c'), pass = q => { if (q.pointerId === e.pointerId) cv.dispatchEvent(new PointerEvent(q.type, { clientX: q.clientX, clientY: q.clientY, pointerId: q.pointerId, pointerType: q.pointerType, isPrimary: true })); if (q.type !== 'pointermove') for (const k of kinds) removeEventListener(k, pass); };
        const kinds = ['pointermove', 'pointerup', 'pointercancel']; for (const k of kinds) addEventListener(k, pass);
    },
    looking() {                                     // zoom and pan
        const cv = $('#c'), on = () => this.g?.cam && !$('#hex').hidden;
        cv.addEventListener('wheel', e => { if (!on()) return; e.preventDefault(); this.look(Math.exp(-e.deltaY * 0.0012), 0, 0); }, { passive: false });
        const f = () => [...this.fingers.values()], span = () => { const [a, b] = f(); return [Math.hypot(a[0] - b[0], a[1] - b[1]), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
        cv.addEventListener('pointerdown', e => { if (on() && e.pointerType === 'touch') { this.fingers.set(e.pointerId, [e.clientX, e.clientY]); if (this.fingers.size === 2) { this.drag = this.pan = null; this.pinch = span(); } } });
        cv.addEventListener('pointermove', e => { if (!this.fingers?.has(e.pointerId)) return; this.fingers.set(e.pointerId, [e.clientX, e.clientY]); if (this.fingers.size !== 2 || !on()) return; const n = span(), o = this.pinch; this.look(n[0] / Math.max(o[0], 1), n[1] - o[1], n[2] - o[2]); this.pinch = n; });
        for (const k of ['pointerup', 'pointercancel']) addEventListener(k, e => this.fingers?.delete(e.pointerId));
    },
    look(zoom, dx, dy) {
        this.zoom = clamp(this.zoom * zoom, 0.8, 3); const room = 1 + this.zoom * 1.6;
        this.px = clamp(this.px - dx / this.unit, -room, room); this.pz = clamp(this.pz - dy / this.unit / this.view[0], -room, room); this.aim(this.g);
        $('#h-view').hidden = this.zoom === 1 && !this.px && !this.pz;
    },
    about(b) {                                      // what there is to read about a button
        const n = b.dataset.n;
        switch (b.dataset.act) {
            case 'buy': return this.me.shop[n] ? { unit: { id: this.me.shop[n], star: 1, items: [] }, shop: true } : null;
            case 'trait': return { trait: n };
            case 'aug': case 'had': return { aug: n };
            case 'xp': return { level: true };
            case 'gold': return { gold: true };
            default: return null;
        }
    },
    act(g, what, n) {
        if (!g.running && what !== 'trait') return;
        const { w, me } = this, plan = this.phase !== 'ring';
        if (what === 'buy' && plan) {
            const id = me.shop[n], got = War.buy(w, me, +n);
            if (got === 'star') this.cheer(g); else if (got) this.sfx('buy'); else if (id) { this.sfx('no'); g.say(me.gold < UNITS[id].cost ? 'Not enough gold' : 'Your bench is full'); }
            if (this.pinned?.shop) this.pinned = null;
        }
        if (what === 'roll' && plan) this.sfx(War.reroll(w, me) ? 'roll' : 'no');
        if (what === 'xp' && plan) { const was = me.level; this.sfx(War.learn(me) ? me.level > was ? 'level' : 'xp' : 'no'); if (me.level > was) g.say(`Level ${me.level}`); }
        if (what === 'lock') { me.locked = !me.locked; this.sfx('click'); }
        if (what === 'go') return this.go(g);
        if (what === 'sell' && this.pinned?.unit && me.units.includes(this.pinned.unit)) this.sell(g, this.pinned.unit);
        if (what === 'trait') this.pinned = this.pinned?.trait === n ? null : { trait: n };
        if (what === 'had') this.pinned = this.pinned?.aug === n ? null : { aug: n };
        if (what === 'gold') this.pinned = this.pinned?.gold ? null : { gold: true };
        if (what === 'aug' && w.augs) { War.takeAug(w, me, n); this.sfx('star'); g.say(War.AUGS[n].name); }
        if (what === 'close') this.pinned = null;
        if (what === 'view') { this.zoom = 1; this.px = this.pz = 0; this.aim(g); $('#h-view').hidden = true; }
        if (what === 'see' && this.phase === 'plan') { this.scout = this.scout === +n || +n === 0 ? -1 : +n; this.sfx('click'); if (this.scout > 0) g.say(`${w.players[n].name}'s board`); }
        this.ui(g); this.save(g);
    },
    sell(g, u) {
        if (this.phase !== 'plan' && u.s < BOARD) return g.say('Sell it after the fight');
        War.sell(this.w, this.me, u); this.sfx('coin'); this.pinned = this.hover = null;
    },
    cheer(g) {
        for (const u of this.me.units) if (u.fresh) { delete u.fresh; this.pops.set(u, 1); g.say(`${UNITS[u.id].name} ${stars(u.star)}`); const [x, z] = this.spot(u.s); this.burst(x, 0.6, z, 40, GOLD, 3); }
        this.sfx('star');
    },
    key(g, code) {
        if (code === 'KeyD') this.act(g, 'roll'); if (code === 'KeyF') this.act(g, 'xp');
        const u = this.hover?.unit || this.pinned?.unit;
        if (code === 'KeyE' && u && g.running && this.me.units.includes(u)) { this.sell(g, u); this.ui(g); this.save(g); }
        if (code === 'KeyR') this.act(g, 'view');
    },

    ui(g) {                                         // only touches what changed
        const { w, me } = this, set = (id, html) => { if (this.shown[id] !== html) { this.shown[id] = html; $(id).innerHTML = html; } };
        const mine = War.board(me), n = War.myTraits(me), plan = this.phase === 'plan', [stage, step] = War.stageOf(Math.max(w.round, 1)), first = w.round - step + 1;
        set('#h-stage', `<b>${stage}-${step}</b>${Array.from({ length: stage === 1 ? 4 : 7 }, (_, i) => `<span class="${i + 1 < step ? 'past' : i + 1 === step ? 'now' : ''} ${War.kindOf(first + i)}">${sign(War.kindOf(first + i))}</span>`).join('')}`);
        set('#h-traits', Object.keys(n).map(t => ({ t, n: n[t], k: War.tierOf(t, n[t]) })).sort((a, b) => b.k - a.k || b.n - a.n)
            .map(({ t, n, k }) => `<li><button type="button" data-act="trait" data-n="${t}" class="${k ? `on t${k === TRAITS[t].at.length ? 3 : k}` : ''}"><b>${n}</b><span>${TRAITS[t].name}</span><i>${TRAITS[t].at.map((v, i) => `<s class="${i < k ? 'got' : ''}">${v}</s>`).join('')}</i></button></li>`).join('')
            + me.augs.map(k => `<li class="aug"><button type="button" data-act="had" data-n="${k}"><span>${War.AUGS[k].name}</span></button></li>`).join(''));
        const order = w.players.map((p, i) => ({ p, i })).sort((a, b) => b.p.hp - a.p.hp || a.p.place - b.p.place), seen = this.scout > 0 ? this.scout : w.foe;
        set('#h-rank', order.map(({ p, i }) => `<li class="${i ? '' : 'me'} ${p.hp ? '' : 'out'} ${i === seen && i ? 'foe' : ''}"><button type="button" data-act="see" data-n="${i}" ${p.hp ? '' : 'disabled'}>${Cast.face(FACES[p.name] || 'mote', 'face')}<span>${p.name}${Math.abs(p.streak) > 2 && p.hp ? `<small>${p.streak > 0 ? 'won' : 'lost'} ${Math.abs(p.streak)}</small>` : ''}</span><b>${p.hp || ORDINAL[p.place]}</b><em style="transform:scaleX(${p.hp / 100})"></em></button></li>`).join(''));
        const due = this.orbs.filter(o => o.o.item && o.t < 2.25).length;      // loot still on its way
        set('#h-items', me.items.slice(0, me.items.length - due).map((i, k) => `<button type="button" data-act="item" data-n="${k}" aria-label="${War.itemName(i)}" class="${i.length > 1 ? 'made' : ''} ${this.drag?.item && this.drag.i === k && this.drag.moved ? 'up' : ''}">${icon(i)}</button>`).join(''));
        const max = me.level >= War.MAX_LEVEL, need = War.need(me.level);
        set('#h-bar', `<p class="level">Level ${me.level}<i><s style="transform:scaleX(${max ? 1 : me.xp / need})"></s></i><small>${max ? 'Highest' : `${me.xp}/${need}`}</small></p><p class="odds">${War.odds(me.level).map((c, i) => `<span class="c${i + 1}">${c}%</span>`).join('')}</p>`
            + `<button type="button" data-act="gold" class="gold">${icon('gold')}<b>${me.gold}</b></button>`
            + `<p class="tell">${this.note || (plan && mine.length < War.room(me) ? `${mine.length} of ${War.room(me)} units placed` : '')}</p>`
            + `<button type="button" data-act="lock" aria-pressed="${me.locked}">${me.locked ? 'Locked' : 'Lock shop'}</button>`
            + `<button type="button" data-act="go" class="go" ${plan && !w.augs || this.phase === 'fight' ? '' : 'disabled'}>${this.phase === 'fight' ? this.fast === 1 ? 'Faster' : 'Slower' : 'Fight'}</button>`);
        set('#h-buy', `<button type="button" data-act="xp" class="${me.gold < 4 || max ? 'no' : ''}"><b>Buy XP</b><span>4 gold</span></button><button type="button" data-act="roll" class="${me.gold < 2 && !me.free ? 'no' : ''}"><b>Reroll</b><span>${me.free ? 'Free' : '2 gold'}</span></button>`);
        const selling = this.drag?.unit && this.drag.moved;
        set('#h-shop', selling ? `<p class="sell ${this.drag.out ? 'hot' : ''}">Drop here to sell for ${War.price(this.drag.unit)} gold</p>` : me.shop.length ? me.shop.map((id, i) => {
            if (!id) return '<button type="button" class="card" disabled></button>';
            const d = UNITS[id], own = me.units.some(u => u.id === id), up = War.rises(me, id), fit = t => n[t] && !mine.some(u => u.id === id) ? ' class="fit"' : '';
            return `<button type="button" class="card c${d.cost} ${me.gold < d.cost ? 'no' : ''} ${own ? 'own' : ''} ${up ? 'rise' : ''}" data-act="buy" data-n="${i}">${Cast.face(id)}${up ? `<u class="s${up}">${stars(up)}</u>` : ''}<span><q${fit(d.origin)}>${TRAITS[d.origin].name}</q><q${fit(d.cls)}>${TRAITS[d.cls].name}</q></span><strong>${d.name}<em>${d.cost}</em></strong></button>`;
        }).join('') : '<button type="button" class="card" disabled></button>'.repeat(5));
        set('#h-pick', w.augs && plan ? `<h3>Choose an augment</h3><div>${w.augs.map(k => `<button type="button" data-act="aug" data-n="${k}" class="${War.AUGS[k].kind}"><strong>${War.AUGS[k].name}</strong><span>${War.AUGS[k].text}</span></button>`).join('')}</div>` : ''); $('#h-pick').hidden = !(w.augs && plan);
        const info = this.drag?.moved ? null : this.pinned, box = $('#h-info');
        set('#h-info', info ? this.read(info) : ''); box.hidden = !info;
        if (info && this.where) { const r = box.getBoundingClientRect(), [x, y] = this.where; box.style.setProperty('--x', `${Math.round(x + 70 + r.width > innerWidth - 16 ? Math.max(16, x - 70 - r.width) : x + 70)}px`); box.style.setProperty('--y', `${Math.round(clamp(y - r.height / 2, 16, innerHeight - r.height - 16))}px`); }
        g.status('Stage', `${stage}-${step}`);
    },
    read(info) {                                    // the panel that opens on whatever was clicked
        const close = '<button type="button" data-act="close" aria-label="Close">×</button>', { me } = this;
        if (info.trait) {
            const t = info.trait, n = War.myTraits(me)[t] || 0, own = new Set(War.board(me).map(u => u.id));
            return `${close}<h3>${TRAITS[t].name}</h3><p>${War.traitText(t)}</p><p class="dim">Needs ${TRAITS[t].at.join(' / ')} different units on the board. You have ${n}.</p><div class="who">${War.SHOP.filter(id => UNITS[id].origin === t || UNITS[id].cls === t).map(id => `<span class="c${UNITS[id].cost} ${own.has(id) ? 'have' : ''}">${Cast.face(id)}${UNITS[id].name}</span>`).join('')}</div>`;
        }
        if (info.aug) return `${close}<h3>${War.AUGS[info.aug].name}</h3><p>${War.AUGS[info.aug].text}</p>`;
        if (info.gold) return `${close}<h3>Gold</h3><p>Every round pays 5, plus 1 for every 10 you have saved (up to ${me.augs.includes('hoard') ? 7 : 5}), 1 for a win, and up to 3 for a run of wins or losses.</p>`;
        if (info.level) return `${close}<h3>Level ${me.level}</h3><p>Your level is how many units can fight. Higher levels also bring rarer units.</p>`;
        if (info.item) return `${close}<h3 class="with">${icon(info.item)}${War.itemName(info.item)}</h3><p>${War.itemText(info.item)}</p>${info.item.length === 1 ? `<p class="dim">Put two parts on one unit, or drop one on the other, and they become:</p><ul class="made">${Object.keys(War.PARTS).map(p => { const k = War.join(info.item, p); return `<li>${icon(p)}${icon(k)}<b>${War.itemName(k)}</b><span>${War.ITEMS[k][1]}</span></li>`; }).join('')}</ul>` : `<p class="dim">${[...info.item].map(p => War.PARTS[p]).join(' and ')}. Drag it onto a unit; a unit can carry three.</p>`}`;
        const u = info.unit, d = UNITS[u.id], live = u.max !== undefined, e = live ? u : new War.Fight([{ ...u, s: 0 }], []).all[0], own = me.units.includes(u);
        const bar = (v, max, cls, t) => `<div class="bar ${cls}"><i style="transform:scaleX(${clamp(v / max, 0, 1)})"></i><span>${t}</span></div>`;
        return `${close}<div class="top c${d.cost}">${Cast.face(u.id)}<h3>${d.name} <small style="color:${STAR_INK[u.star]}">${info.shop ? '' : stars(u.star)}</small></h3><p>${d.cls ? `${TRAITS[d.origin].name}, ${TRAITS[d.cls].name}` : 'Monster'}</p></div>`
            + bar(live ? e.hp : 1, live ? e.max : 1, 'hp', live ? `${Math.round(e.hp)} / ${Math.round(e.max)}` : `${Math.round(e.max)} health`) + (e.full ? bar(e.mana, e.full, 'mana', `${Math.round(Math.min(e.mana, e.full))} / ${e.full} mana`) : '')
            + `<dl><div><dt>Damage</dt><dd>${Math.round(e.dmg)}</dd></div><div><dt>Speed</dt><dd>${e.as.toFixed(2)}</dd></div><div><dt>Range</dt><dd>${e.range}</dd></div><div><dt>Armour</dt><dd>${Math.round(e.armour)}</dd></div><div><dt>Power</dt><dd>${Math.round(e.power * 100)}</dd></div><div><dt>Critical</dt><dd>${Math.round(Math.min(e.crit, 1) * 100)}%</dd></div></dl>`
            + (d.cast ? `<p><b>Ability.</b> ${War.castText(u.id, u.star, e.power)}</p>` : '')
            + (u.items?.length ? `<ul class="has">${u.items.map(i => `<li>${icon(i)}<b>${War.itemName(i)}</b><span>${War.itemText(i)}</span></li>`).join('')}</ul>` : '')
            + (own ? `<button type="button" data-act="sell" class="sellit">Sell for ${War.price(u)} gold</button>` : '');
    },

    // ------------------------------------------------------------------ the camera: the whole board between the panels, then zoom and pan on top
    frame(g) {
        const W = innerWidth, H = innerHeight, box = s => $(s).getBoundingClientRect(), dock = box('#h-dock'), wide = W > 900, side = dock.left > W * 0.4;
        const r = { l: wide ? 150 : side ? 62 : 6, r: wide ? W - 150 : side ? dock.left - 6 : W - 6, t: wide ? 52 : side ? 40 : Math.max(box('#h-rank').bottom, box('#h-side').bottom) + 4, b: side ? H - 40 : (wide ? dock.top : box('#h-items').top) - 6 };
        this.dockTop = side ? 1e9 : dock.top; this.dockLeft = side ? dock.left : 1e9;
        const tan = Math.tan(Math.PI * 50 / 360), aspect = W / H, pitch = clamp(0.9 + ((r.b - r.t) / (r.r - r.l) - 0.5) * 0.4, 0.9, 1.1), s = Math.sin(pitch), c = Math.cos(pitch);
        const pts = this.phase === 'ring' ? [[-3.2, 1.3, -2.5], [3.2, 1.3, -2.5], [-4, 0, 0], [4, 0, 0], [-2.6, 0, 3.3], [0, 0, 4.1], [2.6, 0, 3.3]] : [[-3.6, 1.15, -3.1], [3.6, 1.15, -3.1], [-3.9, 0, 3.5], [3.9, 0, 3.5], [-3.95, 0, 5.2], [3.95, 0, 5.2]];
        const to = { w: (r.r - r.l) / W * 2, h: (r.b - r.t) / H * 2, x: (r.l + r.r) / W - 1, y: 1 - (r.t + r.b) / H };
        let dist = 12, lx = 0, lz = 0;
        for (let i = 0; i < 60; i++) {
            let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
            for (const [x, y, z] of pts) { const depth = -s * y - c * (z - lz) + dist, X = (x - lx) / depth / tan / aspect, Y = (c * y - s * (z - lz)) / depth / tan; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
            dist *= Math.max((x1 - x0) / to.w, (y1 - y0) / to.h) ** 0.6;
            lx -= (to.x - (x0 + x1) / 2) * dist * tan * aspect * 0.7; lz += (to.y - (y0 + y1) / 2) * dist * tan / s * 0.7;
        }
        this.base = { dist, lx, lz }; this.view = [s, c]; this.size = `${W} ${H}`;
        const k = Math.min(devicePixelRatio || 1, 2); this.cv.width = W * k; this.cv.height = H * k; this.c.setTransform(k, 0, 0, k, 0, 0);
        this.aim(g);
    },
    aim(g) {
        const { dist, lx, lz } = this.base, [s, c] = this.view, d = dist / this.zoom, x = lx / this.zoom + this.px, z = lz + this.pz - (1 - 1 / this.zoom) * (lz - 1), tan = Math.tan(Math.PI * 50 / 360);
        g.cam = { x, y: s * d, z: z + c * d, lx: x, ly: 0, look: z };
        this.unit = innerHeight / (2 * tan * d);                         // pixels to a hex
        this.big = (g.small ? 2 : 2.3) * d * 2 * tan / innerHeight / 0.027;     // points keep their size on the screen however far the camera is
    },

    // ------------------------------------------------------------------ dragging
    spot: s => s < BOARD ? War.place(War.myCell(s)) : benchAt(s - BOARD),
    pick(x, z) {                                    // the thing under the pointer; you point at its body, which hides the ground behind it
        let best = 0.6, hit = null;
        const test = (px, pz, unit, size) => { const d = Math.hypot(px - x, (pz - 0.42 * size - z) * 0.8); if (d < best) { best = d; hit = { unit }; } };
        for (const u of this.me.units) if (this.phase !== 'ring' && (!this.fight || u.s >= BOARD)) test(...this.spot(u.s), u, this.scale(u));
        if (this.fight) for (const e of this.fight.all) if (e.hp > 0) test(...this.fight.where(e), e, this.scale(e));
        if (this.phase === 'plan') for (const u of this.shownFoes()) test(...War.place(War.foeCell(u.s)), u, this.scale(u));
        return hit;
    },
    shownFoes() { return this.scout > 0 ? War.board(this.w.players[this.scout]) : []; },
    seat(x, z) {                                    // the nearest place of yours
        let best = 0.8, at = -1;
        for (let s = this.phase === 'plan' ? 0 : BOARD; s < BOARD + BENCH; s++) { const [px, pz] = this.spot(s), d = Math.hypot(px - x, pz - z); if (d < best) { best = d; at = s; } }
        return at;
    },
    point(g, kind, e) {
        const { x, z } = g.pointer, d = this.drag;
        if (!g.running || this.fingers.size > 1) { this.drag = this.pan = null; return; }
        if (this.phase === 'ring') {
            let best = 0.8; this.over = -1;
            this.w.ring.offers.forEach((o, k) => { if (o.who >= 0) return; const [a, b] = this.ringAt(k), q = Math.hypot(a - x, (b - 0.42 - z) * 0.8); if (q < best) { best = q; this.over = k; } });
            if (kind === 'up' && this.over >= 0 && !this.ring.mine && !this.pan?.moved) { if (this.w.ring.turns[this.ring.turn]?.includes(0) && this.ring.wait <= 0) this.claim(g, 0, this.over); else g.say('Not your turn yet'); }
        }
        if (kind === 'down') {
            this.where = [e.clientX, e.clientY]; this.hover = null;
            const o = this.phase === 'ring' ? null : this.pick(x, z);
            this.drag = o ? { ...o, sx: e.clientX, sy: e.clientY, moved: false, mine: this.me.units.includes(o.unit), was: this.pinned } : null;
            this.pan = o ? null : { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
        }
        if (kind === 'move' && this.pan) {
            const p = this.pan; if (Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 8) p.moved = true;
            if (p.moved) this.look(1, e.clientX - p.x, e.clientY - p.y); p.x = e.clientX; p.y = e.clientY;
        }
        if (kind === 'move' && d) {
            if (!d.moved && d.mine && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 9) { d.moved = true; this.pinned = null; this.sfx('lift'); this.ui(g); }
            d.x = e.clientX; d.y = e.clientY;
            const out = !!d.unit && (e.clientY > this.dockTop + 24 || e.clientX > this.dockLeft);
            if (out !== !!d.out) { d.out = out; this.ui(g); }
        }
        if (kind === 'move' && !d && e.pointerType === 'mouse') this.hover = this.phase === 'ring' ? null : this.pick(x, z);
        if (kind === 'leave') { this.drag = this.pan = this.hover = null; this.ui(g); }
        if (kind === 'up') {
            if (this.pan && !this.pan.moved && this.pinned) { this.pinned = null; this.ui(g); }
            this.pan = null; if (!d) return;
            this.drag = null;
            if (!d.moved) { const same = d.was && (d.unit ? d.was.unit === d.unit : d.was.item && d.was.i === d.i); this.pinned = same ? null : d; if (!same) this.sfx('click'); }
            else if (d.unit) {
                if (d.out) this.sell(g, d.unit);
                else { const s = this.seat(x, z); if (s >= 0) { if (War.put(this.me, d.unit, s)) this.sfx('drop'); else { this.sfx('no'); g.say(`Level ${this.me.level} fields ${War.room(this.me)} units`); } } }
            } else this.give(g, d, e, this.pick(x, z)?.unit);
            this.ui(g); this.save(g);
        }
    },
    give(g, d, e, u) {                              // an item is let go: on a unit, or on another part
        const { items } = this.me, on = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-act=item]'), k = on ? +on.dataset.n : -1;
        if (k >= 0 && k !== d.i && items[k]?.length === 1 && d.item.length === 1) { const made = War.join(items[k], d.item); items[k] = made; items.splice(d.i, 1); this.sfx('join'); return g.say(War.itemName(made)); }
        if (!u || !this.me.units.includes(u)) return;
        if (this.fight && u.s < BOARD) return g.say('Wait for the fight to end');
        const joins = d.item.length === 1 && u.items.some(i => i.length === 1);
        if (!War.equip(this.me, u, d.item)) { this.sfx('no'); return g.say('It carries three already'); }
        items.splice(d.i, 1); this.pops.set(u, 1); this.sfx(joins ? 'join' : 'item');
        if (joins) { const [x, z] = this.spot(u.s); this.burst(x, 0.7, z, 24, GOLD, 2.4); g.say(War.itemName(u.items.find(i => i.length > 1 && i.includes(d.item)))); }
    },

    // ------------------------------------------------------------------ one frame
    step(g, dt) {
        if (this.size !== `${innerWidth} ${innerHeight}`) this.frame(g);
        const t = g.time; if (g.tap()) this.go(g);
        [eye.y, eye.z] = this.view; this.tags = []; Cast.begin();
        Cast.floor(this.phase === 'ring' ? 'ring' : 'board', this.phase === 'ring' ? this.ringFloor : this.boardFloor);
        if (this.phase === 'ring') this.circling(g, dt, t); else this.paint(g, dt, t);
        arena.show(true, t, dot, this.big);
        this.effects(g, dt); Cast.end(); this.above(g, dt);
        if (this.phase === 'fight' && g.running) {
            if ((this.hold -= dt) > 0) return;
            const k = dt * this.fast, steps = Math.ceil(k / 0.02); for (let i = 0; i < steps; i++) this.fight.step(k / steps);
            if (this.fight.over) this.settle(g); else if (this.pinned?.unit && (this.told = (this.told || 0) + dt) > 0.15) { this.told = 0; if (this.pinned.unit.hp <= 0) this.pinned = null; this.ui(g); }
        } else if (this.phase === 'after' && (this.since += dt) > this.wait) { if (this.me.place) this.finish(g); else this.plan(g); }
    },
    boardFloor: () => [...Array.from({ length: BOARD * 2 }, (_, i) => { const [x, z] = War.place(i); return { x, z, r: 0.55, n: 6, c: i < BOARD ? [0.50, 0.27, 0.62] : [0.22, 0.46, 0.85] }; }), ...Array.from({ length: BENCH }, (_, i) => { const [x, z] = benchAt(i); return { x, z, r: 0.56, n: 4, turn: Math.PI / 4, c: [0.30, 0.42, 0.62] }; })],
    ringFloor: () => [{ x: 0, z: 0, r: 4, n: 72, c: [0.22, 0.46, 0.85] }, { x: 0, z: 0, r: 3.1, n: 72, c: [0.40, 0.34, 0.80] }, { x: 0, z: 0, r: 1.6, n: 72, c: [0.22, 0.46, 0.85] }],
    event(g, kind, o) {
        const at = e => this.fight ? this.fight.where(e) : [0, 0], blast = (x, z, r, side) => { this.waves.push({ x, z, r: r * 0.95 + 0.35, t: 0, c: side ? PINK : WHITE }); this.burst(x, 0.4, z, 8 + r * 14, side ? PINK : ICE, 2 + r); };
        if (kind === 'hit') { const [x, z] = at(o.o); this.burst(x, 0.5, z, 3, o.e.side ? PINK : WHITE, 2); this.sfx('hit'); }
        if (kind === 'cast') { o.e.castT = 0; const [x, z] = at(o.e); this.burst(x, 0.9, z, 8, WHITE, 1.4); this.sfx('cast'); }
        if (kind === 'hurt') { if (this.numbers.length < 40 && o.n > 20) { const [x, z] = at(o.o); this.numbers.push({ x: x + rand(-0.25, 0.25), z, y: this.scale(o.o) * 0.9, t: 0, n: Math.round(o.n), c: o.kind === 'crit' ? '#ffb36b' : o.o.side ? '#bcd0ff' : '#f0a8ff' }); } }
        if (kind === 'dodge') { const [x, z] = at(o.e); this.numbers.push({ x, z, y: 0.9, t: 0, n: 'Dodge', c: '#ffffff' }); }
        if (kind === 'judge') { for (const e of o.foes) { const [x, z] = at(e); this.bolts.push({ pts: [[x, 4, z], [x, 0.3, z]], t: 0, c: GOLD, jag: 0.16, wide: 0.05 }); } this.sfx('boom'); g.shake(0.3); }
        if (kind === 'blast' || kind === 'pull') { const [x, z] = War.place(o.at); blast(x, z, o.r, o.side); if (o.r >= 2) this.sfx('boom'); if (o.r >= 2) g.shake(o.r * 0.1); }
        if (kind === 'line') this.bolts.push({ pts: [[o.ax, 0.5, o.az], [o.ax + o.dx * 9, 0.5, o.az + o.dz * 9]], t: 0, c: o.side ? PINK : WHITE, wide: 0.16 });
        if (kind === 'chain') { this.bolts.push({ pts: o.path.map(e => { const [x, z] = at(e); return [x, 0.6, z]; }), t: 0, c: o.path[0].side ? PINK : WHITE, jag: 0.22, wide: 0.03 }); }
        if (kind === 'heal') { const [x, z] = at(o.e); for (let i = 0; i < 7; i++) this.sparks.push({ x: x + rand(-0.3, 0.3), y: rand(0.1, 0.6), z: z + rand(-0.3, 0.3), vx: 0, vy: rand(0.8, 1.6), vz: 0, t: 0.6, life: 0.6, c: [0.4, 1, 0.6], up: true }); }
        if (kind === 'save') blast(...at(o.e), 0.6, o.e.side);
        if (kind === 'die') {
            const e = o.e, [x, z] = at(e); e.yaw ??= Math.PI;
            const size = this.scale(e), c = Math.cos(e.yaw + Math.PI) * size, n = Math.sin(e.yaw + Math.PI) * size;
            this.fallen.push({ e, x, z, t: 0 }); this.sfx('die');
            Cast.dust(e.id, g.small ? 40 : 80, (a, b, d) => { const dx = a * c + d * n, dz = d * c - a * n; this.sparks.push({ x: x + dx, y: b * size, z: z + dz, vx: dx * 2 + rand(-0.6, 0.6), vy: rand(0.4, 2.4), vz: dz * 2 + rand(-0.6, 0.6), t: rand(0.5, 1.1), life: 1, c: e.side ? VIOLET : ICE }); });
        }
    },
    burst(x, y, z, n, c, v) { for (let i = 0; i < n && this.sparks.length < 1800; i++) { const a = Math.random() * TAU; this.sparks.push({ x, y, z, vx: Math.sin(a) * v * Math.random(), vy: rand(0.2, v), vz: Math.cos(a) * v * Math.random(), t: rand(0.2, 0.55), life: 0.5, c }); } },
    scale: u => GROW[u.star] * (UNITS[u.id].cost ? 1 + UNITS[u.id].cost * 0.025 : { wyrm: 1.5, golem: 1.15, treant: 1.3, wasp: 0.55 }[u.id] || 0.62),

    paint(g, dt, t) {
        const { me, big } = this, d = this.drag, dragging = d?.moved, fighting = !!this.fight, flat = pose(0, 0, 0);
        if (dragging && d.unit) { if (!fighting) draw(this.tile.me, flat, ICE, 1.3, 0.03 * big); draw(this.tile.bench, flat, ICE, 1, 0.03 * big); }
        if (dragging && !d.out) {
            const u = d.item && this.pick(g.pointer.x, g.pointer.z)?.unit, s = d.unit ? this.seat(g.pointer.x, g.pointer.z) : u && me.units.includes(u) ? u.s : -1;
            if (s >= 0) { const [x, z] = this.spot(s); draw(this.tile.one, pose(x, 0.03, z, 0, 0, 0, 1 + Math.sin(t * 8) * 0.04), d.item ? GOLD : WHITE, 1.6, 0.055 * big, t * 0.4); }
            this.hint = d.item?.length === 1 && u?.items?.find(i => i.length === 1) ? War.itemName(War.join(d.item, u.items.find(i => i.length === 1))) : '';
        }
        // units at rest: everyone looks at you until the fight starts
        const rest = (u, x, z, side) => {
            let pop = this.pops.get(u) || 0; if (pop) { pop = Math.max(0, pop - dt * 1.4); if (pop) this.pops.set(u, pop); else this.pops.delete(u); }
            const up = u === d?.unit && dragging, s = this.scale(u) * (1 + pop * 0.35), m = Cast.moves(u.id, t + (u.s || 0) * 0.7, { cheer: pop });
            if (up) { m.leg = Math.sin(t * 12) * 0.4; m.roll = Math.sin(t * 7) * 0.06; }
            this.body(g, u, x, up ? 0.35 : 0, z, smooth(pop) * TAU, s, side ? VIOLET : BLUE, t, m, { cast: pop });
            this.badge2(g, u, x, (up ? 0.35 : 0) + s, z, null);
            if (this.pinned?.unit === u || this.hover?.unit === u) draw(this.tile.one, pose(x, 0.03, z), WHITE, 1, 0.04 * big, t * 0.2);
        };
        for (const u of me.units) {
            if (fighting && u.s < BOARD) continue;
            rest(u, ...u === d?.unit && dragging ? [g.pointer.x, g.pointer.z + 0.1] : this.spot(u.s), 0);
        }
        for (const u of this.phase === 'plan' ? this.shownFoes() : []) rest(u, ...War.place(War.foeCell(u.s)), 1);
        if (fighting) for (const e of this.fight.all) if (e.hp > 0) this.fighter(g, e, dt, t);
        for (const f of this.fallen) { f.t += dt * 1.5; if (f.t < 1) Cast.show(f.e.id, f.x, 0.05, f.z, f.e.yaw + Math.PI, this.scale(f.e), f.e.side ? VIOLET : BLUE, { ...Cast.moves(f.e.id, t), lean: smooth(f.t * 1.6) * 1.35, aL: f.t * 2, aR: f.t * 2 }, { gone: Math.max(0, f.t - 0.3) / 0.7 }); }
        this.fallen = this.fallen.filter(f => f.t < 1);
    },
    body(g, u, x, y, z, yaw, s, c, t, m, o) {       // a character and the ring of light at its feet, in the colour of its side
        const { cost } = UNITS[u.id], { big } = this, n = 36, r = 0.34 * s, fly = { wasp: 1, stinger: 1, breeze: 1, hollow: 1 }[u.id] ? 0.1 + Math.sin(t * 3 + x * 2) * 0.04 : 0;
        Cast.show(u.id, x + Math.sin(yaw) * m.ahead, y + (m.up + fly) * s, z + Math.cos(yaw) * m.ahead, yaw, s, c, m, o);
        if (o?.gone) return;
        for (let i = 0; i < n; i++) { const a = i / n * TAU; dot(x + Math.sin(a) * r, 0.03, z + Math.cos(a) * r, c, 1.1 * (o?.dim ?? 1), 0.045 * big); }
        if (cost >= 4) for (let i = 0; i < cost * 2; i++) { const a = i / cost * Math.PI + t * 0.8; dot(x + Math.sin(a) * r * 1.22, 0.04, z + Math.cos(a) * r * 1.22, cost === 5 ? GOLD : PINK, 1.3, 0.06 * big); }      // the rare ones
    },
    fighter(g, e, dt, t) {
        let [x, z] = this.fight.where(e); e.yaw ??= Math.PI;
        const { big } = this, walking = e.step > 0 && !e.hop, near = e.target?.hp > 0 && War.apart(e.target.at, e.at) <= e.range && e.step <= 0 && e.stun <= 0;
        const aim = e.step > 0 ? War.place(e.at) : e.target?.hp > 0 ? this.fight.where(e.target) : null;
        if (aim && this.hold < 0.35 && Math.hypot(aim[0] - x, aim[1] - z) > 0.05) { const by = Math.atan2(x - aim[0], z - aim[1]) - e.yaw; e.yaw += Math.atan2(Math.sin(by), Math.cos(by)) * ease(12, dt); }
        e.castT = (e.castT ?? 9) + dt;
        // the blow lands when cool reaches 0: raise the weapon before it, bring it down as it lands, recover after it
        const left = near && e.lock <= 0 ? e.cool / e.as : 9, wind = left < 0.09 ? left / 0.09 : smooth((0.42 - left) / 0.26), hit = left < 0.09 ? 1 - left / 0.09 : Math.max(0, 1 - e.hitT / 0.3);
        const won = this.phase === 'after' && e.side === this.fight.winner, m = Cast.moves(e.id, t + e.from * 0.3, { wind, hit: smooth(hit), other: e.count % 2 === (left < 0.42 ? 0 : 1), walk: walking ? 1 - clamp(e.step, 0, 1) : -1, cast: e.castT < 0.5 ? e.castT * 2 : 0, cheer: won ? 1 : 0 });
        const s = this.scale(e), born = this.hold > 0 && e.side ? clamp((this.hold - 0.25) * 2, 0, 1) : 0, y = e.hop ? Math.sin(clamp(e.step, 0, 1) * Math.PI) * 1.5 * e.hop : born * born * 4, flinch = Math.max(0, 1 - e.hurtT * 7);
        if (e.hop) m.lean -= 0.5; if (e.stun > 0) { m.roll += Math.sin(t * 9) * 0.1; m.lean += 0.14; } m.lean += flinch * 0.07 * (1 - hit);
        this.body(g, e, x, y, z, e.yaw + Math.PI, s, e.side ? VIOLET : BLUE, t, m, { hurt: e.hurtT < 0.06 && e.burnT <= 0 ? 0.35 : 0, cast: Math.max(0, 1 - e.castT * 2.4) * 0.8, stun: e.stun > 0 ? 1 : 0 });
        if (this.pinned?.unit === e || this.hover?.unit === e) draw(this.tile.one, pose(x, 0.03, z), WHITE, 1, 0.04 * big, t * 0.2);
        this.badge2(g, e, x, y + m.up + s, z, e);
        if (e.shield > 0) for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + t * 0.6; dot(x + Math.sin(a) * 0.48 * s, y + 0.5 * s, z + Math.cos(a) * 0.48 * s, ICE, 0.9, 0.045 * big); }
        if (e.stun > 0) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + t * 7; dot(x + Math.sin(a) * 0.24, y + s * 1.04, z + Math.cos(a) * 0.24, GOLD, 1.2, 0.06 * big); }
        if (e.burnT > 0 && Math.random() < 0.35) this.sparks.push({ x: x + rand(-0.25, 0.25), y: rand(0.2, 0.8), z: z + rand(-0.2, 0.2), vx: 0, vy: rand(0.8, 1.6), vz: 0, t: 0.45, life: 0.45, c: [1, 0.5, 0.15], up: true });
        if (e.hasteT > 0) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU - t * 9; dot(x + Math.sin(a) * 0.42, 0.08, z + Math.cos(a) * 0.42, GOLD, 0.9, 0.05 * big); }
    },
    effects(g, dt) {
        const k = this.phase === 'fight' ? dt * this.fast : dt, { big } = this;
        for (const s of this.fight?.shots || []) {
            const [ax, az] = this.fight.where(s.e), [bx, bz] = this.fight.where(s.o), u = clamp(s.t / s.len, 0, 1), c = s.e.side ? PINK : WHITE;
            for (let i = 0; i < (s.big ? 9 : 6); i++) { const v = Math.max(0, u - i * 0.035), arc = Math.sin(v * Math.PI) * (s.big ? 0.8 : 0.12); dot(ax + (bx - ax) * v, 0.5 + arc, az + (bz - az) * v, c, 1.4 - i * 0.13, (s.big ? 0.19 : 0.11) * big * (1 - i * 0.07)); }
        }
        this.waves.forEach(w => {
            w.t += k; const q = w.t / 0.55, r = w.r * (1 - (1 - q) ** 3), n = 20 + w.r * 26 | 0;
            for (let j = 0; j < n; j++) dot(w.x + Math.sin(j / n * TAU) * r, 0.1 + 0.15 * (1 - q), w.z + Math.cos(j / n * TAU) * r, w.c, 1.4 * (1 - q), 0.08 * big);
        });
        this.waves = this.waves.filter(w => w.t < 0.55);
        for (const b of this.bolts) {
            b.t += k; const a = 1 - b.t / 0.4;
            for (let i = 1; i < b.pts.length; i++) { const p = b.pts[i - 1], q = b.pts[i], n = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) * 16 | 0; for (let j = 0; j < n; j++) { const u = j / n, w = (b.jag || 0) * Math.sin(u * Math.PI); dot(p[0] + (q[0] - p[0]) * u + rand(-w, w) + rand(-b.wide, b.wide) * a, p[1] + (q[1] - p[1]) * u + rand(-w, w) * 0.5, p[2] + (q[2] - p[2]) * u + rand(-w, w) + rand(-b.wide, b.wide) * a, b.c, 1.4 * a, 0.075 * big); } }
        }
        this.bolts = this.bolts.filter(b => b.t < 0.4);
        for (const s of this.sparks) {
            s.t -= k; s.x += s.vx * k; s.y += s.vy * k; s.z += s.vz * k; if (!s.up) { s.vy -= 5 * k; if (s.y < 0.04) { s.y = 0.04; s.vy *= -0.4; } }
            dot(s.x, s.y, s.z, s.c, clamp(s.t / s.life * 1.4, 0, 1), 0.045 * big);
        }
        this.sparks = this.sparks.filter(s => s.t > 0);
    },

    // ------------------------------------------------------------------ on top of the scene, drawn flat: bars, stars, items, numbers, loot
    badge2(g, u, x, y, z, e) {
        this.tags.push({ z, draw: (c, s) => {
            const [X, Y] = g.screen(x, y * 0.97, z - y * 0.24); s = g.screen(x + 1, y, z)[0] - g.screen(x, y, z)[0]; const w = Math.round(clamp(s * (u.id === 'wasp' ? 0.4 : 0.62), 20, 90)), h = Math.max(4, Math.round(s * 0.065)), left = Math.round(X - w / 2); let top = Math.round(Y - h * 3);
            if (e) {
                const all = Math.max(e.max, e.hp + e.shield), hp = e.hp / all * w;
                c.fillStyle = '#05070f'; c.fillRect(left - 1, top - 1, w + 2, h + (e.full ? Math.ceil(h * 0.6) + 1 : 0) + 2);
                c.fillStyle = e.side ? '#f0506a' : '#4fd47f'; c.fillRect(left, top, hp, h);
                if (e.shield > 0) { c.fillStyle = '#e8eefc'; c.fillRect(left + hp, top, e.shield / all * w, h); }
                c.fillStyle = 'rgba(5,7,15,.75)'; for (let v = 300; v < all; v += 300) c.fillRect(left + v / all * w, top, 1, h * 0.6);
                if (e.full) { c.fillStyle = '#4b9dff'; c.fillRect(left, top + h + 1, Math.min(1, e.mana / e.full) * w, Math.ceil(h * 0.6)); }
            }
            if (u.star > 1 && UNITS[u.id].cls) this.text(c, stars(u.star), X, top - 2, Math.max(10, s * 0.17), STAR_INK[u.star]);
            if (u.items?.length) { const b = Math.max(11, s * 0.2), y0 = e ? top + h * 1.6 + 4 : top - 2; u.items.forEach((i, k) => this.chip(c, i, X + (k - u.items.length / 2) * (b + 1), y0, b)); }
        } });
    },
    chip(c, i, x, y, b) { if (!this.icons.complete) return; const [a, r] = iconAt(i); c.fillStyle = i.length > 1 ? '#d9b45a' : '#55648f'; c.fillRect(x - 1, y - 1, b + 2, b + 2); c.drawImage(this.icons, a * 80 + 4, r * 80 + 4, 72, 72, x, y, b, b); },
    text(c, s, x, y, size, ink) { c.font = `500 ${size | 0}px Saira, sans-serif`; c.textAlign = 'center'; c.lineWidth = 3; c.strokeStyle = 'rgba(3,5,12,.85)'; c.lineJoin = 'round'; c.strokeText(s, x, y); c.fillStyle = ink; c.fillText(s, x, y); },
    above(g, dt) {
        const { c, unit } = this; c.clearRect(0, 0, innerWidth, innerHeight);
        for (const t of this.tags.sort((a, b) => a.z - b.z)) t.draw(c, unit);
        for (const n of this.numbers) { n.t += dt * 1.3; const [x, y] = g.screen(n.x, n.y + 0.2 + n.t * 0.6, n.z); c.globalAlpha = clamp(2 - n.t * 2, 0, 1); this.text(c, n.n, x, y, Math.max(12, unit * 0.19), n.c); }
        c.globalAlpha = 1; this.numbers = this.numbers.filter(n => n.t < 1);
        for (const o of this.orbs) {                // loot: it falls, opens, and flies to where it belongs
            const was = o.t; o.t += dt; if (o.t < 0) continue;
            const lift = o.t < 0.7 ? Math.abs(Math.cos(o.t / 0.7 * Math.PI * 1.5)) * 1.6 * (1 - o.t / 0.7) : 0, [x, y] = g.screen(o.x, lift + 0.3, o.z), open = o.t > 0.95, b = unit * (open ? 0.6 : 0.5), to = $(o.o.item ? '#h-items' : '#h-bar .gold')?.getBoundingClientRect(), f = smooth((o.t - 1.7) / 0.55);
            if (was < 0.95 && open) { this.sfx('orb'); this.burst(o.x, 0.4, o.z, 16, o.o.item ? ICE : GOLD, 2); } if (f >= 1) { if (o.o.item && !o.in) { o.in = true; this.sfx('item'); this.ui(g); } continue; }
            const X = x + ((to ? to.left + 20 : x) - x) * f, Y = y + ((to ? to.top + 20 : y) - y) * f;
            if (!open) { const [a, r] = iconAt(o.o.item ? 'orb' : 'gem'); c.globalCompositeOperation = 'lighter'; c.drawImage(this.icons, a * 80 + 6, r * 80 + 6, 68, 68, X - b / 2, Y - b / 2, b, b); c.globalCompositeOperation = 'source-over'; } else if (o.o.unit) this.text(c, UNITS[o.o.unit].name, X, Y, 16, '#fff');
            else { this.chip(c, o.o.item || 'gold', X - b / 2, Y - b / 2, b); if (o.o.gold) this.text(c, `+${o.o.gold}`, X, Y + b * 0.8, 16, '#ffd35c'); }
        }
        const d = this.drag; if (d?.item && d.moved) { this.chip(c, d.item, d.x - 22, d.y - 22, 44); if (this.hint) this.text(c, `= ${this.hint}`, d.x, d.y - 34, 17, '#ffd35c'); }
    },
};
