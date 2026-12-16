// Falling bodies in Duck and Cover. When somebody dies, their fourteen joints become loose weights tied together by bones of
// fixed length. They keep the push of whatever hit them, fall, and lie on floors, crates and walkways. matrices() then says
// where each of the ten stiff pieces of the model has ended up.
import { world, place } from './coverworld.js';

const { abs, cos, hypot, max, min, sin, sign, sqrt } = Math, H = 1 / 60;
const HEAD = 0, NECK = 1, SHOULDER = 2, ELBOW = 4, HAND = 6, HIP = 8, KNEE = 10, FOOT = 12;             // pairs: left, then right
const TRUNK = new Set([HEAD, NECK, 2, 3, 8, 9]);
// [from, to, kind]: 0 a bone, 1 may not come closer than this share of its length
const TIES = [[2, 3, 0], [8, 9, 0], [2, 8, 0], [3, 9, 0], [2, 9, 0], [3, 8, 0], [1, 2, 0], [1, 3, 0], [1, 8, 0], [1, 9, 0], [0, 1, 0], [0, 2, 0.8], [0, 3, 0.8], [0, 8, 0.75], [0, 9, 0.75], [2, 4, 0], [3, 5, 0], [4, 6, 0], [5, 7, 0], [2, 6, 0.45], [3, 7, 0.45], [4, 3, 0.85], [5, 2, 0.85],
    [8, 10, 0], [9, 11, 0], [10, 12, 0], [11, 13, 0], [8, 12, 0.62], [9, 13, 0.62], [10, 11, 0.6], [12, 13, 0.5], [10, 2, 0.45], [11, 3, 0.45]];

export class Body {
    // push: which way, as a direction; speed in metres a second; part: where it was hit
    constructor(m, solid, push, speed, part, up = 0.6) {
        const [sx, sy, len, lx] = world.joints(m.id), s = m.size, rest = [[0, 0.97, 0], [0, sy + 0.04, 0]]; this.m = m; this.s = s; this.t = this.spare = 0; this.hit = false;
        for (const y of [sy, sy - len / 2, sy - len]) rest.push([-sx, y, 0], [sx, y, 0]); for (const y of [0.47, 0.26, 0.02]) rest.push([-lx, y, 0], [lx, y, 0]);
        const PART = [1, 0, 2, 3, 2, 3, 2, 3, 4, 5, 4, 5, 4, 5]; this.rest = rest; this.p = rest.map((r, i) => place(m, PART[i], ...r)); this.r = rest.map((_, i) => (TRUNK.has(i) ? 0.06 : 0.035) * s);
        this.ties = TIES.map(([a, b, k]) => { const l = hypot(rest[a][0] - rest[b][0], rest[a][1] - rest[b][1]) * s; return [a, b, k ? l * k : l, k > 0]; });
        const take = part === 'head' ? { 0: 2.2, 1: 1.3 } : part === 'legs' ? { 10: 1.8, 11: 1.8, 12: 1.6, 13: 1.6 } : part === 'blast' ? {} : { 1: 1.4, 2: 1.2 + Math.random(), 3: 1.2 + Math.random() }, l = hypot(push[0], push[2]) || 1, turn = (Math.random() - 0.5) * speed * 0.5;
        this.q = this.p.map((p, i) => { const k = speed * (0.7 + (take[i] || 0)), side = (i % 2 ? 1 : -1) * (i > 1 ? turn : 0); return [p[0] - (push[0] / l * k + side * cos(m.yaw)) * H, p[1] - up * speed * 0.5 * H, p[2] - (push[2] / l * k - side * sin(m.yaw)) * H]; });
        this.solid = solid.filter(b => hypot(b.x - m.x, b.z - m.z) < b.r + 5); this.out = new Float32Array(160);
    }
    step(dt, landed) {
        this.t += dt; if (this.t > 3.5) return; this.spare = min(this.spare + dt, 0.05);          // long enough to have settled
        while (this.spare >= H) {
            this.spare -= H; const { p, q, r } = this;
            for (let i = 0; i < 14; i++) { const a = p[i], b = q[i], x = a[0], y = a[1], z = a[2]; a[0] += (x - b[0]) * 0.992; a[1] += (y - b[1]) * 0.992 - 9.8 * H * H; a[2] += (z - b[2]) * 0.992; b[0] = x; b[1] = y; b[2] = z; }
            for (let n = 0; n < 7; n++) {
                for (const [a, b, l, least] of this.ties) { const A = p[a], B = p[b], x = B[0] - A[0], y = B[1] - A[1], z = B[2] - A[2], d = sqrt(x * x + y * y + z * z) || 1e-6; if (least && d >= l) continue; const k = (d - l) / d / 2; A[0] += x * k; A[1] += y * k; A[2] += z * k; B[0] -= x * k; B[1] -= y * k; B[2] -= z * k; }
                for (let i = 0; i < 14; i++) if (this.land(p[i], q[i], r[i]) && !this.hit && TRUNK.has(i)) { this.hit = true; landed?.(p[i]); }
            }
        }
    }
    land(p, q, r) {                                  // out of the floor and out of anything solid, with friction
        let on = false; const rub = () => { q[0] += (p[0] - q[0]) * 0.12; q[2] += (p[2] - q[2]) * 0.12; on = true; };
        if (p[1] < r) { p[1] = r; if (q[1] > p[1]) q[1] = p[1]; rub(); }
        for (const b of this.solid) {
            if (p[1] > b.y1 + r || p[1] < b.y0 - r) continue; const x = p[0] - b.x, z = p[2] - b.z, u = x * b.c - z * b.s, v = x * b.s + z * b.c, du = b.w + r - abs(u), dv = b.d + r - abs(v); if (du <= 0 || dv <= 0) continue;
            const top = b.y1 + r - p[1], under = b.y0 > 0.5 ? p[1] - b.y0 + r : 9;
            if (top <= min(du, dv, under) || q[1] > b.y1) { p[1] += top; if (q[1] > p[1]) q[1] = p[1]; rub(); } else if (under < min(du, dv)) p[1] -= under;
            else if (du < dv) { const k = du * (sign(u) || 1); p[0] += b.c * k; p[2] -= b.s * k; } else { const k = dv * (sign(v) || 1); p[0] += b.s * k; p[2] += b.c * k; }
        }
        return on;
    }
    matrices() {                                     // for each piece: how it has turned, and where its joint is
        const { p, rest, s, out } = this, mid = (a, b) => [0, 1, 2].map(i => (p[a][i] + p[b][i]) / 2), hips = mid(8, 9), Y = unit(less(mid(2, 3), hips)), X0 = less(p[3], p[2]), k = dot(X0, Y), X = unit([0, 1, 2].map(i => X0[i] - Y[i] * k)), trunk = [X, Y, cross(X, Y)];
        const put = (n, R, at, from) => { for (let c = 0; c < 3; c++) for (let i = 0; i < 3; i++) out[n * 16 + c * 4 + i] = R[c][i] * s; for (let i = 0; i < 3; i++) out[n * 16 + 12 + i] = at[i] - s * (R[0][i] * from[0] + R[1][i] * from[1] + R[2][i] * from[2]); out[n * 16 + 15] = 1; };
        const limb = (n, R, a, b) => { const T = swing(R, unit(less(p[a], p[b]))); put(n, T, p[a], rest[a]); return T; };
        put(0, trunk, hips, [0, 0.47, 0]); put(1, swing(trunk, unit(less(p[HEAD], p[NECK]))), p[NECK], rest[NECK]);
        for (const i of [0, 1]) { limb(3 + i * 2, limb(2 + i * 2, trunk, SHOULDER + i, ELBOW + i), ELBOW + i, HAND + i); limb(7 + i * 2, limb(6 + i * 2, trunk, HIP + i, KNEE + i), KNEE + i, FOOT + i); } return out;
    }
}
const less = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// turns a frame the shortest way so that its upright points along v
function swing(R, v) { const u = R[1], w = cross(u, v), k = 1 / max(0.02, 1 + dot(u, v)), c = dot(u, v); return [0, 2].map(i => { const a = R[i], t = cross(w, a), d = dot(w, a) * k; return unit([0, 1, 2].map(j => a[j] * c + t[j] + w[j] * d)); }).toSpliced(1, 0, v); }
