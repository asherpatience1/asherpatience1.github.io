// Where Hexfront is played: a moonlit garden on an island in the clouds. One painting for the ground, and nine models
// (trees, ruins, crystals, lanterns) placed around it many times over but drawn as a single shape.
import * as THREE from './vendor/three.bundle.min.js';

let scene, at, things = [];
export const setGround = (s, v) => { scene = s; at = v; };

// what, x, z, size, turn
const PLACES = [
    // behind the board
    ['arch', 0, -5.9, 2.5, 0], ['tree', -4.2, -7.0, 3.6, 0.4], ['bloom', 4.3, -7.1, 3.7, -0.5], ['bloom', -7.6, -6.3, 3.9, 0.9], ['tree', 7.7, -6.6, 4.2, 2.6], ['column', -1.95, -5.5, 1.9, 0.3], ['column', 1.95, -5.5, 1.9, -0.6],
    ['lantern', -3.2, -4.95, 1.05, 0.2], ['lantern', 3.2, -4.95, 1.05, -0.2], ['crystal', -5.7, -5.2, 1.3, 0.3], ['shroom', 6.0, -5.2, 1.0, 0.5], ['rocks', 2.2, -7.5, 1.1, 1], ['rocks', -2.2, -7.6, 1.0, 2.6],
    // the left side
    ['dragon', -5.9, -2.7, 1.7, 1.1], ['lantern', -5.3, -0.2, 1.0, 0.5], ['lantern', -5.3, 1.8, 1.0, 0.9], ['shroom', -6.7, -0.9, 0.95, 0], ['tree', -9.0, -2.4, 3.4, 1.4], ['crystal', -7.4, 2.9, 1.5, 0.7], ['bloom', -9.1, 3.0, 3.1, 2], ['rocks', -6.4, 4.4, 0.9, 0.4], ['column', -6.0, 5.6, 1.5, 0.8], ['tree', -8.2, 7.0, 2.8, 0.2], ['shroom', -5.4, 3.4, 0.6, 2],
    // the right side
    ['dragon', 5.9, -2.7, 1.7, -1.1], ['lantern', 5.3, -0.2, 1.0, -0.5], ['lantern', 5.3, 1.8, 1.0, -0.9], ['crystal', 7.0, -0.9, 1.3, 1.8], ['bloom', 9.1, -2.5, 3.5, 0.6], ['shroom', 7.3, 2.8, 1.2, 1], ['tree', 9.2, 2.9, 3.2, 3], ['rocks', 6.3, 4.3, 0.95, 2.2], ['column', 6.1, 5.6, 1.3, 2], ['bloom', 8.4, 7.0, 2.6, 1.2], ['crystal', 5.4, 3.3, 0.6, 0],
    // in front, low
    ['rocks', -2.6, 8.2, 0.9, 1.4], ['shroom', 2.8, 8.0, 0.8, 0.3], ['lantern', -1.3, 6.9, 0.9, 0], ['lantern', 1.3, 6.9, 0.9, 0],
];
const LIGHTS = PLACES.filter(p => p[0] === 'lantern' || p[0] === 'crystal' || p[0] === 'shroom');
const FLIES = Array.from({ length: 46 }, (_, i) => ({ x: Math.sin(i * 12.9898) * 10, z: Math.cos(i * 78.233) * 8 - 0.5, s: i * 2.399, v: 0.2 + (i % 7) * 0.05 })).filter(f => Math.abs(f.x) > 4.4 || f.z < -4.4);

const ground = /* glsl */`
uniform sampler2D map; uniform float uTime; varying vec2 vP;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.55); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
    vec2 uv = (vP - vec2(0.0, 0.8)) / vec2(27.4, 20.4) + vec2(0.5, 0.503);
    vec2 d = abs(uv - 0.5); float inside = smoothstep(0.5, 0.40, max(d.x, d.y * 1.02));
    vec2 q = vP * 0.16 + vec2(uTime * 0.03, uTime * 0.012);
    float mist = noise(q) * 0.55 + noise(q * 2.3 - uTime * 0.02) * 0.30 + noise(q * 5.1) * 0.15;
    vec3 deep = mix(vec3(0.010, 0.022, 0.060), vec3(0.085, 0.165, 0.340), mist * mist * 1.5);
    vec3 c = texture2D(map, clamp(uv, 0.0, 1.0)).rgb;
    float court = smoothstep(4.6, 4.0, abs(vP.x)) * smoothstep(5.4, 4.8, abs(vP.y - 0.8));
    c *= mix(0.84, 0.60, court);
    float far = length((vP - vec2(0.0, 0.8)) / vec2(11.0, 9.0));
    c = mix(c, deep, smoothstep(0.35, 0.8, mist) * smoothstep(0.85, 1.25, far) * 0.6);
    c = mix(deep, c, inside);
    gl_FragColor = vec4(c, 1.0);
}`;
const vertexShader = /* glsl */`
attribute vec3 norm; uniform vec3 uAt; uniform float uTime; varying vec2 vUv2; varying vec3 vN; varying float vH;
void main() {
    vec3 p = position; p.x += sin(uTime * 0.9 + p.x + p.z) * 0.018 * p.y * p.y * 0.35;                     // a breath of wind at the top of the trees
    vUv2 = uv; vN = norm; vH = p.y; gl_Position = projectionMatrix * viewMatrix * vec4(p + uAt, 1.0);
}`;
const fragmentShader = /* glsl */`
uniform sampler2D map; varying vec2 vUv2; varying vec3 vN; varying float vH;
void main() {
    vec3 c = texture2D(map, vUv2).rgb, n = normalize(vN); if (!gl_FrontFacing) n = -n;
    float key = max(dot(n, normalize(vec3(-0.45, 0.8, 0.45))), 0.0), top = max(c.r, max(c.g, c.b));
    vec3 lit = c * (vec3(0.30, 0.34, 0.46) + (0.5 + 0.5 * n.y) * vec3(0.14, 0.18, 0.26) + key * vec3(0.42, 0.48, 0.58));
    lit = mix(lit, c * 1.15, smoothstep(0.72, 0.95, top)) * (0.55 + 0.45 * smoothstep(0.0, 0.7, vH));        // what is bright in the paint gives light of its own
    gl_FragColor = vec4(lit, 1.0);
}`;

export const arena = {
    async load(unpack, picture) {
        const [{ buf, head, p0 }, paint, skin] = await Promise.all([unpack('arena.pack'), picture('ground.webp'), picture('props.webp')]);
        const total = Math.max(...Object.values(head).map(h => h[0] + h[1])), n0 = p0 + total * 8, u0 = n0 + total * 4, i0 = u0 + total * 4;
        const nv = PLACES.reduce((s, p) => s + head[p[0]][1], 0), ni = PLACES.reduce((s, p) => s + head[p[0]][3], 0);
        const pos = new Float32Array(nv * 3), norm = new Int8Array(nv * 4), uv = new Uint16Array(nv * 2), index = new Uint32Array(ni); let v = 0, i = 0;
        for (const [id, x, z, s, turn] of PLACES) {
            const [v1, vn, i1, n] = head[id], P = new Int16Array(buf, p0 + v1 * 8, vn * 4), N = new Int8Array(buf, n0 + v1 * 4, vn * 4), I = new Uint16Array(buf, i0 + i1 * 2, n), a = Math.cos(turn), b = Math.sin(turn);
            for (let k = 0; k < vn; k++) {
                const [X, Y, Z] = [P[k * 4], P[k * 4 + 1], P[k * 4 + 2]], o = (v + k) * 3, q = (v + k) * 4;
                pos[o] = x + (X * a + Z * b) / 16383 * s; pos[o + 1] = Y / 16383 * s; pos[o + 2] = z + ((Z * a - X * b) - Y * 0.22) / 16383 * s;      // leaning back a little, to be seen from above
                norm[q] = N[k * 4] * a + N[k * 4 + 2] * b; norm[q + 1] = N[k * 4 + 1]; norm[q + 2] = N[k * 4 + 2] * a - N[k * 4] * b;
            }
            uv.set(new Uint16Array(buf, u0 + v1 * 4, vn * 2), v * 2); for (let k = 0; k < n; k++) index[i + k] = I[k] + v;
            v += vn; i += n;
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('norm', new THREE.BufferAttribute(norm, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(index, 1));
        const uTime = this.time = { value: 0 }, uAt = { value: at };
        const earth = new THREE.Mesh(new THREE.PlaneGeometry(120, 90), new THREE.ShaderMaterial({ uniforms: { map: { value: paint }, uAt, uTime }, side: 2, transparent: true, blending: 0, depthTest: false, depthWrite: false, fragmentShader: ground,
            vertexShader: 'uniform vec3 uAt; varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(vec3(position.x, 0.0, position.y) + uAt, 1.0); }' }));
        const props = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { map: { value: skin }, uAt, uTime }, side: 2, transparent: true, blending: 0, vertexShader, fragmentShader }));
        earth.renderOrder = 1; props.renderOrder = 3; things = [earth, props];
        for (const m of things) { m.frustumCulled = false; m.visible = !!this.on; scene.add(m); }
    },
    show(on, t, dot, big) {                         // dot and big: for the lights and the fireflies
        this.on = on; for (const m of things) m.visible = on;
        if (!on || !this.time) return; this.time.value = t;
        for (const [id, x, z, s] of LIGHTS) { const warm = id === 'lantern', f = warm ? 0.85 + Math.sin(t * 9 + x * 5) * 0.06 + Math.sin(t * 23 + z * 3) * 0.05 : 0.8 + Math.sin(t * 1.3 + x) * 0.2; dot(x, s * 0.5, z + 0.1, warm ? [0.42, 0.20, 0.05] : id === 'crystal' ? [0.10, 0.12, 0.34] : [0.02, 0.20, 0.20], f * 0.8, s * (warm ? 1.9 : 1.5)); }
        for (const f of FLIES) { const g = Math.max(0, Math.sin(t * 1.1 + f.s)); dot(f.x + Math.sin(t * f.v + f.s) * 0.8, 0.5 + Math.sin(t * 0.6 + f.s * 3) * 0.35, f.z + Math.cos(t * f.v * 0.8 + f.s) * 0.8, [1, 0.85, 0.4], g, 0.055 * big); }
    },
};
