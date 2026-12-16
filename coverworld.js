// What Duck and Cover looks like: a small 1990s console inside the page. The picture is about 450 lines high, corners snap to
// its dots, textures swim, and colours are cut to 15 bits with a dither. It has its own scene and draws straight to the canvas.
import * as THREE from './vendor/three.bundle.min.js';
import { unpack } from './cast.js';

export const TILE = { concrete: 0, asphalt: 1, container: 2, crate: 3, brick: 4, rust: 5, stone: 6, checker: 7, planks: 8, window: 9, carpet: 10, snow: 11, hangar: 12, hazard: 13, shutter: 14, glass: 15, plain: -1 };
const DIR = 'assets/cover/', WHITE = [1, 1, 1];

const snap = /* glsl */`
uniform vec2 uSnap; uniform vec3 uFog; uniform vec2 uHaze; uniform vec4 uFlash; varying float vF, vL;
vec4 dots(vec3 p) {                                                      // onto the screen, pulled to whole dots
    vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.0);
    vF = clamp((c.w - uHaze.x) / (uHaze.y - uHaze.x), 0.0, 1.0); vL = uFlash.w * max(0.0, 1.0 - distance(p, uFlash.xyz) / 9.0);
    if (c.w > 0.1) c.xy = floor(c.xy / c.w * uSnap + 0.5) / uSnap * c.w;
    return c;
}`;
const wallVertex = snap + /* glsl */`
attribute vec3 uvt, tint; varying vec3 vA, vC; varying vec2 vB; varying float vT;
void main() { gl_Position = dots(position); vA = vec3(uvt.xy, 1.0) * gl_Position.w; vB = uvt.xy; vT = uvt.z; vC = tint; }`;
const wallFragment = /* glsl */`
uniform sampler2D map; uniform vec3 uFog; varying vec3 vA, vC; varying vec2 vB; varying float vT, vF, vL;
void main() {
    vec3 c = vC;
    if (vT > -0.5) {
        vec2 f = abs(mod(mix(vB, vA.xy / vA.z, 0.5), 2.0) - 1.0);        // half way to how that console drew them: without depth, so they swim
        float t = floor(vT + 0.5); c *= texture2D(map, (vec2(mod(t, 4.0), floor(t / 4.0)) + clamp(f, 0.01, 0.99)) * 0.25).rgb;
    }
    gl_FragColor = vec4(mix(c * (1.0 + vL * vec3(1.6, 1.2, 0.6)), uFog, vF * vF), 1.0);
}`;
const manVertex = snap + /* glsl */`
attribute float part4; uniform vec3 uPos; uniform vec4 uArms, uLegs, uBody, uJoint; uniform vec3 uTurn; uniform float uSize, uNod, uRag; uniform mat4 uBone[10]; varying vec2 vU;
void bend(inout vec3 p, float y, float a) { float c = cos(a), s = sin(a); p.y -= y; p.yz = vec2(p.y * c + p.z * s, p.z * c - p.y * s); p.y += y; }       // a limb that hangs swings forward
void main() {
    vec3 p = position.xyz * 2.0; float part = floor(part4 + 0.5), side = p.x < 0.0 ? -1.0 : 1.0; vU = uv;
    if (uRag > 0.5) {                                                    // fallen: each stiff piece has its own place (coverfall.js)
        int n = part < 1.5 ? int(part) : part < 3.5 ? int(part) * 2 - 2 + (p.y < uJoint.y - uJoint.z * 0.5 ? 1 : 0) : int(part) * 2 - 2 + (p.y < 0.26 ? 1 : 0);
        gl_Position = dots((uBone[n] * vec4(p, 1.0)).xyz); return;
    }
    if (part == 2.0 || part == 3.0) {                                    // uArms: swing and bend, left then right. uJoint: the shoulder, the arm's length, how far in the hands come
        vec2 a = part == 2.0 ? uArms.xy : uArms.zw; side = part == 2.0 ? -1.0 : 1.0; float mid = uJoint.y - uJoint.z * 0.5;
        if (p.y < mid) bend(p, mid, a.y); bend(p, uJoint.y, a.x); p.x -= side * uJoint.w * max(p.z, 0.0);
    }
    if (part >= 4.0) { vec2 a = part == 4.0 ? uLegs.xy : uLegs.zw; if (p.y < 0.26) bend(p, 0.26, -a.y); bend(p, 0.47, a.x); }
    if (part == 1.0) bend(p, uJoint.y + 0.06, uNod);
    if (part < 4.0) { bend(p, 0.47, -uBody.x); float c = cos(uBody.y), s = sin(uBody.y); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); }              // uBody: lean, twist, roll, drop
    p.y -= uBody.w; float c = cos(uBody.z), s = sin(uBody.z); p.xy = vec2(p.x * c - p.y * s, p.y * c + p.x * s);
    bend(p, 0.0, uTurn.y); p.y += uTurn.z; c = cos(uTurn.x); s = sin(uTurn.x); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s);                          // uTurn: facing, falling, height
    gl_Position = dots(p * uSize + uPos);
}`;
const manFragment = /* glsl */`
uniform sampler2D map; uniform vec3 uFog, uAmb; uniform float uHurt; varying vec2 vU; varying float vF, vL;
void main() { vec3 c = texture2D(map, vU).rgb * uAmb * (1.0 + vL * vec3(1.2, 0.9, 0.5)); gl_FragColor = vec4(mix(mix(c, vec3(1.0, 0.9, 0.8), uHurt), uFog, vF * vF * 0.45), 1.0); }`;          // the haze hides people less than walls

async function picture(name) {
    const img = new Image(); img.src = DIR + name; await img.decode();
    const t = new THREE.Texture(img); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
}

// ---- building with boxes: a list of triangles, each corner a place, a spot on a texture and a colour
const SUN = [-0.42, 0.78, 0.46];
class Shapes {
    constructor() { this.pos = []; this.uvt = []; this.tint = []; this.n = 0; }
    corner(p, u, v, t, c, k) { const i = this.n++; this.pos[i * 3] = p[0]; this.pos[i * 3 + 1] = p[1]; this.pos[i * 3 + 2] = p[2]; this.uvt[i * 3] = u; this.uvt[i * 3 + 1] = v; this.uvt[i * 3 + 2] = t; this.tint[i * 3] = c[0] * k; this.tint[i * 3 + 1] = c[1] * k; this.tint[i * 3 + 2] = c[2] * k; }
    // a flat sheet from a, along u and v (both vectors), cut into pieces no longer than `cut`
    sheet(a, u, v, uw, vh, tile, c, low = 1, high = 1, cut = 2.4) {
        const lu = Math.hypot(...u), lv = Math.hypot(...v), nu = Math.max(1, Math.ceil(lu / cut)), nv = Math.max(1, Math.ceil(lv / cut)), at = (i, j) => [a[0] + u[0] * i + v[0] * j, a[1] + u[1] * i + v[1] * j, a[2] + u[2] * i + v[2] * j];
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
            const i0 = i / nu, i1 = (i + 1) / nu, j0 = j / nv, j1 = (j + 1) / nv, k0 = low + (high - low) * j0, k1 = low + (high - low) * j1, put = (x, y, k) => this.corner(at(x, y), x * uw, y * vh, tile, c, k);
            put(i0, j0, k0); put(i1, j0, k0); put(i1, j1, k1); put(i0, j0, k0); put(i1, j1, k1); put(i0, j1, k1);
        }
    }
    // centre x, z; y is the underside. X, Y, Z: which way its width, height and depth point
    block(x, y, z, w, h, d, X, Y, Z, tile, c, { m = 2, fit = false, top = tile, cut = 2.4, shade = 0.72 } = {}) {
        const O = [x, y, z], at = (i, j, k) => [0, 1, 2].map(q => O[q] + X[q] * w * i + Y[q] * h * j + Z[q] * d * k), V = (A, s) => [A[0] * s, A[1] * s, A[2] * s], lit = N => 0.62 + 0.42 * Math.max(0, N[0] * SUN[0] + N[1] * SUN[1] + N[2] * SUN[2]) + 0.06 * N[1], neg = A => V(A, -1);
        const face = (a, U, lu, VV, lv, N, t, low) => { const k = lit(N); this.sheet(a, V(U, lu), V(VV, lv), fit ? 1 : lu / m, fit ? 1 : lv / m, t, c, k * low, k, cut); };
        face(at(-0.5, 0, 0.5), X, w, Y, h, Z, tile, shade); face(at(0.5, 0, -0.5), neg(X), w, Y, h, neg(Z), tile, shade);
        face(at(0.5, 0, 0.5), neg(Z), d, Y, h, X, tile, shade); face(at(-0.5, 0, -0.5), Z, d, Y, h, neg(X), tile, shade);
        face(at(-0.5, 1, 0.5), X, w, neg(Z), d, Y, top, 1); if (y > 0.9) face(at(-0.5, 0, -0.5), X, w, Z, d, neg(Y), tile, 0.6);
    }
    turned(x, y, z, w, h, d, yaw, tile, c = WHITE, o) { const a = Math.cos(yaw), b = Math.sin(yaw); this.block(x, y, z, w, h, d, [a, 0, -b], [0, 1, 0], [b, 0, a], tile, c, o); }
    geometry() { const g = new THREE.BufferGeometry(); for (const k of ['pos', 'uvt', 'tint']) g.setAttribute(k === 'pos' ? 'position' : k, new THREE.BufferAttribute(new Float32Array(this[k]), 3)); return g; }
}

// things that move, built again every frame: guns, shots, sparks, barrels
const MOST = 30000;
export class Bits extends Shapes {
    constructor() {
        super(); for (const k of ['pos', 'uvt', 'tint']) this[k] = new Float32Array(MOST * 3);
        this.g = new THREE.BufferGeometry(); for (const k of ['pos', 'uvt', 'tint']) this.g.setAttribute(k === 'pos' ? 'position' : k, new THREE.BufferAttribute(this[k], 3).setUsage(35048));
    }
    // the middle of the box; yaw and pitch: where its depth points
    box(x, y, z, w, h, d, c, yaw = 0, pitch = 0, roll = 0, tile = -1, o) {
        if (this.n > MOST - 400) return;
        const a = Math.cos(yaw), b = Math.sin(yaw), e = Math.cos(pitch), f = Math.sin(pitch); let X = [a, 0, -b], Z = [b * e, f, a * e], Y = [-b * f, e, -a * f];
        if (roll) { const p = Math.cos(roll), q = Math.sin(roll), x1 = X.map((v, i) => v * p + Y[i] * q); Y = Y.map((v, i) => v * p - X[i] * q); X = x1; }
        this.block(x - Y[0] * h / 2, y - Y[1] * h / 2, z - Y[2] * h / 2, w, h, d, X, Y, Z, tile, c, { cut: 9, shade: 0.8, fit: tile >= 0, ...o });
    }
    flat(x, y, z, r, c, yaw, turn) { const a = Math.cos(yaw) * r, b = -Math.sin(yaw) * r, p = Math.cos(turn), q = Math.sin(turn), U = [a * p, r * q, b * p], V = [-a * q, r * p, -b * q]; this.sheet([x - (U[0] + V[0]) / 2, y - (U[1] + V[1]) / 2, z - (U[2] + V[2]) / 2], U, V, 1, 1, -1, c, 1, 1, 99); }      // a square facing you
    done() { this.g.setDrawRange(0, this.n); for (const k in this.g.attributes) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 3); a.needsUpdate = true; } this.n = 0; }
}

// ---- the stage being built: places are given as steps to the right and forward of where a section begins
export class Stage {
    constructor() { this.s = new Shapes(); this.floors = []; this.solid = []; this.x = this.z = this.yaw = 0; this.tone = WHITE; }
    from(x, z, yaw) { this.x = x; this.z = z; this.yaw = yaw; this.first = this.solid.length; }
    at(r, f) { const a = Math.cos(this.yaw), b = Math.sin(this.yaw); return [this.x + r * a - f * b, this.z - r * b - f * a]; }
    box(r, f, w, h, d, tile, { y = 0, yaw = 0, tint = WHITE, solid = true, ...o } = {}) {
        const [x, z] = this.at(r, f), c = tint.map((v, i) => v * this.tone[i]), t = this.yaw + yaw; this.s.turned(x, y, z, w, h, d, t, TILE[tile], c, { ...o, top: o.top ? TILE[o.top] : TILE[tile] });
        if (solid) this.solid.push({ x, z, w: w / 2, d: d / 2, y0: y, y1: y + h, c: Math.cos(t), s: Math.sin(t), r: Math.hypot(w, d) / 2 });
    }
    floor(r0, f0, r1, f1, tile, { y = 0, tint = WHITE, m = 3, cut = 3 } = {}) {
        const a = this.at(r0, f0), b = this.at(r1, f0), c = this.at(r0, f1), w = Math.abs(r1 - r0), d = Math.abs(f1 - f0);
        const tone = tint.map((v, i) => v * this.tone[i]), lay = s => s.sheet([a[0], y, a[1]], [b[0] - a[0], 0, b[1] - a[1]], [c[0] - a[0], 0, c[1] - a[1]], w / m, d / m, TILE[tile], tone, 1, 1, cut); if (y > 0.5) lay(this.s); else this.floors.push({ y, lay, x0: Math.min(a[0], b[0], c[0]), x1: Math.max(a[0], b[0], c[0]), z0: Math.min(a[1], b[1], c[1]), z1: Math.max(a[1], b[1], c[1]) });
    }
    ground() { const s = new Shapes(); this.floors.sort((a, b) => a.y - b.y); for (const f of this.floors) f.lay(s); return s.geometry(); }       // lowest first, and later over earlier
    wall(r0, f0, r1, f1, h, tile, o = {}) { this.box((r0 + r1) / 2, (f0 + f1) / 2, Math.hypot(r1 - r0, f1 - f0) + 0.3, h, o.t || 0.4, tile, { yaw: Math.atan2(f1 - f0, r1 - r0), ...o }); }
}

// how far along a ray something solid is
export function cast(solid, o, d, most) {
    let best = most, hit = null;
    for (const b of solid) {
        const px = o[0] - b.x, pz = o[2] - b.z, along = -(px * d[0] + pz * d[2]); if (along < -b.r && px * px + pz * pz > b.r * b.r) continue;
        const ox = px * b.c - pz * b.s, oz = px * b.s + pz * b.c, dx = d[0] * b.c - d[2] * b.s, dz = d[0] * b.s + d[2] * b.c; let t0 = 0, t1 = best, n = null;
        const slab = (p, v, lo, hi, axis) => { if (Math.abs(v) < 1e-7) return p > lo && p < hi; let a = (lo - p) / v, c = (hi - p) / v, s = -Math.sign(v); if (a > c) [a, c] = [c, a]; if (a > t0) { t0 = a; n = [axis, s]; } if (c < t1) t1 = c; return t0 <= t1; };
        if (slab(ox, dx, -b.w, b.w, 0) && slab(oz, dz, -b.d, b.d, 2) && slab(o[1], d[1], b.y0, b.y1, 1) && t0 < best && n) { best = t0; hit = { t: t0, n: n[0] === 1 ? [0, n[1], 0] : n[0] === 0 ? [b.c * n[1], 0, -b.s * n[1]] : [b.s * n[1], 0, b.c * n[1]] }; }
    }
    return hit;
}
// moves a round body out of anything it stands in
export function push(solid, p, r, low = 0.4, high = 1.5) {
    for (const b of solid) {
        if (b.y1 < low || b.y0 > high) continue;
        const px = p.x - b.x, pz = p.z - b.z; if (px * px + pz * pz > (b.r + r) ** 2) continue;
        const x = px * b.c - pz * b.s, z = px * b.s + pz * b.c, cx = Math.max(-b.w, Math.min(b.w, x)), cz = Math.max(-b.d, Math.min(b.d, z)); let nx = x - cx, nz = z - cz, l = Math.hypot(nx, nz);
        if (l >= r) continue;
        if (l < 1e-5) { if (b.w - Math.abs(x) < b.d - Math.abs(z)) { nx = Math.sign(x) || 1; nz = 0; l = -(b.w - Math.abs(x)); } else { nx = 0; nz = Math.sign(z) || 1; l = -(b.d - Math.abs(z)); } } else { nx /= l; nz /= l; }
        const k = r - l; p.x += (nx * b.c + nz * b.s) * k; p.z += (-nx * b.s + nz * b.c) * k;
    }
}

// ---- people
export const STAND = { aL: 0, bL: 0, aR: 0, bR: 0, lL: 0, kL: 0, lR: 0, kR: 0, lean: 0, twist: 0, roll: 0, in: 0, nod: 0, fall: 0, up: 0 };
const sink = (l, k) => 0.47 - 0.21 * Math.cos(l) - 0.26 * Math.cos(l - k);                       // how much lower bent legs stand
const dropOf = p => Math.min(sink(p.lL, p.kL), sink(p.lR, p.kR));
// where a spot on somebody is in the world: the same steps as manVertex
const bend = (p, y, a) => { const c = Math.cos(a), s = Math.sin(a), Y = p[1] - y, z = p[2]; p[1] = Y * c + z * s + y; p[2] = z * c - Y * s; }, spin = (p, a) => { const c = Math.cos(a), s = Math.sin(a), x = p[0], z = p[2]; p[0] = x * c + z * s; p[2] = z * c - x * s; };
export function place(m, part, x, y, z) {
    const q = m.pose, p = [x, y, z], [, sy, len] = world.joints(m.id), L = part % 2 === 0;
    if (part === 2 || part === 3) { if (y < sy - len / 2 + 1e-6) bend(p, sy - len / 2, L ? q.bL : q.bR); bend(p, sy, L ? q.aL : q.aR); p[0] -= (L ? -1 : 1) * q.in * Math.max(p[2], 0); }
    if (part >= 4) { if (y < 0.26) bend(p, 0.26, -(L ? q.kL : q.kR)); bend(p, 0.47, L ? q.lL : q.lR); } if (part === 1) bend(p, sy + 0.06, q.nod);
    if (part < 4) { bend(p, 0.47, -q.lean); spin(p, q.twist); } p[1] -= dropOf(q); { const c = Math.cos(q.roll), s = Math.sin(q.roll), X = p[0]; p[0] = X * c - p[1] * s; p[1] = p[1] * c + X * s; }
    bend(p, 0, q.fall); p[1] += q.up; spin(p, m.yaw); return [m.x + p[0] * m.size, m.y + p[1] * m.size, m.z + p[2] * m.size];
}
export const spot = (m, x, y, z) => place(m, 0, x, y, z);
export const hand = m => { const [sx, sy, len] = world.joints(m.id); return place(m, 3, sx, sy - len, 0); };

// ---------------------------------------------------------------------------
export const world = {
    ready: false, cam: null, w: 320, h: 240,
    async load() { this.asked ||= this.fetch().catch(e => { this.asked = null; console.warn('duck and cover', e); }); return this.asked; },
    async fetch() {
        const [{ buf, head, p0 }, skin, walls, sky] = await Promise.all([unpack('../cover/people.pack'), picture('people.webp'), picture('walls.webp'), picture('sky.webp')]);
        const total = Math.max(...Object.values(head).map(h => h[0] + h[1])), u0 = p0 + total * 8, i0 = u0 + total * 4; this.people = {};
        const { Vector2: V2, Vector3: V3, Vector4: V4 } = THREE;
        this.shared = { uSnap: { value: new V2(160, 120) }, uFog: { value: new V3() }, uHaze: { value: new V2(20, 80) }, uFlash: { value: new V4(0, 0, 0, 0) } }; this.amb = { value: new V3(1, 1, 1) };
        for (const [id, [v, vn, i, n, ...j]] of Object.entries(head)) {
            const g = new THREE.BufferGeometry(), raw = new Int16Array(buf, p0 + v * 8, vn * 4), part = new Float32Array(vn); for (let k = 0; k < vn; k++) part[k] = raw[k * 4 + 3] / 1000;
            g.setAttribute('position', new THREE.BufferAttribute(raw, 4, true)); g.setAttribute('part4', new THREE.BufferAttribute(part, 1)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, u0 + v * 4, vn * 2), 2, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, i0 + i * 2, n), 1));
            let wide = 0, legs = 0; for (let k = 0; k < vn; k++) if (part[k] > 3.5 && raw[k * 4 + 1] < 4900) { wide += Math.abs(raw[k * 4]) / 16383.5; legs++; }
            this.people[id] = { g, j: [...j, wide / legs] };                // and how far apart the legs are
        }
        this.skin = skin; this.pool = []; this.scene = new THREE.Scene(); this.front = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1.5, 0.06, 400); this.near = new THREE.PerspectiveCamera(50, 1.5, 0.01, 10); this.cam.rotation.order = 'YXZ';
        this.wall = new THREE.ShaderMaterial({ uniforms: { map: { value: walls }, ...this.shared }, vertexShader: wallVertex, fragmentShader: wallFragment, side: 2 });
        const calm = new THREE.ShaderMaterial({ uniforms: { map: { value: walls }, ...this.shared, uHaze: { value: new V2(50, 90) }, uFlash: { value: new V4(0, 0, 0, 0) } }, vertexShader: wallVertex, fragmentShader: wallFragment, side: 2 });
        this.bits = new Bits(); this.gun = new Bits(); this.level = new THREE.Mesh(new THREE.BufferGeometry(), this.wall);
        this.ground = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ uniforms: this.wall.uniforms, vertexShader: wallVertex, fragmentShader: wallFragment, side: 2, depthFunc: 1 })); this.ground.renderOrder = -5;      // 1: always on top of what is there
        for (const [m, s] of [[this.ground, this.scene], [this.level, this.scene], [new THREE.Mesh(this.bits.g, this.wall), this.scene], [new THREE.Mesh(this.gun.g, calm), this.front]]) { m.frustumCulled = false; s.add(m); }
        // the sky is a picture on the whole screen, chosen by where you look
        this.sky = new THREE.ShaderMaterial({ uniforms: { map: { value: sky }, uLook: { value: new V4() }, uWhich: { value: 0 } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
            fragmentShader: 'uniform sampler2D map; uniform vec4 uLook; uniform float uWhich; varying vec2 vP; void main() { float a = uLook.x + atan(vP.x * uLook.z), y = uLook.y + atan(vP.y * uLook.w); float u = abs(mod(a / 1.5708, 2.0) - 1.0), v = clamp(abs(0.80 - y * 1.1), 0.01, 0.985); gl_FragColor = vec4(texture2D(map, vec2(u, (uWhich + v) / 3.0)).rgb, 1.0); }' });
        const back = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.sky); back.frustumCulled = false; back.renderOrder = -9; this.scene.add(back);
        this.post = new THREE.FullScreenQuad(new THREE.ShaderMaterial({ uniforms: { map: { value: null }, uSize: { value: new V2() }, uTint: { value: new V4() } }, vertexShader: 'varying vec2 vP; void main() { vP = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: /* glsl */`uniform sampler2D map; uniform vec2 uSize; uniform vec4 uTint; varying vec2 vP;
            float bayer(vec2 p) { p = mod(p, 4.0); vec2 a = mod(p, 2.0), b = floor(p / 2.0); return (4.0 * (a.x * 2.0 + a.y * 3.0 - a.x * a.y * 4.0) + (b.x * 2.0 + b.y * 3.0 - b.x * b.y * 4.0)) / 16.0; }
            void main() { vec2 d = floor(vP * uSize); vec3 c = texture2D(map, (d + 0.5) / uSize).rgb; c = mix(c, uTint.rgb, uTint.a); gl_FragColor = vec4(floor(c * 31.0 + bayer(d) * 0.98) / 31.0, 1.0); }` }));
        this.ready = true;
    },
    joints(id) { return this.people[id].j; },
    set(stage, look) {                              // a new stage
        this.level.geometry.dispose(); this.level.geometry = stage.s.geometry(); this.ground.geometry.dispose(); this.ground.geometry = stage.ground(); this.sky.uniforms.uWhich.value = look.sky;
        this.shared.uFog.value.set(...look.fog); this.shared.uHaze.value.set(...look.haze); this.amb.value.set(...look.amb.map(v => v * 1.4));
    },
    used: 0,
    man(m, hurt = 0) {
        let k = this.pool[this.used++]; const P = this.people[m.id], p = m.pose;
        if (!k) {
            const f = v => ({ value: v }), four = () => f(new THREE.Vector4());
            k = new THREE.Mesh(P.g, new THREE.ShaderMaterial({ uniforms: { map: f(this.skin), ...this.shared, uAmb: this.amb, uPos: f(new THREE.Vector3()), uTurn: f(new THREE.Vector3()), uArms: four(), uLegs: four(), uBody: four(), uJoint: four(), uSize: f(1), uNod: f(0), uHurt: f(0), uRag: f(0), uBone: f(new Float32Array(160)) }, vertexShader: manVertex, fragmentShader: manFragment, side: 2 }));
            k.frustumCulled = false; this.pool.push(k); this.scene.add(k);
        }
        const u = k.material.uniforms; k.visible = true; k.geometry = P.g;
        u.uRag.value = m.body ? 1 : 0; if (m.body) u.uBone.value = m.body.matrices();
        u.uPos.value.set(m.x, m.y, m.z); u.uTurn.value.set(m.yaw, p.fall, p.up); u.uArms.value.set(p.aL, p.bL, p.aR, p.bR); u.uLegs.value.set(p.lL, p.kL, p.lR, p.kR); u.uBody.value.set(p.lean, p.twist, p.roll, dropOf(p)); u.uJoint.value.set(P.j[0], P.j[1], P.j[2], p.in); u.uSize.value = m.size; u.uNod.value = p.nod; u.uHurt.value = hurt;
    },
    size(W, H) {                                    // how many dots; the same for the picture and the writing on it
        const real = devicePixelRatio || 1, k = Math.max(1, Math.round(Math.min(W, H) * real / 430)) / real, w = Math.ceil(W / k), h = Math.ceil(H / k);
        if (w === this.w && h === this.h && this.rt) return k;
        this.w = w; this.h = h; this.rt?.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
        this.shared.uSnap.value.set(w / 2, h / 2); const { uniforms } = this.post.material; uniforms.map.value = this.rt.texture; uniforms.uSize.value.set(w, h);
        const a = w / h; this.cam.aspect = this.near.aspect = a; this.fov = a > 1 ? 48 : Math.min(82, 2 * Math.atan(Math.tan(0.46) / a) * 57.3);
        return k;
    },
    draw(renderer, tint) {
        const { cam, near } = this; cam.fov = this.fov * (this.zoom || 1); near.fov = cam.aspect > 1 ? 50 : 62; for (const c of [cam, near]) c.updateProjectionMatrix();
        const t = Math.tan(cam.fov * Math.PI / 360); this.sky.uniforms.uLook.value.set(-cam.rotation.y, cam.rotation.x, t * cam.aspect, t); this.post.material.uniforms.uTint.value.set(...tint);
        for (let i = this.used; i < this.pool.length; i++) this.pool[i].visible = false; this.used = 0; this.bits.done(); this.gun.done();
        const was = renderer.autoClear; renderer.autoClear = false;
        renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, cam); renderer.clearDepth(); renderer.render(this.front, near);
        renderer.setRenderTarget(null); this.post.render(renderer); renderer.autoClear = was;
    },
    seen(p) { const v = new THREE.Vector3(...p).project(this.cam); return [(v.x + 1) / 2 * this.w, (1 - v.y) / 2 * this.h, v.z < 1]; },
};
