// The rules of Hexfront, with nothing to draw: the units, the battles and the eight players.
// The whole lobby is plain data, so it can be saved. The board is 7 x 8 hexes; each player fills 4 rows.

export const COLS = 7, ROWS = 8, BOARD = 28, BENCH = 9, MAX_LEVEL = 9;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = list => list[Math.random() * list.length | 0];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [list[i], list[j]] = [list[j], list[i]]; } return list; };

// ------------------------------------------------------------------ teams: a bonus for fielding different units that share a trait

const say = (v, text) => ({ v, text });
export const TRAITS = {
    solar:    { name: 'Solar', at: [2, 3, 5], ...say([1.2, 2.2, 4], 'Solar attacks set fire to the target: {}% of its health a second.') },
    tide:     { name: 'Tide', at: [2, 3, 5], ...say([12, 20, 36], 'Tide units heal for {}% of the damage they do.') },
    storm:    { name: 'Storm', at: [2, 3, 5], ...say([45, 80, 150], 'Every fourth Storm attack sends out lightning: {} damage to three enemies.') },
    void:     { name: 'Void', at: [2, 3, 5], ...say([35, 60, 100], 'Void units ignore {}% of armour.') },
    stone:    { name: 'Stone', at: [2, 3, 5], ...say([25, 45, 95], 'Stone units gain {} armour.') },
    hive:     { name: 'Hive', at: [2, 3, 5], ...say([1, 2, 3], 'A Hive unit that falls releases wasps: {}.') },
    guardian: { name: 'Guardian', at: [2, 4], ...say([22, 45], 'Guardians start with a shield worth {}% of their health.') },
    blade:    { name: 'Blade', at: [2, 4], ...say([30, 60], 'Blades have a {}% chance to strike twice.') },
    gunner:   { name: 'Gunner', at: [2, 4], ...say([5, 10], 'Gunners attack {}% faster after every shot, up to 12 times.') },
    weaver:   { name: 'Weaver', at: [2, 4], ...say([30, 75], 'Weaver abilities are {}% stronger.') },
    phantom:  { name: 'Phantom', at: [2, 4], ...say([20, 45], 'Phantoms jump behind the enemy. {}% more critical hits.') },
    mender:   { name: 'Mender', at: [2, 4], ...say([1.2, 2.6], 'Your whole team heals {}% of its health a second.') },
};
export const traitText = (id, tier = 0) => { const t = TRAITS[id]; return t.text.replace('{}', tier ? t.v[tier - 1] : t.v.join(' / ')); };

// ------------------------------------------------------------------ units

const CLASS = {
    guardian: { hp: 720, dmg: 46, as: 0.6, range: 1, armour: 40, start: 10, mana: 70 },
    blade:    { hp: 615, dmg: 56, as: 0.78, range: 1, armour: 30, start: 0, mana: 55 },
    gunner:   { hp: 470, dmg: 50, as: 0.75, range: 4, armour: 15, start: 0, mana: 65 },
    weaver:   { hp: 510, dmg: 42, as: 0.7, range: 4, armour: 15, start: 20, mana: 60 },
    phantom:  { hp: 560, dmg: 58, as: 0.78, range: 1, armour: 25, start: 0, mana: 55 },
    mender:   { hp: 540, dmg: 38, as: 0.65, range: 3, armour: 20, start: 20, mana: 70 },
};
const COST = [0, 1, 1.15, 1.35, 1.65, 2], HP_STAR = [1, 1.8, 3.24], DMG_STAR = [1, 1.65, 2.7], CAST_STAR = [1, 1.5, 2.6];

// cast: what the ability does, in order. d is damage, r a radius in hexes, n how many, v an amount, t seconds.
const unit = (name, cost, origin, cls, cast, text) => ({ name, cost, origin, cls, cast, text });
export const UNITS = {
    flint:    unit('Flint', 1, 'solar', 'blade', [{ k: 'strike', d: 230 }], 'One heavy blow: {d} damage.'),
    flare:    unit('Flare', 1, 'solar', 'gunner', [{ k: 'blast', r: 1, d: 135 }], 'A shell that bursts: {d} damage around the target.'),
    reef:     unit('Reef', 1, 'tide', 'guardian', [{ k: 'guard', v: 330 }], 'Shields itself for {v}.'),
    brine:    unit('Brine', 1, 'tide', 'weaver', [{ k: 'blast', r: 1, d: 170 }], 'A wave breaks over the target: {d} damage around it.'),
    squall:   unit('Squall', 1, 'storm', 'phantom', [{ k: 'strike', d: 170 }, { k: 'haste', n: 0, v: 50, t: 4 }], '{d} damage, then attacks 50% faster.'),
    breeze:   unit('Breeze', 1, 'storm', 'mender', [{ k: 'haste', n: 2, v: 40, t: 4 }, { k: 'heal', n: 1, v: 150 }], 'Two allies attack 40% faster, and the weakest heals {v}.'),
    shade:    unit('Shade', 1, 'void', 'phantom', [{ k: 'leap', d: 215 }], 'Leaps at the weakest enemy: {d} damage.'),
    sling:    unit('Sling', 1, 'stone', 'gunner', [{ k: 'strike', d: 170, stun: 1.2 }], 'A boulder: {d} damage and a stun.'),
    mandible: unit('Mandible', 1, 'hive', 'blade', [{ k: 'strike', d: 180 }, { k: 'heal', n: 0, v: 170 }], 'Bites for {d} and heals {v}.'),

    cinder:   unit('Cinder', 2, 'solar', 'guardian', [{ k: 'guard', v: 300 }, { k: 'nova', r: 1, d: 120 }], 'Shields itself for {v} and scorches everything beside it: {d} damage.'),
    riptide:  unit('Riptide', 2, 'tide', 'blade', [{ k: 'nova', r: 1, d: 185 }, { k: 'heal', n: 0, v: 130 }], 'Spins: {d} damage to everything beside it, and heals {v}.'),
    static:   unit('Static', 2, 'storm', 'weaver', [{ k: 'chain', n: 4, d: 180 }], 'Lightning jumps between four enemies: {d} damage each.'),
    rift:     unit('Rift', 2, 'void', 'blade', [{ k: 'strike', d: 280 }, { k: 'sap', v: 40 }], '{d} damage, and drains the target\'s mana.'),
    hollow:   unit('Hollow', 2, 'void', 'mender', [{ k: 'ward', n: 1, v: 330 }, { k: 'sap', v: 30 }], 'Shields the weakest ally for {v} and drains an enemy\'s mana.'),
    quartz:   unit('Quartz', 2, 'stone', 'weaver', [{ k: 'line', d: 215 }], 'A beam through everyone in its path: {d} damage.'),
    carapace: unit('Carapace', 2, 'hive', 'guardian', [{ k: 'guard', v: 300 }, { k: 'hatch', n: 1 }], 'Shields itself for {v} and hatches a wasp.'),
    stinger:  unit('Stinger', 2, 'hive', 'gunner', [{ k: 'volley', n: 4, d: 110 }], 'Four stings at four enemies: {d} damage each.'),

    eclipse:  unit('Eclipse', 3, 'solar', 'phantom', [{ k: 'leap', d: 390 }], 'Leaps at the weakest enemy: {d} damage.'),
    harpoon:  unit('Harpoon', 3, 'tide', 'gunner', [{ k: 'line', d: 290 }], 'A harpoon through everyone in its path: {d} damage.'),
    gale:     unit('Gale', 3, 'storm', 'blade', [{ k: 'nova', r: 1, d: 210 }, { k: 'haste', n: 0, v: 80, t: 4 }], '{d} damage to everything beside it, then attacks 80% faster.'),
    obelisk:  unit('Obelisk', 3, 'void', 'guardian', [{ k: 'guard', v: 320 }, { k: 'nova', r: 2, d: 110, stun: 1.4 }], 'Shields itself for {v} and stuns everything within two hexes.'),
    fissure:  unit('Fissure', 3, 'stone', 'phantom', [{ k: 'nova', r: 1, d: 260, stun: 1.2 }], 'Splits the ground: {d} damage and a stun beside it.'),
    queen:    unit('Queen', 3, 'hive', 'mender', [{ k: 'hatch', n: 3 }], 'Hatches three wasps.'),

    corona:   unit('Corona', 4, 'solar', 'weaver', [{ k: 'volley', n: 6, d: 300 }], 'Six falling suns: {d} damage each.'),
    lagoon:   unit('Lagoon', 4, 'tide', 'mender', [{ k: 'heal', n: 9, v: 330 }], 'Heals your whole team for {v}.'),
    geode:    unit('Geode', 4, 'stone', 'mender', [{ k: 'ward', n: 9, v: 280 }], 'Shields your whole team for {v}.'),
    mantis:   unit('Mantis', 4, 'hive', 'phantom', [{ k: 'strike', d: 640, again: true }], '{d} damage. If that kills, its ability is ready again.'),

    thunder:  unit('Thunderhead', 5, 'storm', 'gunner', [{ k: 'chain', n: 9, d: 420, stun: 0.8 }], 'Lightning through the whole enemy team: {d} damage and a stun.'),
    singular: unit('Singularity', 5, 'void', 'weaver', [{ k: 'pull', r: 3, d: 430, stun: 1.3 }], 'Collapses space: drags nearby enemies in, {d} damage and a stun.'),
    mountain: unit('Mountain', 5, 'stone', 'guardian', [{ k: 'guard', v: 700 }, { k: 'nova', r: 3, d: 330, stun: 1.8 }], 'Shields itself for {v} and shakes the board: {d} damage and a stun within three hexes.'),

    // not for sale
    wasp:     { name: 'Wasp', cost: 0, hp: 190, dmg: 30, as: 1, range: 1, armour: 0, start: 0, mana: 0 },
    mote:     { name: 'Mote', cost: 0, hp: 260, dmg: 26, as: 0.6, range: 1, armour: 5, start: 0, mana: 0 },
    treant:   { name: 'Treant', cost: 0, hp: 1250, dmg: 75, as: 0.6, range: 1, armour: 30, start: 0, mana: 60, cast: [{ k: 'nova', r: 1, d: 130 }, { k: 'heal', n: 0, v: 200 }], text: 'Lashes out with its roots and heals.' },
    golem:    { name: 'Golem', cost: 0, hp: 900, dmg: 60, as: 0.55, range: 1, armour: 35, start: 0, mana: 60, cast: [{ k: 'nova', r: 1, d: 100, stun: 0.8 }], text: 'Slams the ground.' },
    wyrm:     { name: 'Wyrm', cost: 0, hp: 2000, dmg: 95, as: 0.7, range: 3, armour: 40, start: 0, mana: 60, cast: [{ k: 'line', d: 260 }], text: 'Breathes a line of fire.' },
};
export const SHOP = Object.keys(UNITS).filter(id => UNITS[id].cost);
const BY_COST = [1, 2, 3, 4, 5].map(c => SHOP.filter(id => UNITS[id].cost === c));
export const castText = (id, star, power = 1) => {
    const d = UNITS[id]; let t = d.text || '';
    for (const c of d.cast || []) for (const key of ['d', 'v']) if (c[key] && c.k !== 'haste' && c.k !== 'sap') t = t.replace(`{${key}}`, Math.round(c[key] * CAST_STAR[star - 1] * power));
    return t;
};

// ------------------------------------------------------------------ items: six parts, and the twenty-one things any two of them make

export const PARTS = { e: 'Keen Blade', c: 'Swift Bow', l: 'Seer Staff', p: 'Iron Vest', h: 'Heartstone', g: 'Duelist Glove' };
const PART_TEXT = { e: '+20% damage', c: '+20% attack speed', l: '+25% ability power, +15 mana', p: '+30 armour', h: '+20% health', g: '+15% critical chance' };
export const ITEMS = {
    ee: ['Executioner', 'Double damage to enemies below a third of their health.'],
    ce: ['Twin Shot', 'Attacks also hit a second enemy for half damage.'],
    ep: ['Last Stand', 'Survives one killing blow with a quarter of its health.'],
    el: ['Siphon', 'Heals for 25% of the damage it does.'],
    cc: ['Overclock', 'Attacks 7% faster every second.'],
    cp: ['Frostguard', 'Anyone who attacks it attacks 35% slower.'],
    cl: ['Mana Wheel', 'Gains mana 60% faster.'],
    pp: ['Thornmail', 'Returns a third of the attack damage it takes.'],
    lp: ['Aegis', 'Shields itself and neighbours for 300 at the start.'],
    ll: ['Prism', 'Abilities are 45% stronger again.'],
    ch: ['Berserker', 'Attacks up to 60% faster as its health falls.'],
    eh: ['Giantslayer', '35% more damage to enemies with more health than its own.'],
    hh: ['Titan Heart', 'Another 30% health.'],
    hl: ['Soulfire', 'Abilities set fire to their targets for 3% of their health a second.'],
    hp: ['Mossbelt', 'Heals 3% of its health a second.'],
    gh: ['Bloodfang', 'Every kill heals a quarter of its health.'],
    cg: ['Stormfang', 'Critical hits give 8 mana.'],
    eg: ['Nightedge', 'Critical hits do 60% more damage.'],
    gg: ['Trickster', 'Dodges 30% of attacks.'],
    gl: ['Spellglove', 'Abilities can land critical hits.'],
    gp: ['Riposte', 'Once, at half health, gains a shield worth 35% of its health.'],
};
export const itemName = i => i.length === 1 ? PARTS[i] : ITEMS[i][0];
export const itemText = i => i.length === 1 ? `${PART_TEXT[i]}.` : `${ITEMS[i][1]} ${i[0] === i[1] ? PART_TEXT[i[0]].replace(/\d+/g, n => n * 2) : `${PART_TEXT[i[0]]}, ${PART_TEXT[i[1]]}`}.`;
export const join = (a, b) => [a, b].sort().join('');

// ------------------------------------------------------------------ augments: three times a game, one of three

const some = n => Array.from({ length: n }, () => pick(Object.keys(PARTS)));
export const AUGS = {
    hoard: { name: 'Hoard', text: '12 gold now, and interest up to 7 a round.', kind: 'gold', now: (w, p) => { p.gold += 12; } },
    scholar: { name: 'Scholar', text: 'Three more experience every round.', kind: 'gold' },
    dice: { name: 'Loaded Dice', text: 'The first reroll of every round is free.', kind: 'gold', now: (w, p) => { p.free = 1; } },
    bag: { name: 'Bag of Parts', text: 'Three item parts now.', kind: 'gold', now: (w, p) => { p.items.push(...some(3)); } },
    forge: { name: 'Masterwork', text: 'A finished item and 3 gold now.', kind: 'gold', now: (w, p) => { p.items.push(pick(Object.keys(ITEMS))); p.gold += 3; } },
    crowd: { name: 'New Blood', text: 'One more unit can fight.', kind: 'gold' },
    might: { name: 'Might', text: 'Your team does 14% more damage.', kind: 'war' },
    speed: { name: 'War Drums', text: 'Your team attacks 14% faster.', kind: 'war' },
    iron: { name: 'Iron Skin', text: 'Your team has 25 more armour.', kind: 'war' },
    giants: { name: 'Giants', text: 'Your team has 14% more health.', kind: 'war' },
    keen: { name: 'Keen Eyes', text: '20% more critical hits.', kind: 'war' },
    spring: { name: 'Mana Spring', text: 'Your team starts with 25 more mana.', kind: 'war' },
    leech: { name: 'Leeches', text: 'Your team heals for 10% of the damage it does.', kind: 'war' },
    judge: { name: 'Judgement', text: 'After 8 seconds lightning stuns every enemy and takes 10% of its health.', kind: 'war' },
    rally: { name: 'Second Wind', text: 'After 11 seconds your team heals 30% of its health.', kind: 'war' },
};
for (const t in TRAITS) AUGS['heart_' + t] = { name: `${TRAITS[t].name} Heart`, text: `Your team counts as having one more ${TRAITS[t].name}.`, kind: 'heart', trait: t };
export const isAugRound = r => r === 5 || r === 13 || r === 20;
export function offerAugs(p) {
    const of = kind => shuffle(Object.keys(AUGS).filter(k => AUGS[k].kind === kind && !p.augs.includes(k))), n = countTraits(p.units);
    return [of('gold')[0], of('war')[0], of('heart').sort((a, b) => (n[AUGS[b].trait] || 0) - (n[AUGS[a].trait] || 0))[Math.random() * 3 | 0]];
}
export function takeAug(w, p, k) { p.augs.push(k); AUGS[k].now?.(w, p); if (p === w.players[0]) w.augs = null; }

// ------------------------------------------------------------------ hexes

export const cell = (c, r) => r * COLS + c;
export const place = i => { const r = i / COLS | 0, c = i % COLS; return [c - 3 + (r % 2 ? 0.25 : -0.25), (r - 3.5) * 0.87]; };
const CUBE = Array.from({ length: COLS * ROWS }, (_, i) => { const r = i / COLS | 0, q = i % COLS - (r - (r & 1)) / 2; return [q, r, -q - r]; });
const FAR = CUBE.map(a => CUBE.map(b => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]))));
export const apart = (a, b) => FAR[a][b];
const NEAR = CUBE.map((_, i) => CUBE.map((_, j) => j).filter(j => FAR[i][j] === 1));
export const myCell = s => s + BOARD;                           // a spot on the player's half (row 0 is the front) as a cell of the board
export const foeCell = s => COLS * ROWS - 1 - myCell(s);          // the same, turned round

// ------------------------------------------------------------------ a battle

export const countTraits = (units, augs) => {
    const n = {};
    for (const id of new Set(units.map(u => u.id))) { const d = UNITS[id]; if (d.cls) for (const t of [d.origin, d.cls]) n[t] = (n[t] || 0) + 1; }
    for (const k of augs || []) if (AUGS[k].trait) n[AUGS[k].trait] = (n[AUGS[k].trait] || 0) + 1;
    return n;
};
export const tierOf = (id, n) => TRAITS[id].at.filter(k => n >= k).length;

export class Fight {
    // a and b are lists of { id, star, items, s } with s on the player's half; fx hears about everything worth drawing
    constructor(a, b, fx = () => {}, grow = 1, augs = [[], []]) {
        this.augs = augs;
        this.fx = fx; this.t = 0; this.over = false; this.winner = -1; this.all = []; this.shots = []; this.grid = new Array(COLS * ROWS).fill(null);
        this.traits = [countTraits(a, augs[0]), countTraits(b, augs[1])].map(n => { const v = {}; for (const t in n) { const k = tierOf(t, n[t]); if (k) v[t] = TRAITS[t].v[k - 1]; } return v; });
        for (const u of a) this.add(u, 0, myCell(u.s));
        for (const u of b) this.add(u, 1, foeCell(u.s), grow);
        shuffle(this.all);
        for (const e of this.all) {
            const v = this.traits[e.side];
            if (v.guardian && e.d.cls === 'guardian') this.guard(e, e.max * v.guardian / 100, 12);
            if (e.has.lp) for (const o of this.all) if (o.side === e.side && apart(o.at, e.at) <= 1) this.guard(o, 300 * e.has.lp, 12);
            if (e.d.cls === 'phantom') {            // jumps to the back of the other side
                const foes = this.all.filter(o => o.side !== e.side).sort((p, q) => e.side ? q.at - p.at : p.at - q.at);
                for (const o of foes) if (this.jump(e, o)) break;
            }
        }
    }
    add(u, side, at, grow = 1) {
        const d = UNITS[u.id], k = d.cls ? CLASS[d.cls] : d, m = COST[d.cost] || 1, n = u.star - 1, v = this.traits[side];
        const e = {
            id: u.id, d, star: u.star, side, at, items: u.items || [], has: {}, hp: 0, max: k.hp * m * HP_STAR[n] * grow, dmg: k.dmg * m * DMG_STAR[n] * grow, as: k.as, range: k.range,
            armour: k.armour + Math.max(d.cost - 1, 0) * 5, power: 1, mana: k.start, full: k.mana, crit: d.cls === 'phantom' ? 0.25 : 0.1, vamp: 0, pierce: 0, shield: 0, shieldT: 0,
            cool: rand(0.1, 0.5), count: 0, fast: 0, haste: 0, hasteT: 0, slowT: 0, stun: 0, burn: 0, burnT: 0, lock: 0, step: 0, stepT: 0.4, from: at, hop: 0, wait: 0, gain: 1, saved: false, hurtT: 9, hitT: 9, dealt: 0,
        };
        for (const i of e.items) {
            for (const p of i) { if (p === 'e') e.dmg *= 1.2; if (p === 'c') e.as *= 1.2; if (p === 'p') e.armour += 30; if (p === 'h') e.max *= 1.2; if (p === 'g') e.crit += 0.15; if (p === 'l') { e.power += 0.25; e.mana += 15; } }
            if (i.length > 1) e.has[i] = (e.has[i] || 0) + 1;
        }
        if (e.has.ll) e.power += 0.45 * e.has.ll;
        if (e.has.el) e.vamp += 0.25 * e.has.el;
        if (e.has.cl) e.gain += 0.6 * e.has.cl;
        if (e.has.hh) e.max *= 1 + 0.3 * e.has.hh;
        if (d.cls) for (const k of this.augs[side]) { if (k === 'might') e.dmg *= 1.14, e.power *= 1.14; if (k === 'speed') e.as *= 1.14; if (k === 'iron') e.armour += 25; if (k === 'giants') e.max *= 1.14; if (k === 'keen') e.crit += 0.2; if (k === 'spring') e.mana += 25; if (k === 'leech') e.vamp += 0.1; }
        if (d.cls) {
            if (v.tide && d.origin === 'tide') e.vamp += v.tide / 100;
            if (v.void && d.origin === 'void') e.pierce = v.void / 100;
            if (v.stone && d.origin === 'stone') e.armour += v.stone;
            if (v.weaver && d.cls === 'weaver') e.power += v.weaver / 100;
            if (v.phantom && d.cls === 'phantom') e.crit += v.phantom / 100;
        }
        e.hp = e.max; this.grid[at] = e; this.all.push(e);
        return e;
    }
    alive(side) { return this.all.filter(e => e.hp > 0 && e.side === side); }
    foes(e) { return this.all.filter(o => o.hp > 0 && o.side !== e.side); }
    where(e) { const [x, z] = place(e.at); if (e.step <= 0) return [x, z]; const [a, b] = place(e.from), k = e.step; return [x + (a - x) * k, z + (b - z) * k]; }
    go(e, at, time, hop = 0) { this.grid[e.at] = null; e.from = e.at; e.at = at; this.grid[at] = e; e.step = 1; e.stepT = time; e.hop = hop; }
    jump(e, o) {
        const free = NEAR[o.at].filter(i => !this.grid[i]);
        if (!free.length) return false;
        free.sort((p, q) => e.side ? q - p : p - q);
        this.go(e, free[0], 0.55, 1); e.target = o; return true;
    }
    guard(e, v, t) { e.shield += v; e.shieldT = Math.max(e.shieldT, t); this.fx('guard', { e }); }
    heal(e, v) { if (e.hp > 0) e.hp = Math.min(e.max, e.hp + v * (this.t > 22 ? 0.5 : 1)); }

    hurt(e, o, amount, kind) {                      // e may be nobody (fire)
        if (o.hp <= 0) return 0;
        let n = amount * (this.t > 22 ? 1 + (this.t - 22) * 0.12 : 1);
        if (e && kind !== 'thorns') {
            if (e.has.ee && o.hp < o.max / 3) n *= 1 + e.has.ee;
            if (e.has.eh && o.max > e.max) n *= 1.35;
            if (kind === 'attack' && o.has.gg && Math.random() < 0.3) { this.fx('dodge', { e: o }); return 0; }
            if ((kind === 'attack' || kind === 'cast' && e.has.gl) && Math.random() < e.crit) { n *= 1.6 + 0.6 * (e.has.eg || 0); e.mana += 8 * (e.has.cg || 0); if (kind === 'attack') kind = 'crit'; }
            if (kind === 'cast' && e.has.hl) { o.burn = Math.max(o.burn, 0.03); o.burnT = 4; }
        }
        if (kind !== 'fire') n *= 100 / (100 + o.armour * (1 - (e ? e.pierce : 0)));
        const got = n;
        if (o.shield > 0) { const s = Math.min(o.shield, n); o.shield -= s; n -= s; }
        o.hp -= n; o.hurtT = 0;
        if (kind === 'cast' || kind === 'crit') this.fx('hurt', { o, n: got, kind });
        if (o.has.gp && !o.ready && o.hp > 0 && o.hp < o.max / 2) { o.ready = true; this.guard(o, o.max * 0.35, 5); }
        if (o.full) o.mana += Math.min(got / o.max * 45, 12) * o.gain;
        if (e) {
            e.dealt += got;
            if (e.vamp && kind !== 'thorns') this.heal(e, got * e.vamp);
            if (o.has.pp && (kind === 'attack' || kind === 'crit')) this.hurt(o, e, got * 0.33 * o.has.pp, 'thorns');
        }
        if (o.hp <= 0) {
            if (o.has.ep && !o.saved) { o.saved = true; o.hp = o.max * 0.25; this.fx('save', { e: o }); return got; }
            if (e?.has.gh) this.heal(e, e.max * 0.25);
            o.hp = 0; this.grid[o.at] = null; this.fx('die', { e: o });
            const v = this.traits[o.side].hive;
            if (v && o.d.origin === 'hive') this.hatch(o, v);
        }
        return got;
    }
    hatch(e, n) {
        for (const i of shuffle(CUBE.map((_, i) => i).filter(i => !this.grid[i])).sort((p, q) => FAR[p][e.at] - FAR[q][e.at]).slice(0, n)) {
            const w = this.add({ id: 'wasp', star: 1 }, e.side, i, [1, 1.7, 2.9][e.star - 1]);
            w.from = e.at; w.step = 1; w.stepT = 0.4; w.hop = 0.6;
        }
    }
    strike(e, o) {                                  // one attack lands
        if (o.hp <= 0) return;
        const v = this.traits[e.side];
        this.hurt(e, o, e.dmg, 'attack');
        if (o.has.cp) e.slowT = 1.5;
        if (v.solar && e.d.origin === 'solar') { o.burn = Math.max(o.burn, v.solar / 100); o.burnT = 3; }
        e.mana += e.full ? 10 * e.gain : 0;
        if (v.storm && e.d.origin === 'storm' && e.count % 4 === 0) this.chain(e, o, 3, v.storm);
        this.fx('hit', { e, o });
    }
    chain(e, o, n, d, stun = 0) {
        const path = [e], left = this.foes(e); let at = o;
        while (at && n-- > 0) { path.push(at); left.splice(left.indexOf(at), 1); const p = at.at; at = left.sort((p1, p2) => FAR[p1.at][p] - FAR[p2.at][p])[0]; }
        this.fx('chain', { path });
        for (const q of path.slice(1)) { this.hurt(e, q, d, 'cast'); if (stun) q.stun = Math.max(q.stun, stun); }
    }
    send(e, o, done, speed = 11, big = 0) { this.shots.push({ e, o, t: 0, len: Math.max(FAR[e.at][o.at] / speed, 0.08), done, big }); }

    cast(e) {
        const m = CAST_STAR[e.star - 1] * e.power, foes = this.foes(e), friends = this.alive(e.side), weak = () => [...friends].sort((p, q) => p.hp / p.max - q.hp / q.max);
        e.mana = 0; e.lock = 0.35; this.fx('cast', { e });
        const t = e.target && e.target.hp > 0 ? e.target : foes[0];
        if (!t) return;
        const area = (at, r, c) => { for (const o of foes) if (o.hp > 0 && FAR[o.at][at] <= r) { this.hurt(e, o, c.d * m, 'cast'); if (c.stun) o.stun = Math.max(o.stun, c.stun); } };
        for (const c of e.d.cast) switch (c.k) {
            case 'strike': this.send(e, t, () => { this.hurt(e, t, c.d * m, 'cast'); if (c.stun) t.stun = c.stun; if (c.again && t.hp <= 0) e.mana = e.full; this.fx('blast', { at: t.at, r: 0.3, side: e.side }); }, 14, 1); break;
            case 'blast': this.send(e, t, () => { this.fx('blast', { at: t.at, r: c.r, side: e.side }); area(t.at, c.r, c); }, 10, 1); break;
            case 'nova': this.fx('blast', { at: e.at, r: c.r, side: e.side }); area(e.at, c.r, c); break;
            case 'pull': {
                const mid = [...foes].sort((p, q) => foes.filter(o => FAR[o.at][q.at] <= c.r).length - foes.filter(o => FAR[o.at][p.at] <= c.r).length)[0].at;
                this.fx('pull', { at: mid, r: c.r, side: e.side }); area(mid, c.r, c);
                for (const o of foes.filter(o => o.hp > 0 && FAR[o.at][mid] <= c.r).sort((p, q) => FAR[p.at][mid] - FAR[q.at][mid])) { const i = NEAR[o.at].filter(i => !this.grid[i] && FAR[i][mid] < FAR[o.at][mid])[0]; if (i !== undefined) this.go(o, i, 0.3); }
                break;
            }
            case 'line': {
                const [ax, az] = place(e.at), [bx, bz] = place(t.at), l = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / l, dz = (bz - az) / l;
                this.fx('line', { ax, az, dx, dz, side: e.side });
                for (const o of foes) { const [x, z] = place(o.at), u = (x - ax) * dx + (z - az) * dz; if (u > 0 && Math.abs((x - ax) * dz - (z - az) * dx) < 0.55) this.hurt(e, o, c.d * m, 'cast'); }
                break;
            }
            case 'volley': for (const [i, o] of shuffle([...foes]).slice(0, c.n).concat(Array(Math.max(0, c.n - foes.length)).fill(t)).entries()) this.send(e, o, () => { this.hurt(e, o, c.d * m * (i < foes.length ? 1 : 0.5), 'cast'); this.fx('blast', { at: o.at, r: 0.3, side: e.side }); }, 8, 1); break;
            case 'chain': this.chain(e, t, c.n, c.d * m, c.stun); break;
            case 'leap': { const o = [...foes].sort((p, q) => p.hp - q.hp)[0]; if (FAR[o.at][e.at] > 1) this.jump(e, o); e.target = o; this.hurt(e, o, c.d * m, 'cast'); this.fx('blast', { at: o.at, r: 0.3, side: e.side }); break; }
            case 'guard': this.guard(e, c.v * m, 5); break;
            case 'ward': for (const o of weak().slice(0, c.n)) this.guard(o, c.v * m, 5); break;
            case 'heal': for (const o of c.n ? weak().slice(0, c.n) : [e]) { this.heal(o, c.v * m); this.fx('heal', { e: o }); } break;
            case 'haste': for (const o of c.n ? friends.filter(o => o !== e && o.d.cls).sort((p, q) => q.dmg * q.as - p.dmg * p.as).slice(0, c.n) : [e]) { o.haste = c.v / 100; o.hasteT = c.t; this.fx('heal', { e: o }); } break;
            case 'sap': t.mana = Math.max(0, t.mana - c.v); break;
            case 'hatch': this.hatch(e, c.n); break;
        }
    }
    path(e) {                                       // the first step towards the nearest place from which an enemy is in range
        const foes = this.foes(e), came = new Map([[e.at, -1]]), todo = [e.at];
        for (let i = 0; i < todo.length; i++) {
            const at = todo[i];
            if (at !== e.at && foes.some(o => FAR[o.at][at] <= e.range)) { let s = at; while (came.get(s) !== e.at) s = came.get(s); return s; }
            const next = NEAR[at].filter(j => !this.grid[j] && !came.has(j));
            if (next.length > 1 && Math.random() < 0.5) next.reverse();
            for (const j of next) { came.set(j, at); todo.push(j); }
        }
        return -1;
    }
    step(dt) {
        if (this.over) return;
        const was = this.t; this.t += dt;
        for (const side of [0, 1]) for (const k of this.augs[side]) {
            if (k === 'judge' && was < 8 && this.t >= 8) { const foes = this.alive(1 - side); this.fx('judge', { foes }); for (const o of foes) { o.stun = Math.max(o.stun, 1.4); this.hurt(null, o, o.max * 0.1, 'fire'); } }
            if (k === 'rally' && was < 11 && this.t >= 11) for (const e of this.alive(side)) { this.heal(e, e.max * 0.3); this.fx('heal', { e }); }
        }
        for (const s of this.shots) if ((s.t += dt) >= s.len) { s.gone = true; s.done(); }
        this.shots = this.shots.filter(s => !s.gone);
        for (const e of [...this.all]) {
            if (e.hp <= 0) continue;
            const v = this.traits[e.side];
            e.hurtT += dt; e.hitT += dt; e.hasteT -= dt; e.slowT -= dt; e.lock -= dt;
            if ((e.shieldT -= dt) <= 0) e.shield = 0;
            if (e.burnT > 0) { e.burnT -= dt; this.hurt(null, e, e.max * e.burn * dt, 'fire'); if (e.hp <= 0) continue; } else e.burn = 0;
            if (v.mender) this.heal(e, e.max * v.mender / 100 * dt);
            if (e.has.hp) this.heal(e, e.max * 0.03 * e.has.hp * dt);
            if (e.has.cc) e.fast += 0.07 * e.has.cc * dt;
            if (e.step > 0) { e.step -= dt / e.stepT; if (e.step > 0) continue; e.hop = 0; }
            if (e.stun > 0) { e.stun -= dt; continue; }
            if (e.lock > 0) continue;
            e.cool -= dt * e.as * (1 + e.fast + (e.hasteT > 0 ? e.haste : 0) + (e.has.ch ? 0.6 * e.has.ch * (1 - e.hp / e.max) : 0)) * (e.slowT > 0 ? 0.65 : 1);
            const t = e.target;
            if (!t || t.hp <= 0 || FAR[t.at][e.at] > e.range) {
                e.target = null; let near = 99;
                for (const o of this.all) if (o.hp > 0 && o.side !== e.side) { const d = FAR[o.at][e.at] + (o.id === 'wasp' ? 0.3 : 0); if (d < near) { near = d; e.target = o; } }
                if (!e.target) continue;
                if (FAR[e.target.at][e.at] > e.range) {
                    if ((e.wait -= dt) > 0) continue;
                    const to = this.path(e);
                    if (to >= 0) this.go(e, to, 0.36); else e.wait = 0.25;
                    continue;
                }
            }
            if (e.full && e.mana >= e.full) { this.cast(e); continue; }
            if (e.cool <= 0) {
                e.cool = 1; e.count++; e.hitT = 0;
                const o = e.target, twice = v.blade && e.d.cls === 'blade' && Math.random() < v.blade / 100;
                if (v.gunner && e.d.cls === 'gunner' && e.count <= 12) e.fast += v.gunner / 100;
                if (e.range > 1) this.send(e, o, () => this.strike(e, o)); else { this.strike(e, o); if (twice) this.strike(e, o); }
                if (e.has.ce) { const q = this.foes(e).filter(q => q !== o && FAR[q.at][e.at] <= e.range + 1)[0]; if (q) this.send(e, q, () => this.hurt(e, q, e.dmg * 0.5 * e.has.ce, 'attack')); }
            }
        }
        const a = this.alive(0).length, b = this.alive(1).length;
        if (!a || !b || this.t > 45) {
            this.over = true;
            const left = side => this.alive(side).reduce((s, e) => s + e.hp / e.max, 0);
            this.winner = a && b ? (left(0) >= left(1) ? 0 : 1) : a ? 0 : 1;
        }
    }
    run(dt = 1 / 30) { while (!this.over) this.step(dt); return this; }
}

// ------------------------------------------------------------------ the lobby

const ODDS = [0, [100, 0, 0, 0, 0], [100, 0, 0, 0, 0], [75, 25, 0, 0, 0], [55, 32, 13, 0, 0], [42, 34, 21, 3, 0], [29, 37, 27, 7, 0], [19, 30, 34, 15, 2], [15, 22, 33, 24, 6], [10, 17, 26, 33, 14]];
const COPIES = [0, 24, 20, 17, 11, 9], NEED = [0, 1, 2, 6, 10, 18, 30, 44, 60];
export const odds = level => ODDS[level], need = level => NEED[level] || 0;
const NAMES = ['Vesper', 'Orin', 'Kestrel', 'Juno', 'Maddox', 'Sable', 'Tamsin', 'Rook', 'Ilya', 'Wren', 'Corvin', 'Nyx', 'Bram', 'Zephyr'];
export const RANKS = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Master', 'Grandmaster'];
// a game is played in stages: 1-1 to 1-4, then seven rounds each. The fourth round of a stage is a carousel, the last one monsters.
export const stageOf = r => r < 5 ? [1, r] : [2 + ((r - 5) / 7 | 0), (r - 5) % 7 + 1];
export const kindOf = r => { const [s, n] = stageOf(r); return s === 1 ? n === 1 ? 'ring' : 'mobs' : n === 4 ? 'ring' : n === 7 ? 'mobs' : 'war'; };

const player = name => ({ name, hp: 100, gold: 6, level: 2, xp: 0, units: [], items: [], augs: [], free: 0, shop: [], locked: false, streak: 0, last: -1, place: 0 });
export function lobby(rank) {
    const w = { v: 2, rank, round: 0, ring: null, augs: null, pool: {}, players: [player('You'), ...shuffle([...NAMES]).slice(0, 7).map(player)], foe: -1 };
    for (const id of SHOP) w.pool[id] = COPIES[UNITS[id].cost];
    for (const p of w.players.slice(1)) p.like = shuffle(Object.keys(TRAITS)).slice(0, 3);
    return w;
}
const living = w => w.players.filter(p => p.hp > 0);

export const room = p => p.level + (p.augs.includes('crowd') ? 1 : 0);
export const myTraits = p => countTraits(board(p), p.augs);
export const board = p => p.units.filter(u => u.s < BOARD), bench = p => p.units.filter(u => u.s >= BOARD);
export const freeBench = p => { for (let s = BOARD; s < BOARD + BENCH; s++) if (!p.units.some(u => u.s === s)) return s; return -1; };
export const price = u => UNITS[u.id].cost * [1, 3, 9][u.star - 1] - (u.star > 1 && UNITS[u.id].cost > 1 ? 1 : 0);

export function deal(w, p) {
    for (const id of p.shop) if (id) w.pool[id]++;
    p.shop = Array.from({ length: 5 }, () => {
        let n = Math.random() * 100, c = 0; while (c < 4 && (n -= ODDS[p.level][c]) >= 0) c++;
        for (let k = c; k >= 0; k--) {
            let total = BY_COST[k].reduce((s, id) => s + w.pool[id], 0) * Math.random();
            for (const id of BY_COST[k]) if (w.pool[id] && (total -= w.pool[id]) < 0) { w.pool[id]--; return id; }
        }
        return null;
    });
}
export function buy(w, p, i) {                      // returns what happened: '', 'bought', or 'star'
    const id = p.shop[i]; if (!id || p.gold < UNITS[id].cost) return '';
    const s = freeBench(p), pair = p.units.filter(u => u.id === id && u.star === 1).length === 2;
    if (s < 0 && !pair) return '';
    p.gold -= UNITS[id].cost; p.shop[i] = null;
    p.units.push({ id, star: 1, items: [], s: s < 0 ? 999 : s });
    return merge(p) ? 'star' : 'bought';
}
function merge(p) {
    let done = false;
    for (let again = true; again;) {
        again = false;
        for (const u of p.units) if (u.star < 3) {
            const same = p.units.filter(o => o.id === u.id && o.star === u.star);
            if (same.length < 3) continue;
            same.sort((a, b) => a.s - b.s);
            const [keep, ...rest] = same;
            p.units = p.units.filter(o => !rest.includes(o));
            keep.star++; keep.fresh = true;
            for (const i of rest.flatMap(o => o.items)) if (!equip(p, keep, i)) p.items.push(i);
            again = done = true; break;
        }
    }
    return done;
}
export function sell(w, p, u) {
    p.units.splice(p.units.indexOf(u), 1); p.gold += price(u); p.items.push(...u.items);
    w.pool[u.id] += [1, 3, 9][u.star - 1];
}
export const rises = (p, id) => { const n = k => p.units.filter(u => u.id === id && u.star === k).length; return n(1) < 2 ? 0 : n(2) < 2 ? 2 : 3; };      // the stars this purchase would make
export function reroll(w, p) { if (p.free) p.free--; else if (p.gold < 2) return false; else p.gold -= 2; deal(w, p); return true; }
export function study(p, n = 4) {                   // experience
    p.xp += n;
    while (p.level < MAX_LEVEL && p.xp >= NEED[p.level]) { p.xp -= NEED[p.level]; p.level++; }
    if (p.level === MAX_LEVEL) p.xp = 0;
}
export function learn(p) { if (p.gold < 4 || p.level >= MAX_LEVEL) return false; p.gold -= 4; study(p); return true; }
export function equip(p, u, i) {                    // true if it fits; two parts join up
    const k = i.length === 1 ? u.items.findIndex(o => o.length === 1) : -1;
    if (k >= 0) { u.items[k] = join(u.items[k], i); return true; }
    if (u.items.length >= 3) return false;
    u.items.push(i); return true;
}
export function put(p, u, s) {                      // move a unit, trading places with whoever is there
    const o = p.units.find(o => o.s === s);
    if (s < BOARD && u.s >= BOARD && !o && board(p).length >= room(p)) return false;
    if (o) o.s = u.s; u.s = s; return true;
}

// ---- the carousel: nine units, each carrying an item. The weakest players choose first, two at a time (all at once at 1-1)

function carousel(w) {
    const [stage] = stageOf(w.round), costs = [[1], [1], [1, 2], [2, 3], [3, 4], [4, 5]][Math.min(stage, 5)], parts = shuffle([...Object.keys(PARTS), ...some(3)]), seen = new Set();
    const offers = parts.map(part => {
        const pool = costs.flatMap(c => BY_COST[c - 1]).filter(id => w.pool[id] && !seen.has(id)), id = pick(pool.length ? pool : SHOP.filter(id => w.pool[id])); seen.add(id);
        return { id, item: stage > 4 || stage === 4 && Math.random() < 0.5 ? pick(Object.keys(ITEMS)) : part, who: -1 };
    });
    const order = living(w).map(p => w.players.indexOf(p)).sort((a, b) => w.players[a].hp - w.players[b].hp || Math.random() - 0.5), turns = [];
    if (stage === 1) turns.push(order); else while (order.length) turns.push(order.splice(0, 2));
    return { offers, turns };
}
export function take(w, i, k) {                     // player i takes offer k
    const o = w.ring.offers[k], p = w.players[i]; if (o.who >= 0) return false;
    o.who = i; w.pool[o.id]--;
    const s = freeBench(p);
    if (s < 0 && !rises(p, o.id)) { w.pool[o.id]++; p.gold += UNITS[o.id].cost; p.items.push(o.item); } else { p.units.push({ id: o.id, star: 1, items: [o.item], s: s < 0 ? 999 : s }); merge(p); }
    return true;
}
export function wish(w, i) {                        // what a rival would take
    const p = w.players[i], n = countTraits(p.units); let best = -1, at = -1;
    w.ring.offers.forEach((o, k) => { if (o.who >= 0) return; const d = UNITS[o.id], v = p.units.filter(u => u.id === o.id).length * 1.5 + (n[d.origin] || 0) * 0.5 + (n[d.cls] || 0) * 0.5 + d.cost * 0.4 + Math.random() * 2; if (v > best) { best = v; at = k; } });
    return at;
}

// ---- the rivals play by the same rules

const worth = u => UNITS[u.id].cost ** 0.75 * [1, 2.1, 4.6][u.star - 1];
function strength(p, team) {
    const n = countTraits(team, p.augs); let k = 1;
    for (const t in n) k += tierOf(t, n[t]) * (p.like?.includes(t) ? 0.13 : 0.1);
    return team.reduce((s, u) => s + worth(u), 0) * k;
}
export function field(p) {                          // the best team this player can make, in sensible places
    const left = [...p.units], team = [];
    while (team.length < room(p) && left.length) {
        let best = 0, at = 0;
        left.forEach((u, i) => { const twin = team.some(o => o.id === u.id) ? 0.7 : 1, v = strength(p, [...team, u]) * twin; if (v > best) { best = v; at = i; } });
        team.push(left.splice(at, 1)[0]);
    }
    const used = new Set(), seat = (u, rows, spread) => {
        let best = 1e9, at = 0;
        for (let s = 0; s < BOARD; s++) if (!used.has(s)) { const c = Math.abs(s % COLS - 3), d = Math.abs((s / COLS | 0) - rows) * 4 + (spread ? -c : c) + Math.random() * 2; if (d < best) { best = d; at = s; } }
        used.add(at); u.s = at;
    };
    const ROW = { guardian: 0, blade: 0, phantom: 2, mender: 3, weaver: 3, gunner: 3 };
    for (const u of team.sort((a, b) => ROW[UNITS[a.id].cls] - ROW[UNITS[b.id].cls])) seat(u, ROW[UNITS[u.id].cls], ROW[UNITS[u.id].cls] > 1);
    left.sort((a, b) => worth(b) - worth(a)).forEach((u, i) => { u.s = BOARD + i; });
    return left;
}
const LEVELS = [2, 2, 2, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6, 6, 7, 7, 7, 7, 7, 8, 8, 8, 8, 8, 8, 8, 9];
export function rival(w, p, skill) {                // skill 0 to 1
    const have = () => countTraits(p.units), copies = id => p.units.filter(u => u.id === id).reduce((s, u) => s + [1, 3, 9][u.star - 1], 0);
    const value = id => {
        const d = UNITS[id], n = have(), c = copies(id); if (c >= 9) return 0;
        const fit = (n[d.origin] || 0) + (n[d.cls] || 0) + (p.like.includes(d.origin) ? 1.5 : 0) + (p.like.includes(d.cls) ? 1.5 : 0);
        return (c ? 3 + c % 3 * 1.6 : 0) + fit * 0.5 + d.cost * (w.round > 10 ? 0.8 : 0.35) + rand(-1, 1) * (1 - skill) * 3;
    };
    const shop = () => {
        for (let i = 0; i < 5; i++) {
            const id = p.shop[i]; if (!id || UNITS[id].cost > p.gold) continue;
            if (value(id) < 2.2 + (p.units.length > p.level + 3 ? 1.2 : p.units.length < p.level ? -2 : 0)) continue;
            if (freeBench(p) < 0) { const worst = bench(p).sort((a, b) => worth(a) + copies(a.id) - worth(b) - copies(b.id))[0]; if (worst) sell(w, p, worst); }
            buy(w, p, i);
        }
    };
    const danger = p.hp < 40, save = danger ? 4 : Math.round(clamp(w.round * 4, 0, 50) * skill), goal = LEVELS[Math.min(w.round, LEVELS.length - 1)];
    shop();
    while (p.level < goal && p.gold >= 4 + save * 0.4) learn(p);
    for (let i = 0; i < 25 && p.gold >= 2 + save; i++) {
        if (p.level < MAX_LEVEL && p.gold > save + 14 && w.round > 12 && Math.random() < 0.35) { learn(p); continue; }
        reroll(w, p); shop();
    }
    field(p);
    const carry = board(p).filter(u => UNITS[u.id].cls !== 'mender').sort((a, b) => worth(b) - worth(a)), tanks = board(p).filter(u => UNITS[u.id].cls === 'guardian').sort((a, b) => worth(b) - worth(a));
    p.items = p.items.filter(i => {
        const list = i.includes('p') && tanks.length ? tanks : i.includes('l') ? [...carry].sort((a, b) => (UNITS[b.id].cls === 'weaver') - (UNITS[a.id].cls === 'weaver')) : carry;
        return !list.some(u => equip(p, u, i));
    });
}

const monsters = r => {
    const team = (id, n, star, row) => Array.from({ length: n }, (_, i) => ({ id, star, items: [], s: row * COLS + 3 + (i % 2 ? -1 : 1) * ((i + 1) / 2 | 0) }));
    const [stage, n] = stageOf(r);
    if (stage === 1) return n === 2 ? team('mote', 2, 1, 1) : n === 3 ? team('mote', 4, 1, 1) : [...team('golem', 1, 1, 0), ...team('mote', 2, 1, 1)];
    return stage === 2 ? team('golem', 3, 1, 1) : stage === 3 ? [...team('treant', 2, 1, 0), ...team('wasp', 4, 2, 1)] : stage === 4 ? [...team('wyrm', 1, 2, 2), ...team('golem', 2, 2, 0)]
        : stage === 5 ? [...team('wyrm', 2, 2, 2), ...team('treant', 3, 2, 0)] : [...team('wyrm', 3, 2, 2), ...team('golem', 4, 3, 0)];
};
export const skillOf = w => clamp(0.02 + w.rank * 0.12, 0, 1);

// the start of a round: income, new shops, the rivals' moves, and who you meet
export function nextRound(w) {
    w.round++; w.pairs = []; w.foe = -1; w.ring = null;
    const pay = {};
    if (kindOf(w.round) === 'ring') { w.ring = carousel(w); return pay; }
    if (isAugRound(w.round)) for (const p of living(w)) { const list = offerAugs(p); if (p === w.players[0]) w.augs = list; else takeAug(w, p, list.find(k => p.like.includes(AUGS[k].trait)) || pick(list)); }
    for (const p of living(w)) {
        if (w.round > 2) {
            const streak = Math.abs(p.streak), bonus = streak >= 6 ? 3 : streak >= 4 ? 2 : streak >= 2 ? 1 : 0, interest = Math.min(p.augs.includes('hoard') ? 7 : 5, p.gold / 10 | 0);
            const extra = p.name !== 'You' && w.rank > 5 ? w.rank - 5 : 0;     // the top ranks need a little help to stay hard
            p.gold += 5 + interest + bonus + (p.streak > 0 ? 1 : 0) + extra; study(p, p.augs.includes('scholar') ? 5 : 2);
            if (p === w.players[0]) Object.assign(pay, { base: 5, interest, streak: bonus, win: p.streak > 0 ? 1 : 0 });
        }
        p.free = p.augs.includes('dice') ? 1 : 0;
        if (p.locked && p.shop.some(Boolean)) p.locked = false; else deal(w, p);
    }
    for (const p of w.players.slice(1)) if (p.hp > 0) rival(w, p, skillOf(w));
    // pairs: nobody meets the same player twice running if it can be helped; an odd one out meets a copy of someone's team
    if (kindOf(w.round) === 'war') {
        const left = shuffle(living(w).map(p => w.players.indexOf(p))).sort((a, b) => (b === 0) - (a === 0));
        while (left.length) {
            const a = left.shift(), others = living(w).map(p => w.players.indexOf(p)).filter(i => i !== a);
            let k = left.findIndex(i => i !== w.players[a].last); if (k < 0) k = 0;
            const ghost = !left.length, b = ghost ? pick(others) : left.splice(k, 1)[0];
            w.pairs.push([a, b, ghost]); w.players[a].last = b; if (!ghost) w.players[b].last = a;
        }
        w.foe = w.pairs[0][1];
    }
    return pay;
}
export const enemyTeam = w => w.foe < 0 ? monsters(w.round) : board(w.players[w.foe]);
export const enemyGrow = w => w.foe < 0 && w.round > 32 ? 1 + (w.round - 32) * 0.1 : 1;
export const fightAugs = w => [w.players[0].augs, w.foe < 0 ? [] : w.players[w.foe].augs];
export const autoFill = p => {                      // empty places are taken from the bench, best first
    for (const u of bench(p).sort((a, b) => worth(b) - worth(a))) {
        if (board(p).length >= room(p)) return;
        const back = ['gunner', 'weaver', 'mender', 'phantom'].includes(UNITS[u.id].cls), rows = back ? [3, 2, 1, 0] : [0, 1, 2, 3];
        const s = rows.flatMap(r => [3, 2, 4, 1, 5, 0, 6].map(c => r * COLS + c)).find(s => !p.units.some(o => o.s === s));
        u.s = s;
    }
};

function result(w, p, won, left) {
    p.streak = won ? Math.max(1, p.streak + 1) : Math.min(-1, p.streak - 1);
    if (won) return 0;
    const hit = [0, 1, 3, 6, 9, 12, 16, 20][Math.min(stageOf(w.round)[0], 7)] + Math.min(left, 10);
    p.hp = Math.max(0, p.hp - hit); return hit;
}
// the end of a round: your fight is done, so the others' fights are played out of sight
export function endRound(w, fight) {
    const me = w.players[0], won = fight.winner === 0, out = { won, hit: 0, loot: [] }, size = f => f.alive(f.winner).filter(e => e.id !== 'wasp').length;
    const before = living(w);
    if (w.foe < 0) {
        out.hit = result(w, me, won, size(fight) >> 1);
        for (const p of before) {
            const [stage, n] = stageOf(w.round), loot = some(stage > 1 ? 2 : 1).map(item => ({ item })), one = pick(BY_COST[0]);
            if (n > 2) loot.push({ gold: stage > 1 ? 3 + stage : n - 1 });
            if (stage > 3) loot.push({ item: pick(Object.keys(ITEMS)) });
            if (n === 4 && stage === 1 && freeBench(p) >= 0 && w.pool[one]) { w.pool[one]--; loot.push({ unit: one }); }
            for (const o of loot) { if (o.item) p.items.push(o.item); if (o.gold) p.gold += o.gold; if (o.unit) { p.units.push({ id: o.unit, star: 1, items: [], s: freeBench(p) }); merge(p); } }
            if (p === me) out.loot = loot; else p.streak = Math.max(1, p.streak + 1);
        }
    } else for (const [a, b, ghost] of w.pairs) {
        const A = w.players[a], B = w.players[b], f = a === 0 ? fight : new Fight(board(A), board(B), undefined, 1, [A.augs, B.augs]).run();
        const hit = result(w, A, f.winner === 0, size(f)); if (a === 0) out.hit = hit;
        if (!ghost) result(w, B, f.winner === 1, size(f));
    }
    // whoever fell this round shares out the places, the healthier before the round the better
    const fell = before.filter(p => p.hp <= 0), still = living(w).length;
    fell.forEach((p, i) => { p.place = still + fell.length - i; if (p !== me) { for (const u of p.units) w.pool[u.id] += [1, 3, 9][u.star - 1]; p.units = []; } for (const id of p.shop) if (id) w.pool[id]++; p.shop = []; });
    if (me.hp > 0 && still === 1) me.place = 1;
    out.fell = fell.filter(p => p !== me).map(p => p.name);
    return out;
}
