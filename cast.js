// The Hexfront characters: textured models that share one file of shapes and four textures, loaded the first time they are
// needed. There is no skeleton: every point knows whether it belongs to an arm or a leg, and the shader turns those about the
// shoulder and the hip. moves() below decides how: walking, winding up, striking, casting, cheering.
import * as THREE from './vendor/three.bundle.min.js';
import { setGround, arena } from './arena.js';

const DIR = 'assets/cast/', WHERE = {};
const pool = [];
let shapes = null, asked = null, used = 0, scene, at;

export const setStage = (s, v) => { scene = s; at = v; setGround(s, v); };             // theSite.js says where the models go

const vertexShader = /* glsl */`
attribute vec4 norm;                                                     // w: below a half a leg, above it an arm; the sign is the side
uniform vec3 uAt, uPos; uniform vec4 uRig, uArms, uBody; uniform vec2 uLegs; uniform float uYaw, uSize;
varying vec2 vUv2; varying vec3 vN, vV, vP;
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
void main() {
    vec3 p = position * 2.0, n = norm.xyz;
    vP = p;
    float part = abs(norm.w), side = sign(norm.w), h = clamp(p.y, 0.0, 1.0);
    if (part > 0.504) {                                                  // uRig: left and right shoulder, their height, the hip's
        float arm = part * 2.0 - 1.0; vec2 at = side < 0.0 ? vec2(uRig.x, uArms.x) : vec2(uRig.y, uArms.y);
        mat2 m = turn(at.y * arm); p.yz = m * (p.yz - vec2(uRig.z, 0.0)) + vec2(uRig.z, 0.0); n.yz = m * n.yz;
        p.y += (side < 0.0 ? uArms.z : uArms.w) * arm;
    } else if (part > 0.0) {                                             // uLegs: the swing, and which foot is in the air
        float leg = part * 2.0; mat2 m = turn(uLegs.x * side * leg); p.yz = m * (p.yz - vec2(uRig.w, 0.0)) + vec2(uRig.w, 0.0); n.yz = m * n.yz;
        p.y += max(uLegs.y * side, 0.0) * 0.09 * leg;
    }
    p.y *= 1.0 + uBody.w; p.xz *= 1.0 - uBody.w * 0.6;                    // uBody: lean, twist, roll, stretch
    mat2 m = turn(uBody.y * (h - 0.2) * 1.3); p.xz = m * p.xz; n.xz = m * n.xz;
    m = turn(uBody.x * (0.3 + h * 0.7)); p.yz = m * p.yz; n.yz = m * n.yz;
    m = turn(uBody.z); p.xy = m * p.xy; n.xy = m * n.xy;
    m = turn(uYaw); p.xz = m * p.xz; n.xz = m * n.xz;
    p.yz = turn(0.24) * p.yz;                                            // everyone leans back a little, to be seen from above
    vec4 mv = viewMatrix * vec4(p * uSize + uPos + uAt, 1.0);
    gl_Position = projectionMatrix * mv;
    vUv2 = uv; vN = n; vV = normalize((vec4(-mv.xyz, 0.0) * viewMatrix).xyz);
}`;
const fragmentShader = /* glsl */`
uniform sampler2D map; uniform vec3 uTeam, uMood; uniform float uGone, uDim;                      // uMood: hurt, cast, stunned
varying vec2 vUv2; varying vec3 vN, vV, vP;
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
void main() {
    float left = hash(floor(vP * 26.0)) - uGone * 1.15 + (1.0 - vP.y) * 0.12 * step(0.001, uGone);
    if (uGone > 0.0 && left < 0.0) discard;
    vec3 c = pow(texture2D(map, vUv2).rgb, vec3(0.86)), n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    float key = max(dot(n, normalize(vec3(-0.45, 0.8, 0.55))), 0.0), sky = 0.5 + 0.5 * n.y, rim = pow(1.0 - max(dot(n, vV), 0.0), 3.0);
    vec3 lit = c * (vec3(0.46, 0.47, 0.54) + sky * vec3(0.14, 0.14, 0.18) + key * vec3(0.62, 0.58, 0.50));
    lit += uTeam * rim * 0.55 * (0.4 + 0.6 * sky);
    lit = mix(lit, vec3(dot(lit, vec3(0.33))) * vec3(0.8, 0.9, 1.2), uMood.z * 0.6);
    lit += uMood.x * vec3(0.55) + uMood.y * (uTeam * 0.35 + c * 0.35);
    if (uGone > 0.0) lit += uTeam * 1.4 * smoothstep(0.16, 0.0, left);
    gl_FragColor = vec4(lit * uDim, 1.0);
}`;

// a packed file of shapes: what is in it, and where each kind of number starts
export async function unpack(name) {
    const packed = await fetch(DIR + name).then(r => { if (!r.ok) throw new Error(r.status); return r.body.pipeThrough(new DecompressionStream('gzip')); });
    const buf = await new Response(packed).arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    return { buf, head, p0: 4 + n };
}
export async function picture(name) {
    const img = new Image(); img.src = DIR + name; await img.decode();
    const t = new THREE.Texture(img); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true;
    return t;
}
async function load() {
    const [{ buf, head, p0 }, ...maps] = await Promise.all([unpack('cast.pack'), ...[1, 2, 3, 4].map(k => picture(`cast${k}.webp`))]);
    const total = Math.max(...Object.values(head).map(h => h[1] + h[2])), n0 = p0 + total * 8, u0 = n0 + total * 4, i0 = u0 + total * 4;
    const made = {};
    for (const [id, [sheet, v, vn, i, count, left, right, shoulder, hip, style, hand]] of Object.entries(head)) {
        const g = new THREE.BufferGeometry(), pos = new Int16Array(buf, p0 + v * 8, vn * 4);
        g.setAttribute('position', new THREE.BufferAttribute(pos, 4, true));
        g.setAttribute('norm', new THREE.BufferAttribute(new Int8Array(buf, n0 + v * 4, vn * 4), 4, true));
        g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(buf, u0 + v * 4, vn * 2), 2, true));
        g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, i0 + i * 2, count), 1));
        made[id] = { g, map: maps[sheet], pos, vn, rig: [left, right, shoulder, hip], style, hand };
    }
    shapes = made;
}
export const ready = () => asked ||= Promise.all([load(), arena.load(unpack, picture)]).catch(e => { asked = null; console.warn('characters', e); });

// ---- how they move. Each style has a wind-up and a strike: [left arm, right arm, lift left, lift right, lean, twist, stretch, forward, up]
// Arms: 0 hangs, 1.5 points ahead, 3 is overhead. A minus lean goes forward. They are written for the right hand and mirrored for the left.
const STYLE = {
    chop:  [[0.5, 2.6, 0, 0.04, 0.2, 0.4, 0.04, -0.06, 0.02], [-0.5, 0.75, 0, -0.05, -0.36, -0.45, -0.05, 0.3, 0]],
    slash: [[0.9, 2.1, 0, 0, 0.1, 0.65, 0, -0.05, 0.02], [-0.6, 1.1, 0, 0, -0.28, -0.75, 0, 0.32, 0.03]],
    punch: [[0.7, -0.9, 0, 0.03, 0.1, 0.55, -0.03, -0.1, 0], [-0.5, 1.65, 0, 0, -0.24, -0.6, 0.03, 0.3, 0]],
    staff: [[0.3, 0.12, 0, 0.16, 0.14, 0.25, 0.04, -0.04, 0.02], [1.2, -0.3, 0.02, 0, -0.24, -0.2, -0.03, 0.08, 0]],
    bow:   [[1.5, 0.7, 0, 0.04, 0.1, 0.45, 0, 0, 0], [0.5, 0.9, 0, 0.02, 0.16, 0.3, 0, -0.06, 0]],
    gun:   [[0, 0, 0, 0, -0.1, 0.12, -0.04, 0.03, 0], [0, 0, 0, 0, 0.3, -0.1, -0.05, -0.18, 0.02]],
    pour:  [[0, 0, 0, 0, 0.16, 0.2, 0.05, -0.04, 0.03], [0, 0, 0, 0, -0.28, -0.2, -0.04, 0.08, 0]],
    bite:  [[0.3, 0.3, 0, 0, 0.2, 0, -0.17, -0.12, 0], [-0.2, -0.2, 0, 0, -0.42, 0, 0.15, 0.36, 0.12]],
};
// wind and hit: how far into each (0 to 1); other: use the other hand; walk: -1, or how far through a stride
export function moves(id, t, { wind = 0, hit = 0, other = false, walk = -1, cast = 0, cheer = 0 } = {}) {
    const { style, hand } = shapes?.[id] || {}, [a, b] = STYLE[style] || STYLE.bite, left = hand === 'L' || hand === 'B' && other, m = a.map((v, i) => v * wind + b[i] * hit);
    const o = { aL: left ? m[1] : m[0], aR: left ? m[0] : m[1], lL: left ? m[3] : m[2], lR: left ? m[2] : m[3], lean: m[4], twist: left ? -m[5] : m[5], roll: 0, stretch: m[6], ahead: m[7], up: m[8], leg: 0, foot: 0 };
    const idle = Math.sin(t * 2.2); o.stretch += idle * 0.014; o.aL += idle * 0.05; o.aR -= idle * 0.05;
    if (walk >= 0) {
        const p = walk * Math.PI * 2, s = Math.sin(p);
        o.leg = s * 0.8; o.foot = Math.cos(p); o.aL += style === 'staff' ? s * 0.15 : s * 0.55; o.aR -= style === 'staff' ? s * 0.15 : s * 0.55; o.lean -= 0.16; o.twist += s * 0.16; o.roll = Math.cos(p) * 0.06; o.up += Math.abs(s) * 0.05;
        if (style === 'bite') { o.up += Math.abs(s) * 0.16; o.stretch += (Math.abs(s) - 0.5) * 0.2; }
    }
    if (cast) { const c = Math.sin(cast * Math.PI), big = style === 'staff' ? 0.5 : 2.3; o.aL += c * big; o.aR += c * big; o.lL += c * 0.05; o.lR += c * (style === 'staff' ? 0.2 : 0.05); o.lean += c * 0.12; o.up += c * 0.16; o.stretch += c * 0.08; }
    if (cheer) { const s = Math.abs(Math.sin(t * 6)); o.up += s * 0.18 * cheer; o.stretch += (s - 0.4) * 0.1 * cheer; const big = style === 'staff' ? 0.3 : 2.5; o.aL += big * cheer; o.aR += big * cheer; }
    if (hand === 'F') { const f = Math.sin(t * (id === 'wasp' ? 46 : 7)) * (walk >= 0 ? 0.7 : 0.45); o.lL = f * 0.06; o.lR = f * 0.06; o.aL = f; o.aR = f; }       // wings
    return o;
}

// each frame: begin, show every character, end
export const begin = () => { used = 0; };
const STILL = { aL: 0, aR: 0, lL: 0, lR: 0, lean: 0, twist: 0, roll: 0, stretch: 0, leg: 0, foot: 0 };
export function show(id, x, y, z, yaw, size, team, m = STILL, o = {}) {       // m from moves(); o: hurt, cast, stun, gone, dim
    const s = shapes?.[id]; if (!s) return;
    let k = pool[used++];
    if (!k) {
        const three = () => ({ value: new THREE.Vector3() }), four = () => ({ value: new THREE.Vector4() }), f = () => ({ value: 0 });
        k = new THREE.Mesh(s.g, new THREE.ShaderMaterial({ vertexShader, fragmentShader, side: 2, transparent: true, blending: 0, uniforms: { map: { value: null }, uAt: { value: at }, uPos: three(), uMood: three(), uTeam: three(), uRig: four(), uArms: four(), uBody: four(), uLegs: { value: new THREE.Vector2() }, uYaw: f(), uSize: f(), uGone: f(), uDim: f() } }));
        k.frustumCulled = false; k.renderOrder = 3; pool.push(k); scene.add(k);
    }
    const u = k.material.uniforms;
    k.visible = true; k.geometry = s.g; u.map.value = s.map;
    u.uPos.value.set(x, y, z); u.uRig.value.set(...s.rig); u.uArms.value.set(m.aL, m.aR, m.lL, m.lR); u.uBody.value.set(m.lean, m.twist, m.roll, m.stretch); u.uLegs.value.set(m.leg, m.foot);
    u.uMood.value.set(o.hurt || 0, o.cast || 0, o.stun || 0); u.uTeam.value.set(...team); u.uYaw.value = yaw; u.uSize.value = size; u.uGone.value = o.gone || 0; u.uDim.value = o.dim ?? 1;
}
export const end = () => { for (let i = used; i < pool.length; i++) pool[i].visible = false; };

// the floors: dark glass over the ground, each tile with a bright edge. A tile is { x, z, r, n, turn, c }
const floors = {};
export function floor(name, make) {
    for (const k in floors) floors[k].visible = k === name;
    if (!name || floors[name]) return;
    const pos = [], col = [], put = (p, c, e) => { pos.push(...p); col.push(...c, e); };
    for (const { x, z, r, n, turn = 0, c } of make()) { const p = i => [x + Math.sin(turn + i / n * 2 * Math.PI) * r, 0.01, z + Math.cos(turn + i / n * 2 * Math.PI) * r]; for (let i = 0; i < n; i++) { put([x, 0.01, z], c, 0); put(p(i), c, r); put(p(i + 1), c, r); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(col), 4));
    const f = floors[name] = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uAt: { value: at } }, side: 2, transparent: true, blending: 1, depthTest: false, depthWrite: false,
        vertexShader: 'attribute vec4 tone; uniform vec3 uAt; varying vec4 vT; varying float vE; void main() { vT = tone; vE = tone.w > 0.0 ? 1.0 : 0.0; gl_Position = projectionMatrix * viewMatrix * vec4(position + uAt, 1.0); }',
        fragmentShader: 'varying vec4 vT; varying float vE; void main() { float r = vT.w / max(vE, 0.001), in_ = (1.0 - vE) * r, line = smoothstep(0.045, 0.015, in_), glow = smoothstep(0.32, 0.0, in_); gl_FragColor = vec4(vT.rgb * (0.26 + glow * 0.30 + line * 0.75), 0.46 + glow * 0.12 + line * 0.22); }' }));
    f.frustumCulled = false; f.renderOrder = 2; scene.add(f);
}
export const leave = () => { begin(); end(); floor(); arena.show(false); };

// n points on a character, for it to burst into
export function dust(id, n, f) {
    const s = shapes?.[id]; if (!s) return;
    for (let i = 0; i < n; i++) { const k = (Math.random() * s.vn | 0) * 4; f(s.pos[k] / 16383, s.pos[k + 1] / 16383, s.pos[k + 2] / 16383); }
}

// paintings for the shop: one picture, 6 by 6
['flint flare reef brine squall breeze shade sling mandible cinder riptide static rift hollow quartz carapace stinger eclipse',
    'harpoon gale obelisk fissure queen corona lagoon geode mantis thunder singular mountain wasp mote golem wyrm chest treant'].join(' ').split(' ').forEach((id, i) => { WHERE[id] = `${i % 6 * 20}% ${(i / 6 | 0) * 20}%`; });
export const face = (id, cls = 'face') => `<i class="${cls}" style="background-position:${WHERE[id]}"></i>`;
