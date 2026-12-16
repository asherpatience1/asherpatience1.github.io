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

// the corners of a regular shape
export const ngon = (n, r, turn = 0, star = 1) => Array.from({ length: n }, (_, i) => { const a = turn + i / n * Math.PI * 2, k = i % 2 ? r * star : r; return [Math.sin(a) * k, Math.cos(a) * k]; });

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
