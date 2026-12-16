// Everything in Colossus that has a shape: your ship in its eight forms, its attachments,
// the enemies and the rocks. Seen from behind: x is sideways, y is up, z points at the camera.
import { bake, prism, plate, box, ngon, sym, move, both, flip } from './ink.js';

export const PARTS = {
    cannon:   { name: 'Cannon', max: 14, note: n => n < 7 ? 'One more barrel' : 'Heavier shells' },
    spread:   { name: 'Side guns', max: 10, note: () => 'Hit more targets at once' },
    missile:  { name: 'Missiles', max: 12, note: () => 'Seek the toughest enemy' },
    laser:    { name: 'Lance', max: 10, note: () => 'A beam that cuts through' },
    drone:    { name: 'Drone', max: 8, note: n => n < 6 ? 'A wingman that shoots' : 'Stronger drones' },
    thruster: { name: 'Thruster', max: 8, note: () => 'Dodge faster' },
    shield:   { name: 'Shield', max: 12, note: () => 'Stops more, refills faster' },
    armour:   { name: 'Armour', max: 14, note: () => 'More hull, full repair' },
    reactor:  { name: 'Reactor', max: 8, note: () => 'Stronger overdrive' },
};
export const WEAPONS = ['cannon', 'spread', 'missile', 'laser', 'drone'], SUPPORT = ['thruster', 'shield', 'armour', 'reactor'];

// attachments needed, and the name of the form
export const FORMS = [[0, 'Dart'], [3, 'Fighter'], [8, 'Gunship'], [14, 'Walker'], [24, 'Titan'], [38, 'Beast'], [56, 'Dragon'], [78, 'Colossus']];
export const formOf = total => FORMS.reduce((f, [need], i) => total >= need ? i : f, 0);

// ------------------------------------------------------------------ enemies, facing you
const GAP = 0.09;
export const KINDS = {
    drone:    { hp: 1, r: 0.8, score: 10, fire: 'aimed', body: plate(sym([[0, -0.55], [0.45, 0.1], [0.75, 0.55], [0.25, 0.28], [0, 0.42]]), -0.22, 0.22, 0.55), eye: ngon(3, 0.16) },
    crab:     { hp: 2.2, r: 0.95, score: 20, fire: 'pair', body: plate(ngon(6, 0.55, 0.52), -0.3, 0.3, 0.6), wing: plate([[0.5, 0.1], [1, 0.5], [1.15, -0.1], [0.9, -0.5], [0.8, 0]], -0.12, 0.12, 0.8), eye: ngon(4, 0.18) },
    star:     { hp: 1.8, r: 0.85, score: 25, fire: 'fan', body: plate(ngon(8, 0.85, 0, 0.5), -0.15, 0.15, 0.7), eye: ngon(4, 0.26), spin: 1.2 },
    diver:    { hp: 1.3, r: 0.8, score: 25, fire: 'aimed', dives: true, body: plate(sym([[0, -0.85], [0.2, -0.1], [0.3, 0.3], [0, 0.6]]), -0.2, 0.3, 0.5), wing: plate([[0.22, 0], [0.95, 0.55], [0.8, 0.1], [0.28, -0.3]], -0.05, 0.05) },
    weaver:   { hp: 1.1, r: 0.8, score: 20, fire: 'aimed', body: plate(sym([[0, -0.3], [0.3, -0.12], [0.3, 0.18], [0, 0.36]]), -0.3, 0.4, 0.4), wing: plate([[0.3, 0.1], [1.05, 0.45], [0.9, 0], [0.3, -0.12]], -0.05, 0.05), eye: ngon(3, 0.12) },
    splitter: { hp: 2, r: 0.85, score: 20, fire: 'aimed', splits: 3, body: [...plate(ngon(4, 0.85), -0.3, 0.3, 0.6), ...plate(ngon(4, 0.4, 0.785), -0.35, 0.35)], spin: 0.7 },
    shard:    { hp: 0.5, r: 0.55, score: 8, fire: 'aimed', body: plate(ngon(3, 0.5), -0.15, 0.15, 0.5), spin: 4 },
    warder:   { hp: 2.8, r: 0.9, score: 40, fire: 'none', wards: 3.4, body: [...plate(ngon(6, 0.85), -0.2, 0.2, 0.85), ...plate(ngon(6, 0.5), -0.25, 0.25)], spin: -0.8, eye: ngon(6, 0.2) },
    bomber:   { hp: 3.2, r: 1.05, score: 40, fire: 'ring', body: [...plate(sym([[0, -0.4], [0.7, -0.5], [1, 0.1], [0.5, 0.6], [0, 0.5]]), -0.35, 0.35, 0.7), ...box(0, -0.6, 0, 0.5, 0.3, 0.5)], eye: ngon(5, 0.2) },
    sniper:   { hp: 2, r: 0.8, score: 40, fire: 'beam', body: plate(sym([[0, -1.1], [0.38, 0], [0, 1.1]]), -0.2, 0.2, 0.6), eye: ngon(8, 0.3) },
    carrier:  { hp: 8, r: 1.7, score: 100, fire: 'launch', body: [...plate(sym([[0, -0.6], [1, -0.5], [1.8, 0.1], [1.3, 0.55], [0.4, 0.4], [0, 0.8]]), -0.5, 0.5, 0.75), ...both(box(0.8, 0, 0.4, 0.4, 0.3, 0.5))], eye: ngon(6, 0.3) },
    rock:     { hp: 1.5, r: 1, score: 6, fire: 'none' },
};
for (const k of Object.values(KINDS)) {
    const grow = e => e.map((v, i) => i < 6 ? v * 1.3 : v);
    k.r *= 1.3;
    if (k.body) k.shape = bake(k.body.map(grow), GAP);
    if (k.wing) { k.right = bake(k.wing.map(grow), GAP); k.left = bake(flip(k.wing.map(grow)), GAP); }
    if (k.eye) k.core = bake(plate(k.eye, 0.3, 0.45, 0.6).map(grow), 0.07);
}
export const ROCKS = [5, 6, 7].map(n => bake(prism(ngon(n, 0.9).map(([x, z], i) => [x * (0.75 + (i * 37 % 10) / 22), z * (0.75 + (i * 53 % 10) / 22)]), -0.6, 0.55, 0.62, 0.1), GAP));

export const SECTORS = [
    ['First contact', ['drone']], ['Claws', ['drone', 'crab', 'diver']], ['Crossfire', ['star', 'drone', 'crab', 'diver']],
    ['The swarm', ['weaver', 'diver', 'star', 'crab']], ['Fracture', ['splitter', 'crab', 'star', 'diver']], ['Phalanx', ['warder', 'crab', 'splitter', 'star']],
    ['Heavy weather', ['bomber', 'diver', 'splitter', 'warder']], ['Long sight', ['sniper', 'star', 'crab', 'warder']],
    ['Mothership', ['carrier', 'bomber', 'diver', 'sniper']], ['The last line', ['sniper', 'carrier', 'bomber', 'warder', 'splitter', 'star', 'crab']],
];
export const BOSSES = [
    { name: 'Sentinel', sides: 3, star: 1, guns: 2, moves: ['fan'] },
    { name: 'Pincer', sides: 6, star: 1, guns: 2, moves: ['fan', 'ring'] },
    { name: 'Nova', sides: 10, star: 0.55, guns: 4, moves: ['ring', 'spiral'] },
    { name: 'Hive', sides: 5, star: 1, guns: 4, moves: ['launch', 'fan', 'spiral'] },
    { name: 'Bastion', sides: 8, star: 1, guns: 6, moves: ['wall', 'fan', 'ring'] },
    { name: 'Tempest', sides: 6, star: 0.5, guns: 4, moves: ['spiral', 'beam', 'ring'] },
    { name: 'Leviathan', sides: 12, star: 0.75, guns: 6, moves: ['wall', 'launch', 'spiral'] },
    { name: 'Warden', sides: 4, star: 1, guns: 6, moves: ['beam', 'wall', 'fan', 'ring'] },
    { name: 'Eclipse', sides: 16, star: 0.8, guns: 8, moves: ['spiral', 'beam', 'wall', 'launch'] },
    { name: 'The other you', sides: 0, guns: 8, moves: ['beam', 'spiral', 'wall', 'launch', 'ring', 'fan'] },       // your own final form
];
export function bossShapes({ sides, star }, r, i) {
    const arm = plate([[r * 1.1, 0.5], [r * 2.1, 1.4], [r * 2.4, 0], [r * 1.9, -0.9], [r * 1.6, 0]], -0.25, 0.25, 0.8);
    return [
        bake(plate(ngon(sides, r * 1.25, 0, star), -0.5, 0.5, 0.8), 0.11),
        bake(plate(ngon(sides, r * 0.85, 0.3, star), -0.7, 0.7, 0.75), 0.11),
        bake([...plate(ngon(Math.max(sides, 6), r * 0.45), -0.9, 0.9, 0.7), ...plate(ngon(3 + i % 4, r * 0.25), 0.9, 1.1)], 0.1),
        bake(both(arm), 0.12),
    ];
}

// ------------------------------------------------------------------ your ship
// Pieces { shape, at, motion, lit } around the glowing core at 0. n = attachments owned, f = form,
// thin = how far apart the points are (small screens need fewer).
export function build(n, f, thin = 1) {
    let lit = 1, gap = f > 4 ? 0.034 : 0.042;                       // the outline is bright and fine, what is bolted on is dimmer
    const out = [], add = (edges, at = [0, 0, 0], motion = null) => out.push({ shape: bake(edges, gap * thin), at, motion, lit });
    const pair = (edges, at = [0, 0, 0], motion = null) => { add(edges, at, motion); add(flip(edges), [-at[0], at[1], at[2]], motion && { ...motion, side: -1 }); };
    const mech = f >= 3;
    if (!mech) {
        add([...prism(sym([[0, -1.2], [0.2, -0.4], [0.3, 0.45], [0.18, 0.7]]), -0.14, 0.16, 0.55), ...prism(sym([[0, -0.6], [0.1, -0.2], [0.08, 0.2]]), 0.16, 0.3, 0.5)]);
        pair(prism([[0.28, -0.15], [0.85 + f * 0.35, 0.4], [0.85 + f * 0.35, 0.62], [0.28, 0.5]], -0.03, 0.04));
        pair(move(prism([[-0.03, 0], [0.03, 0], [0.03, 0.45], [-0.03, 0.45]], 0, 0.5 + f * 0.12, 0.5, 0.15), 0.3, 0.06, 0.2));
        if (f > 1) { pair(box(0.62, 0.02, 0.1, 0.3, 0.3, 0.8)); pair(prism([[0.3, 0.3], [1, 0.75], [1, 0.9], [0.3, 0.8]], -0.3, -0.24)); }
    } else {
        // chest, waist and hips; backpack; head; shoulders; legs; small wings
        add([...prism([[-0.38, -0.22], [0.38, -0.22], [0.46, 0.05], [0.3, 0.26], [-0.3, 0.26], [-0.46, 0.05]], -0.28, 0.5, 1.45), ...prism(ngon(6, 0.27), -0.55, -0.28, 1.1), ...prism([[-0.36, -0.2], [0.36, -0.2], [0.3, 0.22], [-0.3, 0.22]], -0.78, -0.55, 0.8)]);
        add([...box(0, 0.22, 0.42, 0.5, 0.5, 0.22), ...box(0, 0.22, 0.42, 0.28, 0.28, 0.24)]);
        add([...prism(ngon(6, 0.19), 0.62, 0.95, 0.75), ...plate([[-0.04, 0.9], [0.04, 0.9], [0, 1.25]], -0.1, 0.2)], [0, 0, 0], { kind: 'head' });
        pair([...prism([[0.62, -0.28], [1.1, -0.22], [1.1, 0.24], [0.62, 0.28]], 0.3, 0.72, 0.7), ...plate([[0.7, 0.6], [1.25, 0.95], [1.12, 0.42]], -0.16, 0.16)]);
        pair([...prism([[-0.15, -0.16], [0.15, -0.16], [0.15, 0.16], [-0.15, 0.16]], -0.5, 0.05, 1.35), ...prism([[-0.34, -0.26], [0.34, -0.26], [0.26, 0.26], [-0.26, 0.26]], -1.15, -0.5, 0.6), ...prism([[-0.24, -0.5], [0.24, -0.5], [0.3, 0.26], [-0.3, 0.26]], -1.32, -1.15, 0.85), ...plate([[0.1, -0.45], [0.42, -0.2], [0.3, -0.6]], -0.1, 0.1)], [0.36, -0.75, 0], { kind: 'leg' });
        pair(plate([[0.3, 0.45], [1.5 + f * 0.06, 1.15], [1.75 + f * 0.08, 0.7], [1.2, 0.4], [0.3, 0.1]], 0.3, 0.36), [0, 0, 0.02], { kind: 'wing', amp: 0.1 });
    }
    if (f >= 4) {                                   // arms with claws
        const arm = [...box(0, -0.3, 0, 0.24, 0.5, 0.24), ...box(0, -0.58, -0.3, 0.34, 0.34, 0.8)];
        for (const [x, y] of [[-0.12, -0.5], [0.12, -0.5], [0, -0.72]]) arm.push(...move(prism([[-0.05, 0.1], [0.05, 0.1], [0, -0.5]], -0.05, 0.05, 0.6), x, y, -0.7));
        pair(arm, [0.95, 0.3, 0], { kind: 'arm' });
    }
    if (f >= 5) {                                   // horns, tail, spines
        pair([...plate([[0.12, 0.85], [0.6, 1.5], [0.42, 1.5], [0.06, 1.0]], -0.06, 0.06), ...plate([[0.16, 0.75], [0.45, 0.95], [0.16, 0.9]], -0.06, 0.06)], [0, 0, 0], { kind: 'head' });
        for (let i = 0; i < 9; i++) add(i < 8 ? prism(ngon(5, 0.2 - i * 0.015), -0.13, 0.13, 0.75) : plate([[0, 0.2], [0.3, -0.1], [0, -0.75], [-0.3, -0.1]], -0.04, 0.04), [0, 0, 0], { kind: 'tail', i });
        for (let i = 0; i < 4; i++) add(plate([[-0.05, 0], [0.05, 0], [0, 0.34]], 0, 0.3), [0, 0.5 - i * 0.28, 0.5]);
    }
    if (f >= 6) for (let i = 0; i < 4; i++) {       // great wings, one blade at a time
        const a = 1.0 - i * 0.44, l = 2.7 - i * 0.3, c = Math.cos(a), s = Math.sin(a);
        lit = 1.9;
        pair(plate([[0, 0.08], [c * l * 0.5 - s * 0.3, s * l * 0.5 + c * 0.3], [c * l, s * l], [c * l * 0.6 + s * 0.16, s * l * 0.6 - c * 0.16], [0.05, -0.08]], -0.03, 0.03), [0.4, 0.35, 0.5 + i * 0.05], { kind: 'wing', amp: 0.2 + i * 0.05, lag: i * 0.35 });
    }
    lit = 1;
    if (f >= 7) {                                   // halo and a second pair of arms
        add([...plate(ngon(16, 1.25), -0.05, 0.05), ...plate(ngon(16, 1.5, 0, 0.86), -0.02, 0.02)], [0, 0.55, 0.75], { kind: 'spin', rate: 0.35 });
        pair([...box(0, -0.2, -0.1, 0.18, 0.4, 0.18), ...box(0, -0.42, -0.45, 0.24, 0.24, 0.8), ...prism([[-0.14, -0.8], [0.14, -0.8], [0, -1.4]], -0.5, -0.34, 0.5)], [0.72, -0.2, 0.1], { kind: 'arm', lag: 1.5 });
    }

    // the attachments
    lit = mech ? 0.55 : 0.8; gap = 0.055;
    for (let i = 0; i < 1 + Math.min(n.cannon, 7); i++) {
        const big = 0.1 + Math.max(n.cannon - 7, 0) * 0.008, [x, y] = barrel(i, f);
        add([...box(0, 0, 0, big * 1.7, big * 1.7, 0.4), ...box(0, 0, -0.6, big, big, 0.9)], [x, y, i ? -0.2 : -0.35], { kind: 'recoil' });
    }
    for (let i = 0; i < Math.ceil(n.spread / 2); i++) pair(plate(ngon(6, 0.11 + n.spread * 0.004), -0.5, 0.15, 0.7), [(mech ? 1.2 : 0.7) + i * 0.2, (mech ? 0.1 : -0.1) - i * 0.12, 0]);
    for (let i = 0; i < Math.ceil(n.missile / 3); i++) pair([...box(0, 0, 0, 0.26, 0.2, 0.4), ...box(-0.06, 0, 0, 0.08, 0.1, 0.44), ...box(0.06, 0, 0, 0.08, 0.1, 0.44)], [0.36 + (i > 1 ? 0.3 : 0), (mech ? 0.72 : 0.24) + i % 2 * 0.24, 0.25]);
    if (n.laser) add([...plate(ngon(8, 0.11 + n.laser * 0.012), -1.4, 0.1, 0.6), ...plate(ngon(8, 0.2 + n.laser * 0.012), -0.5, -0.35)], [0, mech ? -0.42 : -0.3, -0.2]);
    for (let i = 0; i < Math.ceil(n.thruster / 2); i++) pair(plate(ngon(7, 0.12 + n.thruster * 0.006), 0, 0.32, 1.35), mech ? [0.18 + i % 2 * 0.3, 0.42 - (i >> 1) * 0.42, 0.5] : [0.16 + i * 0.24, 0, 0.6]);
    for (let i = 0; i < n.armour; i++) {
        const row = i >> 1, p = plate(ngon(6, 0.15), 0.04, 0.1, 0.7);
        if (i % 2) pair(p, mech ? [0.5 - row % 3 * 0.12, 0.3 - row * 0.2, 0.3] : [0.2 + row * 0.14, 0.08, 0.3 + row % 2 * 0.2]);
        else add(p, mech ? [0, 0.42 - row * 0.2, 0.5] : [0, 0.14 + row * 0.05, 0.4 - row * 0.1]);
    }
    if (n.reactor) add([...plate(ngon(8, 0.26 + n.reactor * 0.02), -0.04, 0.04), ...plate(ngon(4, 0.26 + n.reactor * 0.02, 0.4), -0.02, 0.02)], [0, mech ? 0.2 : 0.08, mech ? 0.6 : 0.74], { kind: 'spin', rate: 1.6 });
    return out;
}
// where barrel i sits: one in the middle, the rest spreading outwards in pairs
export function barrel(i, f) {
    const mech = f >= 3, side = i % 2 ? 1 : -1, k = i + 1 >> 1;
    if (!i) return [0, mech ? -0.1 : -0.16];
    return [side * ((mech ? 0.62 : 0.34) + (k - 1) * (mech ? 0.3 : 0.2)), mech ? (k % 2 ? 0.78 : 0.06) : 0.02];
}

// ------------------------------------------------------------------ small things
export const DRONE = bake([...plate(ngon(4, 0.22), -0.2, 0.2, 0.4), ...both(plate([[0.18, 0.04], [0.42, 0.14], [0.18, -0.04]], -0.05, 0.05))], 0.05);
export const CRATE = bake([...plate(ngon(6, 0.62), -0.08, 0.08), ...plate(ngon(6, 0.5), -0.08, 0.08)], 0.05);
export const BONUS = {
    repair: bake(plate([[-0.1, 0.3], [0.1, 0.3], [0.1, 0.1], [0.3, 0.1], [0.3, -0.1], [0.1, -0.1], [0.1, -0.3], [-0.1, -0.3], [-0.1, -0.1], [-0.3, -0.1], [-0.3, 0.1], [-0.1, 0.1]], -0.06, 0.06), 0.05),
    surge: bake(plate([[0.05, 0.4], [-0.2, -0.05], [0, -0.05], [-0.05, -0.4], [0.2, 0.05], [0, 0.05]], -0.06, 0.06), 0.05),
};
const icons = {
    cannon: [...plate(ngon(4, 0.3, 0.785), -0.1, 0.1), ...plate(ngon(8, 0.12), -0.1, 0.3)],
    spread: [0, 2.1, 4.2].flatMap(a => move(plate(ngon(5, 0.11), -0.1, 0.1), Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0)),
    missile: [...plate([[0, 0.36], [0.1, 0.15], [0.1, -0.2], [-0.1, -0.2], [-0.1, 0.15]], -0.06, 0.06), ...both(plate([[0.1, -0.05], [0.22, -0.28], [0.1, -0.2]], -0.02, 0.02))],
    laser: [...plate([[-0.04, 0.38], [0.04, 0.38], [0.04, -0.38], [-0.04, -0.38]], -0.04, 0.04), ...plate(ngon(8, 0.18), -0.04, 0.04)],
    drone: plate(ngon(8, 0.34, 0, 0.45), -0.08, 0.08, 0.7),
    thruster: [...plate([[-0.12, 0.25], [0.12, 0.25], [0.24, -0.1], [-0.24, -0.1]], -0.08, 0.08), ...plate([[-0.1, -0.15], [0.1, -0.15], [0, -0.38]], -0.02, 0.02)],
    shield: plate([[0, 0.34], [0.28, 0.2], [0.24, -0.12], [0, -0.36], [-0.24, -0.12], [-0.28, 0.2]], -0.06, 0.06, 0.8),
    armour: [...plate(ngon(6, 0.18), -0.06, 0.06, 0.8), ...both(move(plate(ngon(6, 0.12), -0.05, 0.05, 0.8), 0.25, 0.14, 0))],
    reactor: [...plate(ngon(8, 0.3), -0.04, 0.04), ...plate(ngon(8, 0.14), -0.08, 0.08)],
};
export const ICONS = Object.fromEntries(Object.entries(icons).map(([id, edges]) => [id, bake(edges, 0.045)]));
