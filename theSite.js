import * as THREE from './vendor/three.bundle.min.js';
import { createArcade, OBJECTS, BUMPS } from './games.js';
import { ink, INK } from './ink.js';
import { setStage } from './cast.js';

// ---------------------------------------------------------------------------
// Layout of the world: five nodes on a wireframe terrain. The mound, the camera
// and one shared cloud of particles travel between them.
// ---------------------------------------------------------------------------

const NODES = {
    about:   { pos: [  0, -2], base: 1.35, mound: 1.2, well: 0, look: 3.2, cam: [0, 3.6],  size: [5.2, 4.3], gain: 0.26, drift: 0.1 },
    skills:  { pos: [-14, -7], base: 1.27, mound: 1.0, plateau: 1, well: 0, look: 2.1, cam: [0, 5.6],  size: [7.6, 5.0], gain: 0.3 },
    projects: { pos: [  0, 15], base: 0.9,  mound: 0,   well: 1, look: -0.5, cam: [0, 7.2],  size: [8.4, 5.8], gain: 0.55 },
    contact: { pos: [ 14, -7], base: 1.5,  mound: 1.2, well: 0, look: 3.4, cam: [0, 4.2],  size: [4.8, 4.8], gain: 0.2 },
    games: { pos: [-17, 10], base: 1.35, mound: 1.2, well: 0, look: 3.35, cam: [0, 4.0], size: [4.6, 4.9], gain: 0.24 },
};
const IDS = Object.keys(NODES);
const ORDER = ['about', 'skills', 'projects', 'games', 'contact'];       // as in the menu; IDS order is what the shaders know
const TITLES = { about: 'About', skills: 'Skills', projects: 'Projects', games: 'Games', contact: 'Contact' };

const small = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const SIM = small ? 160 : 256;          // particles = SIM * SIM
const COUNT = SIM * SIM;

const $ = id => document.getElementById(id);
const canvas = $('c');
document.documentElement.classList.add('js');
$('count').textContent = COUNT.toLocaleString('en-US');

// ---------------------------------------------------------------------------
// Text panel: the heading decodes into place, the rest fades in with CSS
// ---------------------------------------------------------------------------

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>+*';
let decode = null;

function showSection(id) {
    if (decode) decode.el.textContent = decode.text;
    for (const s of IDS) $('s-' + s).classList.toggle('on', s === id);
    for (const a of document.querySelectorAll('nav a')) {
        if (a.hash === '#' + id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    }
    $('screen').scrollTop = 0;
    const el = $('s-' + id).querySelector('h2');
    decode = { el, text: TITLES[id], t0: performance.now() };
}

function decodeFrame(now) {
    if (!decode) return;
    const n = (now - decode.t0) / 70 | 0, { el, text } = decode;
    if (n >= text.length) { el.textContent = text; decode = null; return; }
    el.textContent = text.slice(0, n) + GLYPHS[Math.random() * GLYPHS.length | 0];
}

$('toggle').addEventListener('click', () => {
    const shut = $('panel').classList.toggle('shut');
    $('toggle').setAttribute('aria-expanded', String(!shut));
    $('toggle').textContent = shut ? 'Show text' : 'Hide';
    layout();
});

// ---------------------------------------------------------------------------
// Shapes: each fills a SIM x SIM texture with xyz + w.
// w: 0..1 brightness, 1..2 the same but never spins, 2..3 position along an arc
// ---------------------------------------------------------------------------

let seed = 7;
const rnd = () => {                              // mulberry32, so every visit looks the same
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const TAU = Math.PI * 2;

function texture(fill) {
    const data = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) data.set(fill(i), i * 4);
    const t = new THREE.DataTexture(data, SIM, SIM, THREE.RGBAFormat, THREE.FloatType);
    t.needsUpdate = true;
    return t;
}

// ABOUT: me typing, recorded as moving points. Each particle keeps one spot in the camera's view
// (x, y in the shape) and 15 times a second gets a brightness, distance, glow and facing (tClip).
// The file holds the changes from frame to frame: typing, then the three gestures.
const TYPING = 0;
// leaving ABOUT: I point, and once my arm is out (after lead seconds) the camera follows
const GESTURES = {
    skills:  { clip: 1, rate: 1.3, lead: 1.1 },
    contact: { clip: 2, rate: 1.3, lead: 1.0 },
    projects: { clip: 3, rate: 1.8, lead: 1.15 },
    games: { clip: 1, rate: 1.3, lead: 1.1 },               // to the left as well
};
const figure = { clips: [], clip: null, frame: -1, t: 0, rate: 1, fps: 15, now: null };

function playClip(n, rate = 1) {
    Object.assign(figure, { clip: figure.clips[n], loop: n === TYPING, frame: -1, t: 0, rate });
    stepClip(0);
}
function stepClip(dt) {
    const f = figure;
    f.t += dt * f.rate * f.fps;
    let want = Math.floor(f.t);
    if (want >= f.clip.length) {
        if (f.loop) { f.t -= f.clip.length; want = Math.floor(f.t); f.frame = -1; } else want = f.clip.length - 1;
    }
    if (f.frame === want) return;
    const out = f.now.image.data;
    if (f.frame < 0) out.fill(0);
    while (f.frame < want) {
        const d = f.clip[++f.frame];
        for (let c = 0; c < 4; c++) for (let i = 0, o = c, k = c * COUNT; i < COUNT; i++, o += 4) out[o] += d[k + i];     // wraps at 256, as packed
    }
    f.now.needsUpdate = true;
}

async function typingShape() {
    const res = await fetch(`assets/${small ? 'figure-small' : 'figure'}.bin`);
    const raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const [, fps, ...lengths] = new Uint32Array(raw, 0, 6);
    const x = new Uint16Array(raw, 24, COUNT), y = new Uint16Array(raw, 24 + COUNT * 2, COUNT);
    let at = 24 + COUNT * 4;
    figure.fps = fps;
    figure.clips = lengths.map(n => Array.from({ length: n }, () => { const d = new Uint8Array(raw, at, COUNT * 4); at += COUNT * 4; return d; }));
    figure.now = new THREE.DataTexture(new Uint8Array(COUNT * 4), SIM, SIM, THREE.RGBAFormat);
    simUniforms.tClip.value = figure.now;
    playClip(TYPING);
    const face = (x, y) => Math.max(0, 1 - Math.max(0, Math.hypot((x - 0.70) / 0.11, (y - 0.18) / 0.24) - 0.8) * 5);
    return texture(i => {
        const u = x[i] / 65535, v = y[i] / 65535;
        return [u, 1 - v, 0, (0.75 + rnd() * 0.5) * (1 - 0.36 * face(u, v)) * (v > 0.74 && u > 0.5 ? 0.82 : 1)];      // the forearm was outshining the face
    });
}
// SKILLS: a city block as a laser scanner would see it
function scanShape() {
    const blocks = [];
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
        const cx = (a - 1.5) * 1.45, cz = (b - 1.5) * 1.45;
        const mid = 1 - Math.hypot(cx, cz) / 3.4;
        const h = 0.35 + mid * 1.9 * (0.5 + rnd()) + rnd() * 0.3;
        const w = 0.5 + rnd() * 0.5, l = 0.5 + rnd() * 0.5;
        if (a === 2 && b === 3) continue;        // leave one lot open as a park
        blocks.push({ cx, cz, w, l, h });
        if (h > 1.7) blocks.push({ cx, cz, w: w * 0.55, l: l * 0.55, h: h + 0.55 });
    }
    const area = blocks.map(b => 2 * (b.w + b.l) * b.h + b.w * b.l);
    const sum = area.reduce((p, c) => p + c, 0);
    const trees = Array.from({ length: 12 }, () => [0.725 + (rnd() - 0.5) * 1.0, 2.175 + (rnd() - 0.5) * 1.0, 0.1 + rnd() * 0.09]);

    return texture(i => {
        const r = i % 100;
        if (r < 27) {                            // ground, in scanner rings
            const ring = Math.pow(rnd(), 0.7) * 34 | 0, t = rnd() * TAU, R = 0.25 + ring * 0.095;
            const x = Math.cos(t) * R, z = Math.sin(t) * R;
            return [x, (rnd() - 0.5) * 0.012, z, 0.16 + rnd() * 0.18];
        }
        if (r < 29) {
            const [x, z, s] = trees[rnd() * trees.length | 0], t = rnd() * TAU, p = Math.acos(2 * rnd() - 1), q = s * (0.7 + 0.3 * rnd());
            return [x + q * Math.sin(p) * Math.cos(t), 0.26 + q * Math.cos(p), z + q * Math.sin(p) * Math.sin(t), 0.3 + rnd() * 0.3];
        }
        let pick = rnd() * sum, n = 0;
        while (n < blocks.length - 1 && (pick -= area[n]) > 0) n++;
        const { cx, cz, w, l, h } = blocks[n], lum = y => 0.22 + 0.5 * Math.min(y / 2.8, 1) + rnd() * 0.12;
        const noise = () => (rnd() - 0.5) * 0.014;
        if (rnd() < w * l / area[n]) return [cx + (rnd() - 0.5) * w, h + noise(), cz + (rnd() - 0.5) * l, lum(h) + 0.1];
        let y = rnd() * h, edge = false;
        const kind = rnd();
        if (kind < 0.55) y = Math.min(h, Math.round(y / 0.13) * 0.13);     // floor slabs
        else if (kind < 0.67) edge = true;                                  // corners
        const side = rnd() * 2 * (w + l), sg = rnd() < 0.5 ? -0.5 : 0.5;
        const u = edge ? (rnd() < 0.5 ? -0.5 : 0.5) : rnd() - 0.5;
        const bright = lum(y) + (edge ? 0.25 : 0);
        return side < 2 * w ? [cx + u * w, y, cz + sg * l + noise(), bright] : [cx + sg * w + noise(), y, cz + u * l, bright];
    });
}

// PROJECTS: particles travel along spiral arms and down the well. The path is worked out
// in goal(); here x = progress along it, y = height scatter, z = angle, w = brightness
function voidShape() {
    return texture(() => {
        const loose = Math.pow(rnd(), 2.2) * (rnd() < 0.5 ? -1 : 1);
        return [rnd(), (rnd() - 0.5) * 2, (rnd() * 3 | 0) / 3 * TAU + loose * 1.05, 0.45 + rnd() * 0.55];
    });
}

// GAMES: an hourglass. x = order in which a grain falls, y and z = random, w = part + brightness:
// 0..1 sand, 1..2 glass, 2..3 the two rims
function hourglassShape() {
    return texture(i => {
        const part = i % 100 < 52 ? 0 : i % 100 < 88 ? 1 : 2;
        return [rnd(), rnd(), rnd(), part + 0.25 + rnd() * 0.5];
    });
}

// CONTACT: a globe built from real coastline data, sending signals
async function globeShape() {
    const land = new Int16Array(await (await fetch('assets/land.bin')).arrayBuffer());
    const R = 1.85, rad = Math.PI / 180;
    const at = (lon, lat, r) => [r * Math.cos(lat * rad) * Math.sin((lon - 100) * rad), r * Math.sin(lat * rad), r * Math.cos(lat * rad) * Math.cos((lon - 100) * rad)];
    const unit = (lon, lat) => at(lon, lat, 1);
    const arcs = [[145, -38, 99, 19], [145, -38, 140, 36], [99, 19, 77, 28], [99, 19, 12, 50], [145, -38, 200, 21], [145, -38, 238, 37], [99, 19, 127, 37], [145, -38, 103, 1], [99, 19, 55, 25]]
        .map(([a, b, c, d]) => {
            const p = unit(a, b), q = unit(c, d);
            const w = Math.acos(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]);
            return { p, q, w, off: rnd() };
        });
    return texture(i => {
        const r = i % 100;
        let p, w;
        if (r < 62) {
            const n = (rnd() * land.length / 2 | 0) * 2;
            p = at(land[n] / 100 + (rnd() - 0.5) * 0.9, land[n + 1] / 100 + (rnd() - 0.5) * 0.9, R * (1 + rnd() * 0.012));
            w = 0.5 + rnd() * 0.45;
        } else if (r < 84) {                     // graticule
            const line = rnd() < 0.5;
            p = line ? at((rnd() * 24 | 0) * 15, Math.asin(2 * rnd() - 1) / rad, R) : at(rnd() * 360, ((rnd() * 11 | 0) - 5) * 15, R);
            w = 0.14 + rnd() * 0.08;
        } else {
            const { p: a, q: b, w: ang, off } = arcs.reduce((best, c) => { const k = Math.pow(rnd(), 1 / c.w); return k > best[1] ? [c, k] : best; }, [arcs[0], -1])[0], t = rnd();
            const s1 = Math.sin((1 - t) * ang) / Math.sin(ang), s2 = Math.sin(t * ang) / Math.sin(ang);
            const lift = R * (1.01 + Math.sin(t * Math.PI) * ang * 0.22);
            p = [0, 1, 2].map(k => (a[k] * s1 + b[k] * s2) * lift);
            w = 2 + (t * 0.5 + off) % 1 * 0.999;
        }
        return [p[0], p[1] + R + 0.1, p[2], w];
    });
}

// ---------------------------------------------------------------------------
// GPU particle simulation: every particle is a spring looking for its target
// ---------------------------------------------------------------------------

const SIM_COMMON = /* glsl */`
    varying vec2 vUv;
    uniform sampler2D tPos, tVel, tFrom, tTo, tClip;
    uniform vec3 uPose;             // turn, tilt, 1 while I am pointing
    uniform vec4 uFrom, uTo;        // xyz origin of the node, w = node index
    uniform float uTime, uDt, uMix;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

    // the games: every object is a swarm, spare particles mark the edge of the arena
    uniform vec4 uObj[${OBJECTS}];       // xyz, radius (0 = not in use)
    uniform vec3 uArena;            // half width, half depth, middle in z
    uniform float uPlay, uScroll;
    vec4 swarm() { return uObj[int(hash(vUv + 2.3) * ${OBJECTS}.0)]; }
    vec4 arena() {
        vec4 o = swarm();
        float a = hash(vUv + 5.1) * 6.2832, c = hash(vUv + 7.9) * 2.0 - 1.0, q = hash(vUv + 1.9), e = hash(vUv + 3.7);
        if (o.w > 0.0) {
            float r = pow(q, 0.6), m = sqrt(1.0 - c * c);
            a += uTime * mix(5.0, 1.0, r);
            return vec4(o.xyz + vec3(cos(a) * m, c, sin(a) * m) * r * o.w, mix(0.95, 0.3, r));
        }
        vec2 p; float y, b;
        if (e < 0.5) {                       // edge
            float u = hash(vUv + 8.3) * (uArena.x + uArena.y), f = c;
            p = u < uArena.x ? vec2(f * uArena.x, q < 0.5 ? -uArena.y : uArena.y) : vec2(q < 0.5 ? -uArena.x : uArena.x, f * uArena.y);
            y = pow(hash(vUv + 6.1), 4.0) * 0.9 + 0.03; b = 0.34 * exp(-y * 2.0);
        } else {                             // dust
            p = vec2(c * 1.5, hash(vUv + 8.3) * 2.0 - 1.0) * uArena.xy;
            p.x += sin(uTime * 0.2 + a) * 0.4; y = 0.2 + q * q * 3.5; b = 0.07 + 0.13 * hash(vUv + 4.9);
        }
        if (uScroll > 0.0) p.y = mod(p.y + uScroll + uArena.y, uArena.y * 2.0) - uArena.y;
        return vec4(p.x, y, p.y + uArena.z, b);
    }

    float glass(float y) { float k = abs(y) / 1.85; return 0.09 + 1.2 * smoothstep(0.0, 0.62, k) * sqrt(max(1.0 - pow(k, 7.0), 0.0)); }
    vec4 hourglass(vec4 s) {
        float turn = uTime / 16.0, f = min(fract(turn) / 0.88, 1.0), part = floor(s.w), b = s.w - part, y, r, a = s.z * 6.2832;
        float flip = (floor(turn) + smoothstep(0.9, 1.0, fract(turn))) * 3.14159;
        if (part < 0.5) {                    // sand: above, falling, or settled
            if (mod(floor(turn), 2.0) > 0.5) s.x = 1.0 - s.x;      // last in is first out after a turn
            float left = s.x - f;
            if (left > 0.0) { y = 0.1 + 1.45 * pow(left, 0.55); r = glass(y) * 0.93 * sqrt(s.y); }
            else if (left > -0.05) { float k = -left / 0.05; y = mix(0.1, -1.7 + 1.2 * pow(s.x, 0.6), k * k); r = 0.05 * s.y; b += 0.35; }
            else { float top = pow(s.x, 0.6); r = s.y * glass(-1.75 + 1.25 * top) * 0.93; y = -1.75 + 1.25 * top + (0.35 - r * 0.4) * top; }
            y *= mod(floor(turn), 2.0) < 0.5 ? 1.0 : -1.0;      // undo the turn so sand always falls down
            b *= mix(0.3, 0.75, smoothstep(0.1, 0.8, abs(y)));
        } else if (part < 1.5) {
            y = (s.x * 2.0 - 1.0) * 1.85; r = glass(y); b *= 0.35;
            if (s.y < 0.3) a = floor(s.z * 12.0) / 12.0 * 6.2832; else if (s.y < 0.6) { y = floor(y * 5.0 + 0.5) / 5.0; r = glass(y); }
        } else { y = (s.x < 0.5 ? -1.0 : 1.0) * (1.9 + s.y * 0.07); r = 1.36 * pow(fract(s.z * 997.0), s.y < 0.5 ? 0.08 : 0.5); b *= s.y < 0.5 ? 0.9 : 0.4; }
        vec2 v = vec2(cos(a + uTime * 0.1) * r, y);
        v = mat2(cos(flip), sin(flip), -sin(flip), cos(flip)) * v;
        return vec4(v.x, v.y + 2.2, sin(a + uTime * 0.1) * r, min(b, 0.99));
    }

    const float NEAR = 0.50, FAR = 1.667, LENS = 0.36, PIVOT = 1.10, SIZE = 4.6, ASPECT = 1.7778, MIDDLE = 0.672;   // metres; LENS = half height at 1 m

    // spot in the view + distance -> a point in space, as the camera saw it
    vec4 typist(vec4 s) {
        vec4 k = texture2D(tClip, vUv);                               // brightness (0 = hidden), distance, glow, facing
        float d = k.g + (hash(vUv + 1.7) - 0.5) / 160.0;              // hides the steps of 8-bit depth
        float lum = k.r, moving = k.b, facing = floor(k.a * 255.0 + 0.5);
        float z = 1.0 / mix(1.0 / FAR, 1.0 / NEAR, d);
        vec2 q = (s.xy - vec2(MIDDLE, 0.5)) * 2.0 * LENS * z * vec2(ASPECT, 1.0);
        float b = (0.10 + pow(lum, 1.4) * 0.72) * s.w * mix(1.0, 0.6, smoothstep(0.5, 0.9, d));
        // a light that wanders from side to side shows the shape, which the flat webcam light hides
        vec2 nxy = (vec2(floor(facing / 16.0), mod(facing, 16.0)) + vec2(hash(vUv + 3.3), hash(vUv + 5.9)) - 0.5) / 7.5 - 1.0;
        vec3 n = vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.0)));
        vec3 light = normalize(vec3(sin(uTime * 0.55) * 0.85 - 0.5, 0.45, 0.7));
        b *= 0.36 + 1.2 * pow(max(dot(n, light), 0.0), 1.5);
        b *= 1.0 - 0.65 * smoothstep(1.0, 0.35, length((s.xy - vec2(0.60, 0.34)) / vec2(0.15, 0.22)));    // the light falls off below the chest
        b += moving * (0.2 + lum * 0.6) * clamp(z * z / 1.21, 0.28, 2.0);                                  // whatever moves lights up
        b *= step(0.02, lum);
        vec2 rim = smoothstep(vec2(0.0), vec2(0.08, 0.02), s.xy) * smoothstep(vec2(0.0), vec2(0.08, 0.012), 1.0 - s.xy);
        return vec4(vec3(q.x, q.y + LENS * PIVOT, PIVOT - z) * SIZE, min(b * rim.x * rim.y, 0.99));
    }

    vec4 goal() {
        bool gone = hash(vUv) < uMix;
        vec4 s = gone ? texture2D(tTo, vUv) : texture2D(tFrom, vUv);
        vec4 node = gone ? uTo : uFrom;
        float a = 0.0;
        if (node.w < 0.5) {
            float h = hash(vUv + 9.1);
            if (h < 0.03) {                      // dust in front and behind, for depth
                float g = hash(vUv + 4.3), k = hash(vUv + 6.7);
                s = vec4(sin(g * 40.0 + uTime * 0.05) * 5.0, fract(k + uTime * 0.008) * 5.0, mix(-5.0, 5.5, h / 0.03), 0.22 + 0.3 * g);
                s.w *= smoothstep(0.0, 0.1, s.y / 5.0) * smoothstep(1.0, 0.9, s.y / 5.0);
            } else s = typist(s);
            a = sin(uTime * 0.5) * 0.07 - uPose.x;                              // one webcam only saw the front: stay near where it was
            float t = sin(uTime * 0.37) * 0.035 + uPose.y;
            s.yz = vec2(1.6, 0.0) + mat2(cos(t), sin(t), -sin(t), cos(t)) * (s.yz - vec2(1.6, 0.0));
        }
        else if (node.w < 1.5) a = uTime * 0.12;
        else if (node.w < 2.5) {
            float u = fract(s.x + uTime * 0.03);
            float r = mix(4.3, 0.32, pow(u, 0.75));
            float t = s.z - log(r) * 2.6 + uTime * 0.35;
            float drop = 6.6 / (1.0 + r * r * 1.1) * smoothstep(2.3, 0.7, r);
            s = vec4(cos(t) * r, s.y * (0.02 + r * 0.035) - drop, sin(t) * r,
                s.w * smoothstep(0.0, 0.12, u) * mix(0.35, 1.0, smoothstep(3.4, 1.0, r)) * mix(0.04, 1.0, smoothstep(0.5, 1.5, r)));
        }
        else if (node.w < 3.5) a = sin(uTime * 0.16) * 0.45;
        else if (uPlay < 0.5) s = hourglass(s);
        else { s = arena(); node.y = 0.0; }
        float c = cos(a), n = sin(a);
        s.xz = mat2(c, n, -n, c) * s.xz;
        s.xyz += node.xyz;
        return s;
    }`;

const quadVert = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const simUniforms = {
    tPos: { value: null }, tVel: { value: null }, tFrom: { value: null }, tTo: { value: null },
    tClip: { value: null }, uPose: { value: new THREE.Vector3() },
    uFrom: { value: new THREE.Vector4() }, uTo: { value: new THREE.Vector4() },
    uTime: { value: 0 }, uDt: { value: 0 }, uMix: { value: 1 },
    uObj: { value: Array.from({ length: OBJECTS }, () => new THREE.Vector4()) }, uArena: { value: new THREE.Vector3(8, 5, 0) },
    uPlay: { value: 0 }, uScroll: { value: 0 }, uFlow: { value: 0 }, uKick: { value: new THREE.Vector4() },
    uHold: { value: new THREE.Vector3() }, uPull: { value: 0 }, uBurst: { value: 0 },
    uRayO: { value: new THREE.Vector3() }, uRayD: { value: new THREE.Vector3(0, -1, 0) }, uHover: { value: 0 },
};

const velMaterial = new THREE.ShaderMaterial({
    uniforms: simUniforms, vertexShader: quadVert,
    fragmentShader: SIM_COMMON + /* glsl */`
    uniform vec3 uHold, uRayO, uRayD;
    uniform vec4 uKick;             // a burst in a game: xyz, strength
    uniform float uPull, uBurst, uHover;
    void main() {
        vec3 p = texture2D(tPos, vUv).xyz, v = texture2D(tVel, vUv).xyz;
        float h = hash(vUv + 3.1);
        vec3 d = goal().xyz - p;
        float far = min(length(d), 6.0) * smoothstep(0.5, 2.5, length(d));

        float k = mix(14.0, 46.0, h * h) * (1.0 - uPull * 0.93);
        float tight = uTo.w == 0.0 ? smoothstep(mix(0.9, 5.0, uPose.z), mix(0.3, 3.0, uPose.z), length(d)) * uMix * (1.0 - uPull) : 0.0;
        float play = step(3.5, uTo.w) * step(0.5, uPlay);
        if (play > 0.5) { tight = swarm().w > 0.0 ? mix(0.25, 1.0, step(h, 0.72)) : 0.0; far = 0.0; }
        k = mix(k, 420.0, tight);
        vec3 a = d * k;
        // in flight the stream twists instead of moving in straight lines
        a += vec3(sin(p.z * 0.9 + uTime * 1.3 + h * 6.3), sin(p.x * 0.8 + h * 4.0) + 0.7, cos(p.x * 0.9 - uTime + h * 6.3)) * far * 7.0 * (1.0 - uPose.z);

        // held pointer: fall in and orbit
        vec3 q = uHold - p;
        float r = length(q) + 0.15;
        a += uPull * (q / r * 46.0 * smoothstep(0.1, 1.2, r) + cross(normalize(uRayD), q / r) * 26.0);

        // moving pointer brushes particles aside
        vec3 m = p - (uRayO + uRayD * dot(p - uRayO, uRayD));
        float md = length(m) + 1e-3;
        a += uHover * (1.0 - uPull) * m / md * mix(70.0, 420.0, tight) * exp(-md * md * 9.0);

        v += a * uDt;
        v *= exp(-uDt * mix(mix(5.5, 9.0, h), 30.0, tight) * (1.0 - uPull * 0.6));
        v += uBurst * -q / r * (6.0 + 22.0 * hash(vUv + 7.7)) * exp(-r * 0.35);
        vec3 b = p - uKick.xyz;
        v += play * uKick.w * normalize(b + vec3(0.0, 0.25, 0.0)) * exp(-length(b) * 1.1) * (0.3 + hash(vUv + 9.9));
        gl_FragColor = vec4(v, 1.0);
    }`,
});
const posMaterial = new THREE.ShaderMaterial({
    uniforms: simUniforms, vertexShader: quadVert,
    fragmentShader: SIM_COMMON + /* glsl */`
    uniform float uFlow;
    void main() {
        vec3 p = texture2D(tPos, vUv).xyz + texture2D(tVel, vUv).xyz * uDt;
        if (uPlay > 0.5 && hash(vUv + 2.3) * ${OBJECTS}.0 >= 16.0) p.z += uFlow * uDt;      // carried along by the moving ground
        vec4 g = goal();
        // a particle that reached the bottom of the well starts again at the rim
        if (uTo.w == 2.0 && uMix >= 1.0 && fract(texture2D(tTo, vUv).x + uTime * 0.03) < uDt * 0.06) p = g.xyz;
        // in the games things that start again far away do not fly there
        if (uTo.w > 3.5 && uPlay > 0.5 && uMix >= 1.0 && abs(g.z - p.z) > uArena.y) p = g.xyz;
        if (uTo.w == 0.0 && uMix >= 1.0) g.w = mix(texture2D(tPos, vUv).w, g.w, 1.0 - exp(-uDt * 16.0));
        gl_FragColor = vec4(p, g.w);
    }`,
});
const copyMaterial = new THREE.ShaderMaterial({
    uniforms: { t: { value: null } }, vertexShader: quadVert,
    fragmentShader: 'varying vec2 vUv; uniform sampler2D t; void main() { gl_FragColor = texture2D(t, vUv); }',
});

// ---------------------------------------------------------------------------
// Scene
// ---------------------------------------------------------------------------

let renderer;
try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (e) {
    // no WebGL: the panel and navigation still work on a black page
    console.warn('WebGL is unavailable, showing the text version.', e);
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);

// everything that reads the terrain shares these
const world = {
    uTime: simUniforms.uTime,
    uFocus: { value: new THREE.Vector2(...NODES.about.pos) },
    uMound: { value: 0 }, uPlateau: { value: 0 }, uWell: { value: 0 },
    uPulse: { value: new THREE.Vector4(0, 0, -1, 0) },     // x, z, radius, strength
    uPointer: { value: new THREE.Vector3(0, 0, 0) },       // x, z, strength
    uReveal: { value: 0 },
    uPlay: simUniforms.uPlay, uArena: simUniforms.uArena, uScroll: simUniforms.uScroll, uFlow: simUniforms.uFlow,
    uObj: simUniforms.uObj,
    uBump: { value: Array.from({ length: BUMPS }, () => new THREE.Vector4(0, 0, 0, 1)) },      // x, z, height, 1 / width squared or -ring radius
    uDpr: { value: 1 },
};

const HEIGHT = /* glsl */`
    uniform vec2 uFocus;
    uniform float uMound, uPlateau, uWell, uTime;
    uniform vec4 uPulse;
    uniform vec3 uPointer;
    float n2(vec2 p) { return sin(p.x) * cos(p.y); }
    float ring(vec2 p) { float d = distance(p, uPulse.xy) - uPulse.z; return uPulse.w * exp(-d * d * 1.6); }
    float height(vec2 p) {
        float d = distance(p, uFocus);
        float h = uMound * 1.25 * mix(exp(-d * d / 4.2), exp(-pow(d / 4.1, 10.0)), uPlateau);
        h -= uWell * 7.0 / (1.0 + d * d * 1.1);
        h += (0.07 * n2(p * 0.7 + uTime * 0.35) + 0.05 * n2(p.yx * 1.3 - uTime * 0.25)) * (1.0 - uPlateau * exp(-d * d / 30.0));
        h += 0.5 * ring(p);
        vec2 m = p - uPointer.xy;
        h += uPointer.z * 0.55 * exp(-dot(m, m) / 1.1);
        float c = length(p);                                // hills out at the horizon
        float hills = n2(p * 0.11 + 1.7) + 0.55 * n2(p.yx * 0.23 + 4.0) + 0.3 * n2(p * 0.47 + 2.0);
        h += smoothstep(17.0, 52.0, c) * (hills * 3.4 + 4.0);
        return h;
    }`;

const SIZE = 144, CELL = small ? 0.75 : 0.5;
const terrainGeometry = new THREE.PlaneGeometry(SIZE, SIZE, SIZE / CELL, SIZE / CELL);
terrainGeometry.rotateX(-Math.PI / 2);
const terrain = new THREE.Mesh(terrainGeometry, new THREE.ShaderMaterial({
    uniforms: { ...world, uCell: { value: CELL } },
    vertexShader: HEIGHT + /* glsl */`
    uniform vec4 uBump[${BUMPS}];
    uniform vec3 uArena;
    uniform float uPlay, uScroll, uCell;
    varying vec3 vP;
    varying float vLit;
    void main() {
        vec2 at = position.xz + vec2(0.0, mod(uScroll * uPlay, uCell));      // the mesh moves with its lines
        vP = vec3(at.x, height(at), at.y);
        vLit = 0.0;
        if (uPlay > 0.001) {                                  // a flat arena that the games push around
            vec2 q = at - uFocus;
            float hoop = 0.0, inside = uPlay * (1.0 - smoothstep(0.0, 5.0, length(max(abs(q - vec2(0.0, uArena.z)) - uArena.xy, 0.0))));
            vP.y = mix(vP.y, 0.5 * ring(at), inside);
            if (inside > 0.0) for (int i = 0; i < ${BUMPS}; i++) {
                vec4 b = uBump[i];
                if (b.z == 0.0) continue;
                float d = distance(q, b.xy);
                if (b.w < 0.0) { hoop = max(hoop, b.z * exp(-(d + b.w) * (d + b.w) * 3.0)); continue; }
                float e = exp(-d * d * b.w);
                vP.y += b.z * e * inside;
                vLit += (b.z > 0.0 ? min(b.z * (b.w > 2.1 ? 2.5 : 1.0), 1.3) * e : 4.0 * e * (1.0 - e)) * inside;
            }
            vP.y += hoop * inside; vLit += hoop * 1.2 * inside;
        }
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
    }`,
    fragmentShader: HEIGHT + /* glsl */`
    uniform float uCell, uReveal, uDpr, uPlay, uScroll;
    uniform vec3 uArena;
    varying vec3 vP;
    varying float vLit;
    float wire(float g) {
        float w = fwidth(g), d = abs(fract(g - 0.5) - 0.5);
        return (1.0 - smoothstep(0.35 * uDpr, 0.35 * uDpr + 1.0, d / w)) / (1.0 + w * w * 14.0);
    }
    void main() {
        vec2 g = (vP.xz + ${(SIZE / 2).toFixed(1)} - vec2(0.0, uScroll * uPlay)) / uCell;
        float line = max(max(wire(g.x), wire(g.y)), wire(g.x + g.y) * 0.6);

        float d = distance(vP.xz, uFocus);
        float glow = 0.95 * exp(-d * d / 9.0) + 0.30 * exp(-d / 7.0) + 0.05;
        glow += 0.2 * smoothstep(1.0, 9.0, vP.y) * smoothstep(14.0, 40.0, length(vP.xz));
        vec2 box = abs(vP.xz - uFocus - vec2(0.0, uArena.z)) - uArena.xy;
        float out_ = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0);       // distance from the edge of the arena
        float lit = 0.2 * smoothstep(3.0, 0.0, out_) + 0.8 * exp(-out_ * out_ * 45.0) + 0.03;
        glow = mix(glow, lit, uPlay) + min(vLit, 1.6) * 0.75 * uPlay;
        float pulse = ring(vP.xz);
        glow += pulse * 0.9;
        vec2 m = vP.xz - uPointer.xy;
        glow += uPointer.z * 0.6 * exp(-dot(m, m) / 1.6) * (1.0 - uPlay);
        glow *= 1.0 - smoothstep(48.0, 70.0, length(vP.xz));
        glow *= 1.0 - uWell * smoothstep(-2.2, -6.0, vP.y);          // nothing comes back out

        // survey points where the lines meet
        vec2 c = abs(fract(g - 0.5) - 0.5) / fwidth(g);
        float dot_ = 1.0 - smoothstep(1.0 * uDpr, 1.0 * uDpr + 1.0, length(c));

        // the opening sweep draws the ground outwards from the first node
        float edge = uReveal - d;
        glow = glow * smoothstep(0.0, 2.5, edge) + exp(-edge * edge * 0.7) * 0.9 * step(uReveal, 90.0);

        vec3 blue = vec3(0.231, 0.349, 0.596);
        vec3 col = mix(blue, vec3(0.56, 0.69, 1.0), clamp(pulse + glow * 0.25, 0.0, 1.0)) * line * glow * 1.45;
        col += vec3(0.56, 0.69, 1.0) * dot_ * glow * glow * 0.8;
        gl_FragColor = vec4(col, 1.0);
    }`,
}));
terrain.frustumCulled = false;

const cloudGeometry = new THREE.BufferGeometry();
{
    const ref = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) ref.set([(i % SIM + 0.5) / SIM, ((i / SIM | 0) + 0.5) / SIM, 0], i * 3);
    cloudGeometry.setAttribute('position', new THREE.BufferAttribute(ref, 3));
}
const cloud = new THREE.Points(cloudGeometry, new THREE.ShaderMaterial({
    uniforms: { ...world, tPos: simUniforms.tPos, tVel: simUniforms.tVel, uScale: { value: 1 }, uGain: { value: 0.4 }, uGlobe: { value: new THREE.Vector4(NODES.contact.pos[0], NODES.contact.base + 1.95, NODES.contact.pos[1], 0) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
    uniform sampler2D tPos, tVel;
    uniform vec4 uPulse, uGlobe;
    uniform float uScale, uTime, uGain;
    varying vec3 vC;
    void main() {
        vec4 s = texture2D(tPos, position.xy);
        float speed = length(texture2D(tVel, position.xy).xyz);
        float b = s.w;
        if (b >= 2.0) {                                   // signals running along the arcs
            float f = fract(b - 2.0 - uTime * 0.16);
            b = 0.14 + 1.3 * smoothstep(0.82, 1.0, f);
        } else if (b >= 1.0) b -= 1.0;
        float e = distance(s.xz, uPulse.xy) - uPulse.z;
        b += uPulse.w * exp(-e * e * 6.0) * 0.35;
        b = mix(b, 0.3, smoothstep(2.0, 16.0, speed));

        vec3 out_ = s.xyz - uGlobe.xyz;
        float face = dot(normalize(out_), normalize(cameraPosition - uGlobe.xyz));
        b *= mix(1.0, smoothstep(-0.1, 0.45, face) * 0.95 + 0.05, uGlobe.w * step(length(out_), 3.0));

        vec4 mv = viewMatrix * vec4(s.xyz, 1.0);
        gl_Position = projectionMatrix * mv;
        float size = uScale * (0.018 + 0.016 * b) / -mv.z;
        gl_PointSize = max(size, 1.0);
        vec3 c = mix(vec3(0.16, 0.27, 0.56), vec3(0.46, 0.61, 1.0), smoothstep(0.1, 0.65, b));
        c = mix(c, vec3(0.95, 0.97, 1.0), smoothstep(0.75, 1.15, b));
        vC = c * (0.06 + b * 0.95) * min(size * size, 1.0) * uGain;
    }`,
    fragmentShader: /* glsl */`
    varying vec3 vC;
    void main() {
        float r = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vC * smoothstep(0.5, 0.25, r), 1.0);
    }`,
}));
cloud.frustumCulled = false;

// shapes drawn as points along their edges, for the games (ink.js fills the buffers)
const inkGeometry = new THREE.BufferGeometry();
inkGeometry.setAttribute('position', new THREE.BufferAttribute(ink.pos, 3).setUsage(35048));         // 35048: changes every frame
inkGeometry.setAttribute('ink', new THREE.BufferAttribute(ink.col, 4).setUsage(35048));
const inked = new THREE.Points(inkGeometry, new THREE.ShaderMaterial({
    uniforms: { uScale: cloud.material.uniforms.uScale, uAt: { value: new THREE.Vector3(NODES.games.pos[0], 0, NODES.games.pos[1]) } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
    attribute vec4 ink;                 // colour, size
    uniform float uScale; uniform vec3 uAt; varying vec3 vC;
    void main() {
        vec4 mv = viewMatrix * vec4(position + uAt, 1.0);
        gl_Position = projectionMatrix * mv;
        float size = uScale * ink.w / max(-mv.z, 0.1);
        gl_PointSize = clamp(size, 1.4, 160.0);
        vC = ink.rgb * clamp(size / 1.4, 0.3, 1.0) * smoothstep(1.0, 4.5, -mv.z);
    }`,
    fragmentShader: /* glsl */`
    varying vec3 vC;
    void main() { gl_FragColor = vec4(vC * smoothstep(0.5, 0.15, length(gl_PointCoord - 0.5)), 1.0); }`,
}));
inked.frustumCulled = false; inked.renderOrder = 4;

// the four white orbs, each on a thin beam
const orbGeometry = new THREE.PlaneGeometry(1, 1);
const orbs = IDS.map(id => {
    const [x, z] = NODES[id].pos;
    const orb = new THREE.Mesh(orbGeometry, new THREE.ShaderMaterial({
        uniforms: { uOn: { value: 1 }, uAt: { value: new THREE.Vector3(x, 1.5, z) }, uTime: world.uTime },
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */`
        uniform vec3 uAt; uniform float uTime; varying vec2 vQ;
        void main() {
            vQ = position.xy * 2.0;
            vec3 at = uAt + vec3(0.0, sin(uTime * 1.2 + uAt.x + uAt.z) * 0.12, 0.0);
            gl_Position = projectionMatrix * (viewMatrix * vec4(at, 1.0) + vec4(position.xy * vec2(1.7, 3.4), 0.0, 0.0));
        }`,
        fragmentShader: /* glsl */`
        uniform float uOn; varying vec2 vQ;
        void main() {
            vec2 p = vQ * vec2(1.0, 2.0);
            float r = length(p);
            float core = smoothstep(0.13, 0.08, r), halo = exp(-r * 5.0) * 0.5;
            float beam = exp(-abs(p.x) * 60.0) * smoothstep(0.0, -0.2, p.y) * smoothstep(-2.0, -1.0, p.y) * 0.5;
            gl_FragColor = vec4((vec3(1.0) * core + vec3(0.36, 0.5, 0.95) * (halo + beam)) * uOn, 1.0);
        }`,
    }));
    orb.frustumCulled = false;
    return orb;
});

scene.add(terrain, ...orbs, cloud, inked);
setStage(scene, inked.material.uniforms.uAt.value);

// ---------------------------------------------------------------------------
// Post: bloom, then one pass for glitch, colour split, scanlines and grain
// ---------------------------------------------------------------------------

const finalShader = {
    uniforms: { tDiffuse: { value: null }, uTime: world.uTime, uGlitch: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uLines: { value: 0.1 } },
    vertexShader: quadVert,
    fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uTime, uGlitch, uLines; uniform vec2 uRes; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
        vec2 uv = vUv, c = vUv - 0.5;
        float t = floor(uTime * 24.0);
        float band = hash(vec2(floor(uv.y * mix(9.0, 40.0, hash(vec2(t, 2.0)))), t));
        uv.x += (band - 0.5) * step(1.0 - uGlitch * 0.45, band) * uGlitch * 0.22;
        vec2 split = c * dot(c, c) * 0.005 + vec2(uGlitch * 0.007, 0.0);
        vec3 col = vec3(texture2D(tDiffuse, uv + split).r, texture2D(tDiffuse, uv).g, texture2D(tDiffuse, uv - split).b);
        col *= 1.0 - uLines * step(0.5, fract(vUv.y * uRes.y / 4.0));
        col *= 1.0 - dot(c, c) * 0.9;
        col += (hash(vUv + fract(uTime)) - 0.5) * 0.022;
        gl_FragColor = vec4(col, 1.0);
    }`,
};

let composer, bloom, finalPass, quad, targets, shapes;
let W = 1, H = 1, dpr = Math.min(devicePixelRatio || 1, small ? 1.75 : 2);
const view = { sx: 0, sy: 0, fw: 1, fh: 1 };          // where the subject should sit on screen

function layout() {
    if (!renderer) return;
    W = innerWidth; H = innerHeight;
    const head = $('head').getBoundingClientRect(), panel = $('panel').getBoundingClientRect();
    const shut = $('panel').classList.contains('shut');
    const beside = panel.right < W * 0.62;
    const left = beside && !shut ? panel.right : 0;
    const top = head.bottom;
    const bottom = beside ? H : panel.top;
    view.fw = W - left; view.fh = Math.max(bottom - top, 120);
    view.tx = (left + W) / 2 - W / 2;
    view.ty = (top + bottom) / 2 - H / 2;

    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    composer.setPixelRatio(dpr);
    composer.setSize(W, H);
    world.uDpr.value = dpr;
    finalPass.uniforms.uRes.value.set(W, H);
    camera.aspect = W / H;
    cloud.material.uniforms.uScale.value = H * dpr / Math.tan(camera.fov * Math.PI / 360) / 2;
}

// ---------------------------------------------------------------------------
// Travel
// ---------------------------------------------------------------------------

let current = IDS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'about';
let glitch = 0, pulseAge = 99, pulseGain = 0, mix = 1, sinceTravel = 0;

function pulse(x, z, gain) {
    world.uPulse.value.set(x, z, 0, gain);
    pulseAge = 0; pulseGain = gain;
}
const origin = (v, id) => v.set(NODES[id].pos[0], NODES[id].base, NODES[id].pos[1], IDS.indexOf(id));

const ARRIVE = 1.8;                              // seconds until I am back in view and can point
let leaving = null;                              // { id, at } on the way out of ABOUT; at is 0 until I start pointing

function travel(id) {
    if (arcade.playing) arcade.close();
    showSection(id);
    if (!shapes) { current = id; return; }
    if (leaving) {                               // changed their mind while I was pointing
        if (id !== 'about') {
            if (GESTURES[id].clip !== GESTURES[leaving.id].clip) leaving.at = 0;      // point again, the right way
            leaving.id = id;
        }
        else { if (leaving.at) playClip(TYPING); leaving = null; }
        return;
    }
    if (id === current) return;
    if (current !== 'about') depart('about');    // every trip goes by way of me, pointing
    if (id !== 'about') leaving = { id, at: 0 };
}

function pointTheWay() {
    if (!leaving.at && !arcade.playing) {
        if (sinceTravel < ARRIVE) return;
        const g = GESTURES[leaving.id];
        playClip(g.clip, g.rate);
        leaving.at = time + g.lead;
    } else if (time >= leaving.at || arcade.playing) { const { id } = leaving; leaving = null; depart(id); }
}

function depart(id) {
    if (id === 'about') playClip(TYPING);
    simUniforms.tFrom.value = shapes[current];
    simUniforms.tTo.value = shapes[id];
    origin(simUniforms.uFrom.value, current);
    origin(simUniforms.uTo.value, id);
    mix = 0;
    pulse(...NODES[current].pos, 1);
    glitch = 1;
    sinceTravel = 0;
    current = id;
}

// the games
const arcade = createArcade({
    uniforms: world, origin: NODES.games.pos,
    glitch: power => { glitch = power; },
    changed: layout,
    small,
    project: (x, y, z) => { tmp.set(x, y, z).project(camera); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H]; },
});
addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (IDS.includes(id)) travel(id);
});
addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey || arcade.playing) return;
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) location.hash = ORDER[(ORDER.indexOf(leaving ? leaving.id : current) + step + ORDER.length) % ORDER.length];
    else if (ORDER[e.key - 1]) location.hash = ORDER[e.key - 1];
});

// ---------------------------------------------------------------------------
// Pointer
// ---------------------------------------------------------------------------

const pointer = { x: 0, y: 0, ndc: new THREE.Vector2(), over: false, down: false, moved: 0, t0: 0, node: null };
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), facing = new THREE.Plane();
const hit = new THREE.Vector3(), tmp = new THREE.Vector3(), look = new THREE.Vector3();

function movePointer(e) {
    pointer.x = e.clientX; pointer.y = e.clientY;
    pointer.ndc.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2);
    pointer.over = true; pointer.moved = 1;
}
function toGame(kind, e) {                       // where on the ground, for the games
    const [x, z] = NODES.games.pos;
    ray.setFromCamera(pointer.ndc, camera);
    if (ray.ray.intersectPlane(ground, hit)) arcade.point(kind, e, hit.x - x, hit.z - z);
    else if (arcade.deep) arcade.point(kind, e, 0, 0);        // above the horizon
}
canvas.addEventListener('pointermove', e => { movePointer(e); if (arcade.playing) toGame('move', e); });
canvas.addEventListener('pointerleave', e => { pointer.over = false; if (arcade.playing) toGame('leave', e); });
canvas.addEventListener('pointerdown', e => {
    movePointer(e);
    if (!document.pointerLockElement) canvas.setPointerCapture(e.pointerId);      // a locked mouse cannot be captured: this throws
    if (arcade.playing) return toGame('down', e);
    findNode();
    pointer.down = true; pointer.t0 = performance.now();
});
function release(e) {
    if (arcade.playing) { pointer.down = false; return toGame(e.type === 'pointercancel' ? 'leave' : 'up', e); }
    if (!pointer.down) return;
    pointer.down = false;
    if (e.pointerType !== 'mouse') pointer.over = false;
    if (e.type === 'pointercancel') return;
    if (performance.now() - pointer.t0 < 250) {
        if (pointer.node) location.hash = pointer.node;
        else if (ray.ray.intersectPlane(ground, hit) && hit.length() < 60) pulse(hit.x, hit.z, 0.9);
    } else { simUniforms.uBurst.value = 1; $('hint').classList.add('done'); }
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);

function findNode() {
    pointer.node = null;
    if (pointer.over && !arcade.playing) for (const id of IDS) {
        if (id === current) continue;
        tmp.set(NODES[id].pos[0], 1.5, NODES[id].pos[1]).project(camera);
        if (tmp.z < 1 && Math.hypot((tmp.x + 1) / 2 * W - pointer.x, (1 - tmp.y) / 2 * H - pointer.y) < 34) pointer.node = id;
    }
    canvas.classList.toggle('hot', !!pointer.node);
    const tip = $('tip');
    tip.style.opacity = pointer.node ? 1 : 0;
    if (pointer.node) {
        tip.textContent = TITLES[pointer.node];
        const flip = pointer.x > W - 130;
        tip.style.transform = `translate(${pointer.x + (flip ? -110 : 18)}px, ${pointer.y - 12}px)`;
    }
}

// ---------------------------------------------------------------------------
// Frame
// ---------------------------------------------------------------------------

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const cam = { yaw: 0, tilt: 0, x: 0, z: 0, drift: 0, next: 0, dist: 0 };
let last = 0, time = 0, slow = 0, frames = 0, playT = 0;

function simulate(dt) {
    simUniforms.uDt.value = dt;
    simUniforms.tPos.value = targets.pos[0].texture;
    simUniforms.tVel.value = targets.vel[0].texture;
    quad.material = velMaterial;
    renderer.setRenderTarget(targets.vel[1]); quad.render(renderer);
    targets.vel.reverse();
    simUniforms.tVel.value = targets.vel[0].texture;
    quad.material = posMaterial;
    renderer.setRenderTarget(targets.pos[1]); quad.render(renderer);
    targets.pos.reverse();
    simUniforms.tPos.value = targets.pos[0].texture;
    renderer.setRenderTarget(null);
    simUniforms.uBurst.value = 0;
    simUniforms.uKick.value.w = 0;
}

function frame(now) {
    requestAnimationFrame(frame);
    decodeFrame(now);
    const raw = (now - last) / 1000;
    last = now;
    const dt = Math.min(raw, 1 / 20);
    time += dt; sinceTravel += dt;

    // drop resolution on machines that cannot keep up
    if (raw < 0.25 && time > 3) {
        slow += raw; frames++;
        if (frames === 60) {
            if (slow / 60 > 1 / 40 && dpr > 0.75) { dpr = Math.max(0.75, dpr * 0.8); layout(); }
            slow = frames = 0;
        }
    }

    if (leaving) pointTheWay();

    const node = NODES[current];
    simUniforms.uTime.value = time;
    mix = Math.min(1, mix + dt / 1.1);
    simUniforms.uMix.value = mix;

    // terrain follows the particles
    const f = world.uFocus.value, go = ease(2.4, dt);
    f.x += (node.pos[0] - f.x) * go;
    f.y += (node.pos[1] - f.y) * go;
    const away = Math.hypot(node.pos[0] - f.x, node.pos[1] - f.y);
    world.uMound.value += (Math.max(node.mound, Math.min(away * 0.12, 1)) - world.uMound.value) * ease(3, dt);
    world.uPlateau.value += ((away < 4 && node.plateau || 0) - world.uPlateau.value) * ease(3, dt);
    world.uWell.value += ((away < 3 ? node.well : 0) - world.uWell.value) * ease(node.well ? 1.8 : 5, dt);
    world.uReveal.value = Math.min(100, world.uReveal.value + dt * (8 + world.uReveal.value * 0.9));

    if (current === 'about') stepClip(dt);
    const playing = arcade.playing;
    arcade.step(dt);
    if (arcade.draw(renderer, W, H)) return;
    playT = playing ? playT + dt : 0;
    inkGeometry.setDrawRange(0, ink.n);
    for (const [name, size] of [['position', 3], ['ink', 4]]) { const a = inkGeometry.attributes[name]; a.clearUpdateRanges(); a.addUpdateRange(0, ink.n * size); a.needsUpdate = true; }
    const on = playing && away < 1 ? 1 : 0;
    simUniforms.uPlay.value = Math.abs(on - simUniforms.uPlay.value) < 0.004 ? on : simUniforms.uPlay.value + (on - simUniforms.uPlay.value) * ease(4, dt);

    // a scan pulse now and then keeps the scene alive
    pulseAge += dt;
    if (pulseAge > 6 && sinceTravel > 4 && !playing) pulse(f.x, f.y, 0.45);
    world.uPulse.value.z = pulseAge * 9;
    world.uPulse.value.w = pulseGain * Math.exp(-pulseAge * 0.75) * Math.min(1, pulseAge * 6);
    glitch *= Math.exp(-dt * 4.5);
    finalPass.uniforms.uGlitch.value = glitch < 0.02 ? 0 : glitch;

    // camera: slow random drift, as the original, plus a little parallax
    if (time > cam.next) { cam.drift = Math.random() * 6 - 3; cam.next = time + 4.5; }
    cam.x += ((cam.drift + pointer.ndc.x * 1.6) * (node.drift || 1) - cam.x) * ease(0.55, dt);
    const tan = Math.tan(camera.fov * Math.PI / 360);
    const dist = Math.max(node.size[1] * H / view.fh, node.size[0] * H / view.fw) / (2 * tan) + 0.6;
    const first = !cam.dist, follow = first ? 1 : ease(1.7, dt);
    cam.dist += (dist - cam.dist) * follow;
    if (playing) {
        const to = arcade.cam, go = ease(2.6 + Math.min(playT, 1.6) * 6, dt);      // glides in, then keeps up
        camera.position.lerp(tmp.set(node.pos[0] + (to.x || 0), to.y, node.pos[1] + to.z), go);
        look.lerp(tmp.set(node.pos[0] + (to.lx || 0), to.ly || 0, node.pos[1] + to.look), go);
    } else {
    tmp.set(f.x + cam.x, 0, f.y);
    const up = node.cam[1] + pointer.ndc.y * -0.5;
    const flat = Math.sqrt(Math.max(cam.dist * cam.dist - (up - node.look) ** 2, 9));
    camera.position.x += (tmp.x - camera.position.x) * follow;
    camera.position.y += (up - camera.position.y) * follow;
    camera.position.z += (f.y + flat - camera.position.z) * follow;
    tmp.set(f.x, node.look, f.y);
    look.lerp(tmp, first ? 1 : ease(3, dt));
    }
    camera.lookAt(look);
    const me = NODES.about.pos;
    cam.yaw += (pointer.ndc.x * 0.08 - cam.yaw) * ease(3, dt);                  // the mouse turns me a little
    cam.tilt += (pointer.ndc.y * -0.06 - cam.tilt) * ease(3, dt);
    const round = Math.max(-0.9, Math.min(0.9, Math.atan2(camera.position.x - me[0], camera.position.z - me[1])));
    simUniforms.uPose.value.set(round - cam.yaw, cam.tilt, leaving?.at ? 1 : 0);
    view.sx += ((playing ? 0 : view.tx) - view.sx) * (first ? 1 : ease(3, dt));
    view.sy += ((playing ? 0 : view.ty) - view.sy) * (first ? 1 : ease(3, dt));
    camera.setViewOffset(W, H, -view.sx, -view.sy, W, H);
    camera.updateMatrixWorld();

    // pointer in the world
    ray.setFromCamera(pointer.ndc, camera);
    findNode();
    const held = pointer.down && now - pointer.t0 > 250;
    simUniforms.uPull.value += ((held ? 1 : 0) - simUniforms.uPull.value) * ease(held ? 5 : 14, dt);
    pointer.moved *= Math.exp(-dt * 2.5);
    simUniforms.uHover.value = pointer.over && !playing ? pointer.moved : 0;
    simUniforms.uRayO.value.copy(ray.ray.origin);
    simUniforms.uRayD.value.copy(ray.ray.direction);
    tmp.set(node.pos[0], node.look, node.pos[1]);
    facing.setFromNormalAndCoplanarPoint(camera.getWorldDirection(hit), tmp);
    if (ray.ray.intersectPlane(facing, hit)) simUniforms.uHold.value.lerp(hit, ease(12, dt));
    const onGround = pointer.over && ray.ray.intersectPlane(ground, hit) && hit.length() < 40;
    const p = world.uPointer.value;
    if (onGround) { p.x += (hit.x - p.x) * ease(9, dt); p.y += (hit.z - p.y) * ease(9, dt); }
    p.z += ((onGround ? 1 : 0) - p.z) * ease(4, dt);

    const gain = cloud.material.uniforms.uGain;
    gain.value += (node.gain * (small ? 2.4 : 1) * (playing ? small ? 2 : 1.35 : 1) - gain.value) * ease(2, dt);

    const globe = cloud.material.uniforms.uGlobe.value;
    globe.w += ((current === 'contact' ? 1 : 0) - globe.w) * ease(2, dt);

    orbs.forEach((o, i) => {
        const on = playing || IDS[i] === current ? 0 : pointer.node === IDS[i] ? 1.8 : 1;
        o.material.uniforms.uOn.value += (on - o.material.uniforms.uOn.value) * ease(6, dt);
    });

    const steps = dt > 1 / 45 ? 2 : 1;
    const painted = document.body.classList.contains('table');              // Hexfront has its own ground and needs no particles, glow or scanlines: that halves the work
    if (!painted) for (let i = 0; i < steps; i++) simulate(dt / steps);
    cloud.visible = terrain.visible = !painted; bloom.enabled = !painted; finalPass.uniforms.uLines.value = painted ? 0 : 0.1;
    composer.render(dt);
}

async function start() {
    showSection(current);
    if (!renderer) return;

    renderer.autoClear = true;
    composer = new THREE.EffectComposer(renderer);
    bloom = new THREE.UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.5, 0.2);
    finalPass = new THREE.ShaderPass(new THREE.ShaderMaterial(finalShader));
    composer.addPass(new THREE.RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(finalPass);
    layout();
    addEventListener('resize', layout);
    document.fonts.ready.then(layout);

    const [about, contact] = await Promise.all([typingShape(), globeShape()]);
    shapes = { about, skills: scanShape(), projects: voidShape(), contact, games: hourglassShape() };

    const gl = renderer.getContext();
    const type = gl.getExtension('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
    const target = () => new THREE.WebGLRenderTarget(SIM, SIM, { type, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
    targets = { pos: [target(), target()], vel: [target(), target()] };
    quad = new THREE.FullScreenQuad(copyMaterial);

    // particles begin scattered across the ground, then rise into the first shape
    const n = NODES[current];
    copyMaterial.uniforms.t.value = texture(() => { const a = rnd() * TAU, r = Math.sqrt(rnd()) * 16; return [n.pos[0] + Math.cos(a) * r, 0.1, n.pos[1] + Math.sin(a) * r, 0.2]; });
    renderer.setRenderTarget(targets.pos[0]);
    quad.render(renderer);
    renderer.setRenderTarget(null);

    settle(n);
    last = performance.now();
    requestAnimationFrame(frame);
}

function settle(n) {
    world.uFocus.value.set(...n.pos);
    simUniforms.tFrom.value = simUniforms.tTo.value = shapes[current];
    origin(simUniforms.uFrom.value, current);
    origin(simUniforms.uTo.value, current);
}

start();
