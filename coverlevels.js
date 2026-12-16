// The stages of Duck and Cover. A stage is a row of sections, each measured in metres from where you enter it: [to the right, forward].
// up: where those on a walkway come from: behind a screen at its end, and past which corner; without it they climb. Everybody else
// starts at the nearest place to the one given that you cannot see.
// zone: how far you may walk to either side and forward. spots: where they take cover. waves: who comes, to which spot, from where.
const RED = [0.80, 0.28, 0.22], BLUE = [0.34, 0.50, 0.80], GREEN = [0.36, 0.66, 0.48], OCHRE = [0.95, 0.66, 0.28], GREY = [0.8, 0.82, 0.85], DARK = [0.35, 0.36, 0.42];

// things to build with
const crate = (b, r, f, s = 1.15, y = 0, yaw = 0) => b.box(r, f, s, s, s, 'crate', { y, yaw, fit: true });
const block = (b, r, f, w = 2.2, yaw = 0, h = 1.1) => { b.box(r, f, w, h, 0.55, 'concrete', { yaw }); b.box(r, f, w + 0.04, 0.16, 0.6, 'hazard', { y: h - 0.22, yaw, solid: false, m: 0.6 }); };
const can = (b, r, f, along, tint, y = 0) => b.box(r, f, 2.5, 2.6, 6.2, 'container', { y, yaw: along ? 0 : Math.PI / 2, tint, m: 2.6 });
const pillar = (b, r, f, h, tile, s = 0.9) => { b.box(r, f, s, h, s, tile); b.box(r, f, s * 1.35, 0.35, s * 1.35, tile, { solid: false }); b.box(r, f, s * 1.35, 0.35, s * 1.35, tile, { y: h - 0.35, solid: false }); };
const table = (b, r, f, w = 2.4, yaw = 0) => { b.box(r, f, w, 1.1, 0.16, 'planks', { yaw, m: 1.2 }); b.box(r, f, w * 0.9, 0.12, 0.5, 'planks', { yaw, tint: DARK, solid: false }); };
const sacks = (b, r, f, w = 2.4, yaw = 0) => { b.box(r, f, w, 0.55, 0.8, 'planks', { yaw, tint: [1.0, 0.95, 0.75], m: 0.7 }); b.box(r, f, w * 0.92, 0.5, 0.6, 'planks', { y: 0.55, yaw, tint: [0.92, 0.86, 0.68], m: 0.7 }); };
const shelf = (b, r, f, along = true) => { b.box(r, f, 0.7, 3.2, 3.6, 'planks', { yaw: along ? 0 : Math.PI / 2, tint: [0.7, 0.55, 0.45], m: 1.1 }); };
function truck(b, r, f, yaw, tint) {
    const at = (x, z) => [r + x * Math.cos(yaw) - z * Math.sin(yaw), f + x * Math.sin(yaw) + z * Math.cos(yaw)], part = (x, z, w, h, d, t, o) => b.box(...at(x, z), w, h, d, t, { yaw, ...o });
    part(0, 2.6, 2.2, 1.5, 1.7, 'plain', { y: 0.55, tint }); part(0, 2.4, 2, 0.75, 1.2, 'plain', { y: 2.05, tint: [0.14, 0.18, 0.26], solid: false }); part(0, 2.35, 2.1, 0.12, 1.3, 'plain', { y: 2.8, tint, solid: false }); part(0, -0.6, 2.3, 2.3, 4.3, 'container', { y: 0.75, tint: GREY });
    for (const [x, z] of [[-1, 2.6], [1, 2.6], [-1, -1.8], [1, -1.8]]) part(x, z, 0.3, 0.85, 0.85, 'plain', { tint: [0.08, 0.08, 0.09], solid: false }); for (const x of [-0.75, 0.75]) part(x, 3.47, 0.35, 0.22, 0.05, 'plain', { y: 1, tint: [1.5, 1.4, 0.9], solid: false });
}
const lift = (b, r, f, yaw = 0) => { b.box(r, f, 1.2, 0.9, 1.9, 'plain', { tint: OCHRE, y: 0.2, yaw }); b.box(r, f, 1.1, 0.1, 1.3, 'plain', { tint: DARK, y: 2.0, yaw, solid: false }); for (const x of [-0.5, 0.5]) b.box(r + x, f, 0.08, 1, 1.2, 'plain', { tint: DARK, y: 1.1, yaw, solid: false }); };
const windows = (b, r, f0, f1, y, tile = 'window', w = 1.6, h = 1.6, step = 4) => { for (let f = f0; f <= f1; f += step) b.box(r, f, 0.5, h, w, tile, { y, fit: true, solid: false, tint: [1.3, 1.3, 1.3] }); };

// between two rooms, from f0 to f1
const passage = (b, f0, f1, tile, floor, w = 2, h = 4) => { b.floor(-w, f0, w, f1, floor); b.floor(-w, f0, w, f1, 'planks', { y: h, tint: DARK }); for (const s of [-1, 1]) b.wall(s * w, f0, s * w, f1, h, tile); };

const HARBOUR = {
    name: 'The harbour', look: { sky: 0, fog: [0.42, 0.22, 0.25], haze: [26, 95], amb: [1.06, 0.90, 0.84] }, tone: [1.10, 0.92, 0.84],
    sections: [
        { time: 90, zone: [4.6, 8], exit: [0, 35],
            build(b) {
                b.floor(-8, -9, 14, 47, 'concrete'); b.floor(-90, -60, -8, 130, 'plain', { y: -1.6, tint: [0.30, 0.17, 0.24], cut: 12 }); b.box(-8.1, 19, 0.5, 1.6, 56, 'concrete', { y: -1.6, tint: DARK, solid: false });
                for (let f = -6; f < 44; f += 7) b.box(-7.5, f, 0.5, 0.6, 0.5, 'rust');
                [RED, BLUE, OCHRE, GREEN, RED].forEach((c, i) => { can(b, 9.6, -4 + i * 8.4, true, c); if (i % 2) can(b, 9.6, -4 + i * 8.4, true, [BLUE, GREEN, RED][i >> 1], 2.6); can(b, 12.6, i * 8.4, true, GREY, 0); can(b, 12.6, i * 8.4, true, c, 2.6); });
                b.box(-25, 18, 11, 9, 52, 'rust', { y: -2, tint: [0.75, 0.42, 0.42], solid: false, m: 5, cut: 6 }); b.box(-25, 4, 9, 7, 10, 'hangar', { y: 7, solid: false, m: 4 }); for (const y of [9, 11.4]) b.box(-20.4, 4, 0.2, 1, 8.6, 'window', { y, solid: false, m: 1.2 }); b.box(-25, 2, 3, 4, 3, 'plain', { y: 14, tint: RED, solid: false });
                can(b, -4.9, 37, false, BLUE); can(b, 4.9, 37, false, OCHRE); can(b, 4.6, 37, false, RED, 2.6); b.wall(-8, -8.5, 8, -8.5, 3, 'container', { tint: GREEN });
                crate(b, -2.6, 4.2, 1.2); crate(b, -1.4, 4.3, 1.1); block(b, 2.4, 5.2); crate(b, 4.6, 2.4, 1.3); crate(b, 4.6, 2.4, 1, 1.3, 0.3);
                crate(b, -3.2, 13, 1.2); crate(b, 3.4, 15, 1.2); crate(b, 4.6, 15.1, 1.1); block(b, -0.4, 20, 2.4); crate(b, -5.4, 19, 1.3); crate(b, -5.4, 19, 1, 1.3, 0.2); crate(b, 6, 22.5, 1.3); block(b, 2.8, 26, 2.4); lift(b, -3.6, 26, 0.6);
            },
            spots: [[-3.2, 14.1], [3.4, 16.1], [-0.4, 20.8], [-5.4, 20.1], [6, 23.6], [2.8, 26.8], [-3.6, 27.6]], barrels: [[1.2, 14.2], [-2, 19.4], [4.6, 25.6]],
            waves: [[['grunt', 0, [-2, 34]], ['grunt', 1, [7.4, 19], 0.8], ['grunt', 2, [0.5, 35], 1.6]],
                [['crate', [-6, 17], [7, 17]], ['grunt', 3, [-6, 34]], ['grunt', 4, [7.2, 27], 0.6], ['elite', 5, [0, 35], 1.4]],
                [['grunt', [9.4, 12.8], 0, 0, 2.6], ['elite', 2, [0.5, 35], 0.5], ['grunt', 0, [-7, 30], 1], ['grunt', 6, [0, 35], 1.5]]] },
        { time: 95, zone: [3.4, 8], exit: [0, 37],
            build(b) {
                b.floor(-12, -2, 12, 40, 'asphalt'); const c = [BLUE, RED, GREEN, OCHRE, GREY, RED];
                for (let i = 0; i < 6; i++) { const f = 1 + i * 6.6; can(b, -6, f, true, c[i]); can(b, 6, f + 1, true, c[5 - i]); if (i !== 2 && i !== 4) can(b, -6, f, true, c[(i + 2) % 6], 2.6); if (i !== 3 && i !== 1) can(b, 6, f + 1, true, c[(i + 1) % 6], 2.6); }
                b.box(0, 20, 0.5, 14, 0.5, 'plain', { tint: OCHRE, solid: false, y: 9 }); for (const r of [-9, 9]) b.box(r, 24, 0.9, 17, 0.9, 'plain', { tint: OCHRE, solid: false }); b.box(0, 24, 20, 1.2, 1.4, 'plain', { tint: OCHRE, y: 16, solid: false }); can(b, 0, 24, false, RED, 9);
                crate(b, -2.6, 3.4); crate(b, -1.5, 3.5, 1.1); crate(b, 2.2, 5.6, 1.2); crate(b, 3.2, 5.4, 1.1); crate(b, 3, 5.5, 0.9, 1.15, 0.4); block(b, -2.3, 7.6, 2);
                lift(b, 1.6, 14); crate(b, -2.8, 13, 1.2); crate(b, -2.2, 19, 1.3); block(b, 1.6, 21, 2.2); crate(b, -3.4, 27, 1.3); crate(b, 2.8, 28, 1.3); crate(b, 2.8, 28, 1, 1.3, 0.5);
            },
            spots: [[-2.8, 14.1], [1.6, 15.6], [-2.2, 20.2], [1.6, 21.8], [-3.4, 28.2], [2.8, 29.2]], barrels: [[3.6, 13], [-3.6, 18.6], [0.2, 25]],
            waves: [[['grunt', 0, [0, 38]], ['grunt', 3, [0, 38], 0.6], ['grunt', [-5, 14.2], 0, 0.4, 2.6]],
                [['claw', [0, 6], [0, 38]], ['elite', 2, [1, 38], 1], ['grunt', [5, 21.8], 0, 0.8, 2.6], ['crate', [4, 19], [-4, 19], 1.6]],
                [['riot', [0, 12], [0, 38]], ['grunt', 4, [0, 38], 0.6], ['grunt', 5, [0.6, 38], 1.2], ['grunt', [-5, 27.4], 0, 1, 2.6]],
                [['claw', [0, 6], [-1, 38]], ['claw', [0, 6], [1, 38], 1.6], ['elite', 1, [0, 38], 0.4], ['elite', 2, [0, 38], 1.4]]] },
        { time: 105, up: [[10.3, 28.9]], zone: [6, 9], exit: [0, 42],
            build(b) {
                b.tone = [0.80, 0.70, 0.70]; b.floor(-11, 0, 11, 34, 'concrete'); b.floor(-11, 0, 11, 34, 'rust', { y: 7.4, tint: DARK });
                b.wall(-11, 0, -11, 34, 7.4, 'brick'); b.wall(11, 0, 11, 34, 7.4, 'brick'); for (const s of [-1, 1]) { b.wall(s * 2.4, 0, s * 11, 0, 7.4, 'brick'); b.wall(s * 2.4, 34, s * 11, 34, 7.4, 'brick'); windows(b, s * 10.95, 4, 32, 4.4); } b.box(0, 0, 4.8, 4, 0.4, 'shutter', { y: 3.4, fit: true }); b.box(0, 34, 4.8, 4, 0.4, 'shutter', { y: 3.4, fit: true });
                for (const f of [8, 17, 26]) { b.box(0, f, 22, 0.3, 0.3, 'plain', { y: 7, tint: DARK, solid: false }); for (const r of [-5, 5]) b.box(r, f, 1, 0.15, 1, 'plain', { y: 6.5, tint: [1.9, 1.7, 1.1], solid: false }); }
                b.box(0, 29, 21.6, 0.2, 2.6, 'rust', { y: 3.5 }); b.box(0, 27.75, 21.6, 0.1, 0.08, 'plain', { y: 4.5, tint: OCHRE, solid: false }); for (let r = -10; r <= 10; r += 2.5) b.box(r, 27.75, 0.08, 1, 0.08, 'plain', { y: 3.6, tint: OCHRE, solid: false }); for (const r of [-7, 7]) b.box(r, 29, 0.4, 3.5, 0.4, 'rust'); for (const r of [-9.8, 9.8]) b.box(r, 27.9, 2.2, 2.4, 0.15, 'shutter', { y: 3.7, fit: true });
                crate(b, -4, 5, 1.3); crate(b, -2.8, 5, 1.1); crate(b, 1.2, 6.6, 1.2); crate(b, 2.4, 6.5, 1.2); crate(b, 5.4, 4.4, 1.4); crate(b, 5.4, 4.4, 1.2, 1.4, 0.2); crate(b, -6.2, 8.4, 1.3);
                shelf(b, -8, 14); shelf(b, 8, 14); crate(b, -3.6, 15, 1.4); crate(b, 3, 15.6, 1.3); crate(b, 0, 20, 1.4); crate(b, 1.4, 20.1, 1.2); crate(b, 0.6, 20, 1, 1.4, 0.3); crate(b, -6, 22, 1.4); crate(b, 6.4, 21.6, 1.4); truck(b, 6.8, 26, -1.9, BLUE);
            },
            spots: [[-3.6, 16.2], [3, 16.8], [0, 21.2], [-6, 23.2], [6.4, 22.8], [-7.3, 16.6], [7.3, 16.6]], barrels: [[-1.4, 15], [4.8, 20.6], [-4.4, 24], [0.6, 26]],
            waves: [[['grunt', 0, [-10, 24]], ['grunt', 1, [10, 18], 0.5], ['elite', 2, [0, 36], 0.8], ['grunt', [-4, 28.8], 0, 1.2, 3.7]],
                [['riot', [-1.5, 13], [-1, 36]], ['riot', [1.5, 13], [1, 36], 0.5], ['grunt', [4, 28.8], 0, 0.5, 3.7], ['crate', [-9, 18.6], [9, 18.6], 1.5]],
                [['bomber', [0, 28.8], 0, 0, 3.7], ['grunt', 3, [-9, 32]], ['elite', 4, [0, 36], 0.6], ['claw', [0, 7], [0, 36], 1.5], ['grunt', 0, [-10, 20], 2]],
                [['heavy', [0, 18.4], [0, 36]], ['grunt', 5, [-10, 24], 1], ['grunt', 6, [10, 19], 1.4], ['elite', [-8, 28.8], 0, 2, 3.7]]] },
        { time: 140, zone: [7, 9], boss: true, exit: null,
            build(b) {
                b.floor(-13, -10, 13, 40, 'planks', { m: 2.5 }); b.floor(-90, -20, 90, 140, 'plain', { y: -1.6, tint: [0.30, 0.17, 0.24], cut: 14 }); b.box(0, 40, 26, 1.6, 0.5, 'planks', { y: -1.6, tint: DARK, solid: false });
                for (const s of [-1, 1]) for (let f = -4; f < 40; f += 6) { b.box(s * 12.8, f, 0.5, 1.5, 0.5, 'rust', { y: -0.3 }); b.box(s * 12.8, f + 3, 0.1, 0.1, 6, 'plain', { y: 0.95, tint: OCHRE, solid: false }); }
                for (const r of [-9, 9]) for (const f of [28, 35]) b.box(r, f, 0.8, 14, 0.8, 'plain', { tint: RED }); b.box(0, 31.5, 20, 1.4, 2, 'plain', { y: 14, tint: RED, solid: false }); b.box(0, 22, 1, 1, 26, 'plain', { y: 15, tint: RED, solid: false }); can(b, 2, 20, false, OCHRE, 8); b.box(2, 20, 0.15, 4.4, 0.15, 'plain', { y: 10.6, tint: DARK, solid: false });
                crate(b, -4.6, 4, 1.3); crate(b, -3.4, 4.1, 1.2); block(b, 0, 6.4, 2.6); crate(b, 4.2, 4.4, 1.3); crate(b, 5.4, 4.4, 1.2); crate(b, 5.4, 4.4, 1.1, 1.2, 0.3); block(b, -6, 8, 2.2, 0.4);
                can(b, -8.6, 20, false, BLUE); can(b, 8.6, 22, false, GREEN); crate(b, -3.4, 16, 1.4); crate(b, 3.6, 17, 1.4); block(b, 0.2, 22.4, 2.8); crate(b, -2, 28, 1.4); crate(b, 4.4, 27.6, 1.4);
            },
            spots: [[-3.4, 17.2], [3.6, 18.2], [0.2, 23.2], [-2, 29.2], [4.4, 28.8], [-6.4, 22.4], [6.2, 24.4]], barrels: [[-5.4, 15.6], [1.8, 18.6], [5.8, 19], [-3.6, 25]], waves: [[['docker', 2, [0, 38]]]] }],
};

const CASTLE = {
    name: 'The castle', look: { sky: 1, fog: [0.03, 0.05, 0.14], haze: [18, 70], amb: [0.78, 0.84, 1.08] }, tone: [0.66, 0.74, 1.0],
    sections: [
        { time: 100, up: [[10, 30.8]], zone: [6, 9], exit: [0, 40],
            build(b) {
                b.floor(-14, -8, 14, 45, 'stone', { m: 3.4, tint: [0.8, 0.85, 0.8] }); for (const s of [-1, 1]) { b.wall(s * 13, -8, s * 13, 34, 7, 'stone', { t: 1 }); b.wall(s * 2, 34, s * 13, 34, 9, 'stone', { t: 1 }); b.box(s * 11, 32.4, 5, 13, 5, 'stone', { m: 2.6 }); b.box(s * 11, 32.4, 6, 1, 6, 'stone', { y: 13, solid: false }); for (let f = -6; f < 32; f += 2.4) b.box(s * 12.6, f, 0.8, 0.8, 1.2, 'stone', { y: 7, solid: false }); for (const f of [5, 14, 23]) { b.box(s * 12.3, f, 0.2, 0.9, 0.2, 'plain', { y: 2.4, tint: DARK, solid: false }); b.box(s * 12.2, f, 0.35, 0.5, 0.35, 'plain', { y: 3.2, tint: [2.2, 1.2, 0.4], solid: false }); } b.box(s * 11, 29.8, 1.2, 2, 0.2, 'window', { y: 7.5, fit: true, solid: false, tint: [1.6, 1.3, 1] }); }
                b.box(0, 34, 4.4, 5, 1, 'stone', { y: 4 }); b.wall(-13, -8, 13, -8, 7, 'stone'); b.box(0, 30.6, 17, 0.3, 2.2, 'planks', { y: 4.6 }); for (let r = -7.5; r <= 7.5; r += 2.5) b.box(r, 29.6, 1.1, 0.8, 0.25, 'stone', { y: 4.9 });
                b.box(0, 17, 2.8, 0.9, 2.8, 'stone', { m: 1.4 }); for (const r of [-1.2, 1.2]) b.box(r, 17, 0.2, 2, 0.2, 'planks', { y: 0.9, solid: false }); b.box(0, 17, 3.2, 0.2, 2.4, 'planks', { y: 2.9, solid: false });
                block(b, -3.6, 5, 2.4, 0, 1.1); crate(b, 1.4, 4.6, 1.2); crate(b, 2.6, 4.7, 1.2); sacks(b, 5, 7); sacks(b, -1, 8.4); pillar(b, -6.6, 7, 3.4, 'stone', 1); pillar(b, -6.6, 15, 3.4, 'stone', 1.1); pillar(b, 6.6, 15, 3.4, 'stone', 1.1); sacks(b, -3.6, 14.4); sacks(b, 3.8, 19.4); crate(b, -5, 23, 1.4); crate(b, 5.6, 25, 1.4); sacks(b, 0, 26);
            },
            spots: [[-3.6, 15.4], [3.8, 20.4], [-5, 24.2], [5.6, 26.2], [0, 27], [-7.4, 16.2], [7.4, 16.2]], barrels: [[2.4, 13.8], [-2.4, 20.4], [3, 24.6]],
            waves: [[['grunt', 0, [0, 38]], ['elite', 1, [0, 38], 0.6], ['grunt', [-4.6, 30.8], 0, 0.4, 4.9], ['grunt', [4.6, 30.8], 0, 1.2, 4.9]],
                [['claw', [0, 7], [-1, 38]], ['claw', [0, 7], [1, 38], 1], ['elite', 2, [0, 38], 0.8], ['crate', [-11, 20], [11, 20], 1.8], ['grunt', [0, 30.8], 0, 1, 4.9]],
                [['bomber', [-2.4, 30.8], 0, 0, 4.9], ['riot', [1.8, 14], [1, 38]], ['elite', 5, [0, 38], 0.8], ['elite', 6, [0, 38], 1.4], ['grunt', 4, [0, 38], 2]]] },
        { time: 105, up: [[8.8, 36.8], [6.3, 35]], zone: [5.4, 9], exit: [0, 43],
            build(b) {
                b.tone = [0.95, 0.84, 0.86]; b.floor(-10, 0, 10, 38, 'checker', { m: 4 }); b.floor(-1.6, 0, 1.6, 38, 'carpet', { y: 0.02, m: 3.2 }); b.floor(-10, 0, 10, 38, 'planks', { y: 9, tint: DARK }); passage(b, 38, 43, 'stone', 'planks');
                for (const s of [-1, 1]) { b.wall(s * 10, 0, s * 10, 38, 9, 'stone'); b.wall(s * 1.8, 0, s * 10, 0, 9, 'stone'); b.wall(s * 1.8, 38, s * 10, 38, 9, 'stone'); b.box(s * 7.75, 20, 4.4, 0.35, 35, 'planks', { y: 4.2 }); b.box(s * 5.6, 20, 0.14, 0.9, 35, 'planks', { y: 4.55, tint: [0.8, 0.5, 0.4], m: 1.1, solid: false }); for (const f of [5, 12, 19, 26, 33]) pillar(b, s * 7.2, f, 9, 'stone', 0.9); b.box(s * 8.7, 35.8, 2.4, 2.6, 0.2, 'planks', { y: 4.55, tint: [0.7, 0.45, 0.38] }); windows(b, s * 9.95, 4, 36, 5.2, 'glass', 2, 3, 8); b.box(s * 5.6, 37.7, 2.4, 5, 0.3, 'glass', { y: 3, fit: true, solid: false, tint: [1.5, 1.5, 1.6] }); }
                b.box(0, 0, 4, 5, 0.4, 'stone', { y: 4 }); b.box(0, 38, 4, 5, 0.4, 'stone', { y: 4 }); for (const f of [10, 22, 32]) { b.box(0, f, 0.08, 2, 0.08, 'plain', { y: 7, tint: DARK, solid: false }); b.box(0, f, 2.4, 0.14, 2.4, 'plain', { y: 6.9, tint: OCHRE, solid: false }); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(x, f + z, 0.16, 0.35, 0.16, 'plain', { y: 7, tint: [2.4, 1.9, 1], solid: false }); }
                table(b, -3, 4.6); table(b, 2.8, 6.2); table(b, 0, 8.6, 2.6); table(b, -3.4, 15); table(b, 3.2, 17); table(b, 0, 21.4, 2.8); table(b, -3.6, 26); table(b, 3.6, 28);
            },
            spots: [[-3.4, 15.8], [3.2, 17.8], [0, 22.2], [-3.6, 26.8], [3.6, 28.8], [-7.2, 20.3], [7.2, 20.3]], barrels: [[4.4, 24], [-4.6, 21]],
            waves: [[['elite', 0, [0, 41]], ['grunt', 1, [0, 41], 0.4], ['grunt', [-6, 16], 0, 0.6, 4.55], ['grunt', [6, 21], 0, 1.2, 4.55]],
                [['riot', [-1.6, 14], [0, 41]], ['riot', [1.6, 14], [0, 41], 0.8], ['elite', [6, 14], 0, 0.8, 4.55], ['crate', [-9, 24], [9, 24], 2], ['grunt', 2, [0, 41], 1.6]],
                [['claw', [-1, 7], [-9, 30]], ['claw', [1, 7], [9, 30], 0.7], ['claw', [0, 7], [0, 41], 1.6], ['bomber', [-6, 23], 0, 0.5, 4.55]],
                [['heavy', [0, 19], [0, 41]], ['elite', 5, [-9, 36], 0.8], ['elite', 6, [9, 36], 1.2], ['grunt', [6, 28], 0, 1.6, 4.55]]] },
        { time: 95, zone: [5, 8], exit: [0, 36],
            build(b) {
                b.tone = [0.95, 0.78, 0.66]; b.floor(-8, 0, 8, 31, 'planks'); b.floor(-8, 0, 8, 31, 'planks', { y: 5, tint: DARK }); passage(b, 31, 36, 'stone', 'planks', 2, 3.6); for (const s of [-1, 1]) { b.wall(s * 8, 0, s * 8, 31, 5, 'stone'); b.wall(s * 1.8, 0, s * 8, 0, 5, 'stone'); b.wall(s * 1.8, 31, s * 8, 31, 5, 'stone'); for (const f of [4, 12, 20, 27]) b.box(s * 7.4, f, 0.7, 3.4, 4.6, 'planks', { tint: [0.65, 0.45, 0.38], m: 1.1 }); }
                b.box(0, 0, 4, 1.6, 0.4, 'stone', { y: 3.4 }); b.box(0, 31, 4, 1.6, 0.4, 'stone', { y: 3.4 }); for (const f of [8, 18, 27]) { b.box(0, f, 0.5, 0.6, 0.5, 'plain', { y: 4.2, tint: [2.2, 1.6, 0.8], solid: false }); }
                shelf(b, -3.4, 12); shelf(b, 3.4, 14); shelf(b, 0, 20, false); shelf(b, -3.7, 24, false); shelf(b, 3.7, 25, false); table(b, -2.2, 4.4); table(b, 2.4, 5.6); crate(b, 0.2, 7.4, 1.1); pillar(b, -4.6, 7, 5, 'stone', 0.8);
                table(b, 0, 15.4, 2); table(b, -5, 17); table(b, 5.4, 19);
            },
            spots: [[-5, 17.8], [5.4, 19.8], [0, 16.2], [-2.2, 21.2], [2.2, 21.2], [-6, 22.6], [6, 23.6]], barrels: [[1.8, 23], [-1.8, 26]],
            waves: [[['claw', [0, 6], [0, 33]], ['claw', [0, 6], [-2, 33], 1.2], ['grunt', 2, [0, 33], 0.6]],
                [['elite', 0, [0, 33]], ['elite', 1, [0, 33], 0.5], ['claw', [0, 6], [1, 33], 2], ['crate', [-6, 22], [6, 22], 1.5]],
                [['riot', [0, 12], [0, 33]], ['claw', [0, 6], [-1, 33], 0.6], ['claw', [0, 6], [1, 33], 1.4], ['bomber', 3, [0, 33], 1], ['elite', 4, [0, 33], 1.6]]] },
        { time: 145, zone: [7.5, 9.5], boss: true, exit: null,
            build(b) {
                b.tone = [0.85, 0.80, 1.0]; b.floor(-13, 0, 13, 32, 'checker', { m: 4 }); b.floor(-4, 6, 4, 26, 'carpet', { y: 0.02, m: 8 }); b.floor(-13, 0, 13, 32, 'stone', { y: 12, tint: DARK });
                for (const s of [-1, 1]) { b.wall(s * 13, 0, s * 13, 32, 12, 'stone', { m: 2.6 }); b.wall(s * 1.8, 0, s * 13, 0, 12, 'stone'); for (const f of [5, 12, 19, 26]) pillar(b, s * 8.6, f, 12, 'stone', 1.2); for (const r of [4, 9.6]) b.box(s * r, 31.7, 3.4, 8, 0.3, 'glass', { y: 2.4, fit: true, solid: false, tint: [1.7, 1.7, 1.9] }); windows(b, s * 12.9, 4, 30, 4, 'glass', 2.4, 4.6, 7); } b.wall(-13, 32, 13, 32, 12, 'stone', { m: 2.6 }); b.box(0, 0, 4, 8, 0.4, 'stone', { y: 4 });
                b.box(0, 29, 9, 0.5, 4, 'stone'); b.box(0, 30, 2, 3.2, 0.8, 'carpet', { y: 0.5, fit: true }); for (const s of [-1, 1]) { b.box(s * 3.4, 30, 0.2, 2, 0.2, 'plain', { y: 0.5, tint: OCHRE, solid: false }); b.box(s * 3.4, 30, 0.3, 0.4, 0.3, 'plain', { y: 2.5, tint: [2.4, 1.7, 0.7], solid: false }); }
                table(b, -4.4, 5); table(b, 0, 7, 2.8); table(b, 4.4, 5.4); pillar(b, -2.4, 9.6, 3, 'stone', 0.8); pillar(b, 2.6, 9.4, 3, 'stone', 0.8); table(b, -4, 17); table(b, 4, 18); table(b, 0, 23, 3);
            },
            spots: [[-4, 18], [4, 19], [0, 24], [-7, 22], [7, 23], [0, 16]], barrels: [], waves: [[['silver', 2, [0, 26.3]]]] }],
};

const SUMMIT = {
    name: 'The summit', look: { sky: 2, fog: [0.66, 0.66, 0.78], haze: [22, 85], amb: [0.98, 0.98, 1.06] }, tone: [0.96, 0.96, 1.04],
    sections: [
        { time: 105, zone: [6, 9], exit: [0, 42],
            build(b) {
                b.floor(-40, -20, 40, 60, 'snow', { m: 5, cut: 5 }); b.floor(-3, -8, 3, 46, 'asphalt', { y: 0.02, tint: [1.6, 1.6, 1.7] }); for (const s of [-1, 1]) { for (let f = -6; f < 36; f += 8) { b.box(s * (14 + f % 3), f, 6, 3 + (f * 7 % 5), 9, 'snow', { yaw: f, m: 4 }); } b.wall(s * 3, 36, s * 22, 36, 6, 'concrete', { t: 1 }); b.box(s * 9, 24, 3, 0.3, 3, 'planks', { y: 4.4 }); b.box(s * 9, 24, 2.3, 4.4, 2.3, 'planks'); b.box(s * 9, 24, 3.6, 0.3, 3.6, 'rust', { y: 7.2, solid: false }); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box(s * 9 + x * 1.3, 24 + z * 1.3, 0.25, 7.2, 0.25, 'rust', { solid: false }); b.box(s * 9, 22.6, 3, 0.9, 0.12, 'hangar', { y: 4.7 }); }
                b.box(0, 36, 6, 1.4, 1, 'hazard', { y: 4.6, m: 1.4 }); b.box(-20, 46, 14, 9, 12, 'hangar', { m: 3, solid: false }); b.box(20, 48, 14, 12, 12, 'concrete', { m: 3, solid: false }); b.box(20, 48, 0.4, 14, 0.4, 'plain', { y: 12, tint: RED, solid: false });
                block(b, -3, 5); block(b, 1.6, 6.4); sacks(b, 5, 5); sacks(b, -5.6, 8); crate(b, 4.2, 9, 1.2); block(b, -2.2, 14); block(b, 3, 16); sacks(b, -5.6, 18); sacks(b, 6, 20); truck(b, -1.4, 24, 1.2, GREEN); sacks(b, 3.4, 27); block(b, -5, 28);
            },
            spots: [[-2.2, 14.8], [3, 16.8], [-5.6, 19], [6, 21], [3.4, 28], [-5, 28.8]], barrels: [[0.6, 15], [4.8, 23.6], [-4, 22]],
            waves: [[['elite', [-9, 24], 0, 0, 4.7], ['elite', [9, 24], 0, 0.8, 4.7], ['grunt', 0, [0, 40]], ['grunt', 1, [1, 40], 0.5]],
                [['riot', [0, 14], [0, 40]], ['elite', 2, [-2, 40], 0.4], ['elite', 3, [2, 40], 0.8], ['crate', [-12, 21], [12, 21], 1.6], ['grunt', 4, [0, 40], 1.6]],
                [['bomber', [9, 24], 0, 0, 4.7], ['bomber', [-9, 24], 0, 1.4, 4.7], ['claw', [0, 7], [0, 40], 0.6], ['elite', 0, [0, 40], 1], ['elite', 1, [0, 40], 1.4]],
                [['heavy', [0, 18], [0, 40]], ['riot', [-3, 14], [-1, 40], 1], ['elite', 5, [0, 40], 1.5]]] },
        { time: 120, up: [[13.1, 36], [11.3, 34.2]], zone: [7, 9], exit: [0, 43],
            build(b) {
                b.tone = [0.86, 0.88, 0.96]; b.floor(-14, 0, 14, 37, 'concrete'); b.floor(-14, 0, 14, 37, 'hangar', { y: 9.5, tint: DARK, m: 4 }); b.floor(-40, 37, 40, 42, 'snow', { m: 5, cut: 5 }); for (const s of [-1, 1]) { b.wall(s * 14, 0, s * 14, 37, 9.5, 'hangar', { m: 3 }); b.wall(s * 2.6, 0, s * 14, 0, 9.5, 'hangar', { m: 3 }); b.wall(s * 2.6, 37, s * 14, 37, 9.5, 'hangar', { m: 3 }); b.box(s * 12, 20, 3.6, 0.2, 33, 'rust', { y: 3.9 }); b.box(s * 13, 35, 2, 2.4, 0.2, 'shutter', { y: 4.1, fit: true }); b.box(s * 10.3, 20, 0.1, 0.1, 33, 'plain', { y: 4.95, tint: OCHRE, solid: false }); for (let f = 5; f < 36; f += 3) b.box(s * 10.3, f, 0.08, 1, 0.08, 'plain', { y: 4, tint: OCHRE, solid: false }); }
                b.box(0, 0, 5.6, 5.5, 0.4, 'hazard', { y: 4 }); b.box(0, 37, 5.6, 5.5, 0.4, 'hazard', { y: 4 }); for (const f of [8, 18, 28]) for (const r of [-6, 6]) b.box(r, f, 2.4, 0.15, 0.5, 'plain', { y: 9, tint: [2, 2, 2.2], solid: false });
                b.box(0, 24, 1.7, 1.6, 10, 'hangar', { y: 1.1, m: 1.8, tint: [0.75, 0.85, 1] }); b.box(0, 18.2, 1.1, 1, 2, 'hangar', { y: 1.3, tint: [0.75, 0.85, 1] }); b.box(0, 21.4, 0.9, 0.6, 2, 'plain', { y: 2.7, tint: [0.15, 0.25, 0.4], solid: false }); b.box(0, 25, 11, 0.2, 2.6, 'hangar', { y: 1.7, tint: [0.7, 0.8, 0.95] }); b.box(0, 28.6, 0.2, 2.2, 1.6, 'plain', { y: 2.6, tint: RED }); for (const [x, z] of [[-1.6, 25], [1.6, 25], [0, 18.6]]) b.box(x, z, 0.3, 1.1, 0.5, 'plain', { tint: DARK });
                crate(b, -4.4, 4.6, 1.3); crate(b, -3.1, 4.6, 1.2); block(b, 0.6, 6); crate(b, 4.4, 4, 1.3); crate(b, 5.6, 4, 1.2); crate(b, 5, 4, 1.1, 1.3, 0.3); block(b, -6, 8.4); lift(b, 5.8, 8.4, 0.4);
                crate(b, -5, 15, 1.4); crate(b, 4.8, 15.4, 1.4); crate(b, -8, 20, 1.4); crate(b, 8, 21, 1.4); block(b, -5, 28, 2.4); block(b, 5, 29, 2.4);
            },
            spots: [[-5, 16.2], [4.8, 16.6], [-8, 21.2], [8, 22.2], [-5, 28.8], [5, 29.8]], barrels: [[-2.6, 17], [2.8, 19.6], [6.6, 25], [-6.6, 24.4]],
            waves: [[['elite', 0, [0, 41]], ['elite', 1, [0, 41], 0.5], ['grunt', [-12, 17], 0, 0.5, 4.1], ['grunt', [12, 22], 0, 1, 4.1]],
                [['claw', [-2, 7], [-12, 34]], ['claw', [2, 7], [12, 34], 0.8], ['riot', [0, 13.6], [0, 41]], ['bomber', [12, 16], 0, 1, 4.1], ['crate', [-11, 12.6], [11, 12.6], 2.4]],
                [['heavy', [-3.4, 18], [-12, 34]], ['elite', 3, [0, 41], 0.8], ['elite', [-12, 24], 0, 1.2, 4.1], ['grunt', 5, [0, 41], 1.6], ['grunt', [12, 28], 0, 2, 4.1]],
                [['heavy', [3.6, 18], [12, 34]], ['riot', [-2, 13], [0, 41], 0.6], ['riot', [2, 13], [0, 41], 1.2], ['bomber', [-12, 18], 0, 1.4, 4.1], ['claw', [0, 7], [0, 41], 2.6]]] },
        { time: 160, zone: [8.5, 10], boss: true, exit: null,
            build(b) {
                b.floor(-60, -2, 60, 90, 'snow', { m: 6, cut: 6 }); b.floor(-9, 0, 9, 80, 'asphalt', { y: 0.02, tint: [1.5, 1.5, 1.65], cut: 4 }); for (let f = 14; f < 80; f += 7) b.floor(-0.3, f, 0.3, f + 3.4, 'plain', { y: 0.04, tint: [0.95, 0.95, 0.9] }); for (const s of [-1, 1]) for (let f = 6; f < 76; f += 7) { b.box(s * 9.4, f, 0.25, 0.4, 0.25, 'plain', { tint: [2, 0.6, 0.4], solid: false }); b.box(s * (24 + f % 5), f, 8, 4 + f % 6, 10, 'snow', { yaw: f, m: 4, solid: false, cut: 4 }); }
                block(b, -5, 4.6, 2.4); block(b, 0, 6.6, 2.8); block(b, 5, 4.6, 2.4); sacks(b, -7, 9, 2.4, 0.4); sacks(b, 7, 9, 2.4, -0.4); crate(b, -2.6, 9.6, 1.3); crate(b, 2.8, 9.6, 1.3); crate(b, 2.8, 9.6, 1.1, 1.3, 0.3);
                truck(b, -10, 24, 0.5, GREEN); can(b, 11, 22, true, BLUE); block(b, -3, 17); block(b, 3.6, 18); crate(b, 0, 22, 1.4);
            },
            spots: [[-3, 17.8], [3.6, 18.8], [0, 23.2]], barrels: [[-6, 18], [7, 17], [1.4, 26]], waves: [[['heli', [0, 24], [95, 10]]]] }],
};
export const STAGES = [HARBOUR, CASTLE, SUMMIT];
