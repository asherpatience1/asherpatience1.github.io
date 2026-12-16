// Polygon shapes drawn as points along their edges. A game fills one shared buffer every frame
// and theSite.js draws it. A shape is a list of edges, baked into points once.

export const INK = 42000;
export const eye = { y: 0.3, z: 0.95 };                      // the way to the camera, for shading: each game sets its own
export const ink = { pos: new Float32Array(INK * 3), col: new Float32Array(INK * 4), n: 0 };

export function dot(x, y, z, c, b, size) {
    if (ink.n >= INK) return;
    const i = ink.n++, p = i * 3, q = i * 4;
    ink.pos[p] = x; ink.pos[p + 1] = y; ink.pos[p + 2] = z;
    ink.col[q] = c[0] * b; ink.col[q + 1] = c[1] * b; ink.col[q + 2] = c[2] * b; ink.col[q + 3] = size;
}

// ---- building: an edge is [ax, ay, az, bx, by, bz, nx, ny, nz]

// an outline of [x, z] corners, pulled up from y0 to y1; the top can be smaller or shifted
export function prism(outline, y0, y1, top = 1, shift = 0) {
    const n = outline.length, cx = outline.reduce((s, p) => s + p[0], 0) / n, cz = outline.reduce((s, p) => s + p[1], 0) / n, cy = (y0 + y1) / 2;
    const low = outline.map(([x, z]) => [x, y0, z]), high = outline.map(([x, z]) => [cx + (x - cx) * top, y1, cz + (z - cz) * top + shift]);
    const out = [], edge = (a, b) => {
        const m = [(a[0] + b[0]) / 2 - cx, ((a[1] + b[1]) / 2 - cy) * 1.5, (a[2] + b[2]) / 2 - cz], l = Math.hypot(...m) || 1;
        out.push([...a, ...b, m[0] / l, m[1] / l, m[2] / l]);
    };
    for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        edge(low[i], low[j]);
        if (top > 0) edge(high[i], high[j]);
        edge(low[i], high[i]);
    }
    return out;
}
// the same, standing up: an outline of [x, y] corners, from z0 to z1 deep
export const plate = (outline, z0, z1, top = 1) => prism(outline, z0, z1, top).map(e => [e[0], e[2], e[1], e[3], e[5], e[4], e[6], e[8], e[7]]);
export const ngon = (n, r, turn = 0, star = 1) => Array.from({ length: n }, (_, i) => { const a = turn + i / n * Math.PI * 2, k = i % 2 ? r * star : r; return [Math.sin(a) * k, Math.cos(a) * k]; });
export const box = (x, y, z, w, h, l) => prism([[x - w / 2, z - l / 2], [x + w / 2, z - l / 2], [x + w / 2, z + l / 2], [x - w / 2, z + l / 2]], y - h / 2, y + h / 2);
// half an outline, front to back, mirrored to the other side
export const sym = half => [...half, ...half.filter(p => p[0] !== 0).reverse().map(([x, z]) => [-x, z])];
export const move = (list, x, y, z) => list.map(e => [e[0] + x, e[1] + y, e[2] + z, e[3] + x, e[4] + y, e[5] + z, e[6], e[7], e[8]]);
export const flip = list => list.map(e => [-e[0], e[1], e[2], -e[3], e[4], e[5], -e[6], e[7], e[8]]);
export const both = list => [...list, ...flip(list)];

const STRIDE = 10;
export function bake(list, gap = 0.07) {
    const rows = [];
    for (const [ax, ay, az, bx, by, bz, nx, ny, nz] of list) {
        const d = [bx - ax, by - ay, bz - az], n = Math.max(2, Math.round(Math.hypot(...d) / gap));
        for (let i = 0; i < n; i++) rows.push(ax, ay, az, ...d, i / n, nx, ny, nz);
    }
    return new Float32Array(rows);
}

// ---- placing: a pose is a 3 x 3 turn and a position

export function pose(x, y, z, yaw = 0, pitch = 0, roll = 0, s = 1) {
    const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch), e = Math.cos(roll), f = Math.sin(roll);
    return [(a * e + b * d * f) * s, (b * d * e - a * f) * s, b * c * s, c * f * s, c * e * s, -d * s, (a * d * f - b * e) * s, (b * f + a * d * e) * s, a * c * s, x, y, z];
}
export function within(p, q) {
    const o = new Array(12);
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) o[r * 3 + k] = p[r * 3] * q[k] + p[r * 3 + 1] * q[3 + k] + p[r * 3 + 2] * q[6 + k];
    for (let r = 0; r < 3; r++) o[9 + r] = p[r * 3] * q[9] + p[r * 3 + 1] * q[10] + p[r * 3 + 2] * q[11] + p[9 + r];
    return o;
}

// points slide along the edges; edges on the far side are dim, which makes a see-through shape read as solid
export function draw(shape, m, c, bright, size, flow = 0) {
    const n = Math.min(shape.length / STRIDE, INK - ink.n), { pos, col } = ink;
    const k = 1 / (Math.hypot(m[0], m[3], m[6]) || 1), vy = eye.y * k, vz = eye.z * k;
    let p = ink.n * 3, q = ink.n * 4;
    for (let i = 0, o = 0; i < n; i++, o += STRIDE) {
        let t = shape[o + 6] + flow; t -= Math.floor(t);
        const x = shape[o] + shape[o + 3] * t, y = shape[o + 1] + shape[o + 4] * t, z = shape[o + 2] + shape[o + 5] * t;
        const nx = shape[o + 7], ny = shape[o + 8], nz = shape[o + 9];
        const f = (m[3] * nx + m[4] * ny + m[5] * nz) * vy + (m[6] * nx + m[7] * ny + m[8] * nz) * vz;
        const b = bright * Math.max(0.12, Math.min(1, 0.5 + f * 1.1));
        pos[p++] = m[0] * x + m[1] * y + m[2] * z + m[9];
        pos[p++] = m[3] * x + m[4] * y + m[5] * z + m[10];
        pos[p++] = m[6] * x + m[7] * y + m[8] * z + m[11];
        col[q++] = c[0] * b; col[q++] = c[1] * b; col[q++] = c[2] * b; col[q++] = size;
    }
    ink.n += Math.max(n, 0);
}
// where the points of a shape are now, for breaking it apart
export function each(shape, m, step, fn) {
    for (let o = 0; o < shape.length; o += STRIDE * step) {
        const t = shape[o + 6], x = shape[o] + shape[o + 3] * t, y = shape[o + 1] + shape[o + 4] * t, z = shape[o + 2] + shape[o + 5] * t;
        fn(m[0] * x + m[1] * y + m[2] * z + m[9], m[3] * x + m[4] * y + m[5] * z + m[10], m[6] * x + m[7] * y + m[8] * z + m[11]);
    }
}
