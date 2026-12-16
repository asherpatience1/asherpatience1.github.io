// The music of Duck and Cover: eight bars in D minor, going round. It is worked out by the browser when the game first starts, as
// four layers that always play together; the less time there is left, the more of them you hear. Soft edges, no bright tops, low in the mix.
const RATE = 24000, BEAT = 60 / 126, BAR = BEAT * 4, LONG = BAR * 8, TAIL = 2, LOUD = 0.2, MIX = [1, 2.4, 0.8, 4.5];
const BASS = [38, 38, 34, 31, 38, 38, 39, 33], CHORD = [[57, 62, 65], [57, 62, 65], [58, 62, 65], [58, 62, 67], [57, 62, 65], [57, 62, 65], [58, 63, 67], [57, 61, 64]];
const RUN = [0, 0, 1, 0, 2, 0, 1, 0, 0, 0, 1, 0, 2, 1, 2, 1], hz = n => 440 * 2 ** ((n - 69) / 12);

async function layer(write) {                           // what rings on past the end is folded back over the beginning, so the loop has no seam
    const c = new OfflineAudioContext(2, Math.ceil((LONG + TAIL) * RATE), RATE), dry = c.createGain(), room = c.createConvolver(), wet = c.createGain(), echo = c.createBuffer(2, RATE * 1.6, RATE);
    for (const s of [0, 1]) { const d = echo.getChannelData(s); let low = 0; for (let i = 0; i < d.length; i++) { low += (Math.random() * 2 - 1 - low) * 0.35; d[i] = low * Math.min(1, i / 400) * Math.exp(-i / RATE * 4.2); } }
    room.buffer = echo; wet.gain.value = 0.45; dry.connect(c.destination); dry.connect(room).connect(wet).connect(c.destination);
    const hiss = c.createBuffer(1, RATE, RATE), h = hiss.getChannelData(0); for (let i = 0; i < RATE; i++) h[i] = Math.random() * 2 - 1;
    // a note: from `at`, rising over `rise`, held until `len`, gone by about `len + fall`; tops: the filter at its start and end
    const note = (pitch, at, { wave = 'sawtooth', rise = 0.02, len = 0.1, fall = 0.15, loud = 0.2, tops = [1200, 500], pan = 0, spread = 0, shake = 0 }) => {
        const v = c.createGain(), f = c.createBiquadFilter(), p = c.createStereoPanner(); f.type = 'lowpass'; f.Q.value = 0.4; f.frequency.setValueAtTime(tops[0], at); f.frequency.linearRampToValueAtTime(tops[1], at + len + fall * 0.5); p.pan.value = pan;
        v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(loud, at + rise); v.gain.setValueAtTime(loud, at + Math.max(rise, len)); v.gain.setTargetAtTime(0, at + Math.max(rise, len), fall / 3); f.connect(v).connect(p).connect(dry);
        const off = spread ? [-spread, 0, spread] : [0]; for (const d of off) { const o = c.createOscillator(), g = c.createGain(); o.type = wave; o.frequency.value = hz(pitch); o.detune.value = d; g.gain.value = 1 / off.length; o.connect(g).connect(f); o.start(at); o.stop(at + len + fall * 2); }
        if (shake) { const w = c.createOscillator(), g = c.createGain(); w.frequency.value = shake; g.gain.value = loud * 0.35; w.connect(g).connect(v.gain); w.start(at); w.stop(at + len); }
    };
    const drum = (at, loud, from = 100, to = 52, fall = 0.3) => { const o = c.createOscillator(), v = c.createGain(); o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(to, at + 0.09); v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(loud, at + 0.008); v.gain.setTargetAtTime(0, at + 0.012, fall / 3); o.connect(v).connect(dry); o.start(at); o.stop(at + fall * 2.5); };
    const brush = (at, loud, pitch, fall, pan = 0) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), v = c.createGain(), p = c.createStereoPanner(); s.buffer = hiss; f.type = 'bandpass'; f.frequency.value = pitch; f.Q.value = 0.8; p.pan.value = pan; v.gain.setValueAtTime(0, at); v.gain.linearRampToValueAtTime(loud, at + 0.006); v.gain.setTargetAtTime(0, at + 0.008, fall / 3); s.connect(f).connect(v).connect(p).connect(dry); s.start(at, Math.random() * 0.5, fall * 2.5); };
    for (let b = 0; b < 8; b++) write(b, b * BAR, BEAT / 4, { note, drum, brush });
    const all = await c.startRendering(), n = Math.round(LONG * RATE), loop = new AudioBuffer({ numberOfChannels: 2, length: n, sampleRate: RATE });
    for (const s of [0, 1]) { const from = all.getChannelData(s), to = loop.getChannelData(s); to.set(from.subarray(0, n)); for (let i = n; i < from.length; i++) to[i - n] += from[i]; }
    return loop;
}
const LAYERS = [
    (b, t, q, { note }) => {                              // a low pulse and a held chord
        for (const i of [0, 3, 4, 6, 8, 11, 12, 14]) note(BASS[b], t + i * q, { wave: 'triangle', rise: 0.015, len: q * 0.9, fall: 0.16, loud: i % 8 ? 0.3 : 0.42, tops: [420, 180] });
        CHORD[b].forEach((n, i) => note(n - 12, t, { rise: 0.5, len: BAR * 0.8, fall: 0.9, loud: 0.07, tops: [380, 620], spread: 7, pan: (i - 1) * 0.5 }));
    },
    (b, t, q, { note, brush }) => {                       // short strings, always moving
        RUN.forEach((k, i) => { note(CHORD[b][k], t + i * q, { rise: 0.012, len: 0.05, fall: 0.15, loud: i % 4 ? 0.10 : 0.16, tops: [1700, 600], spread: 9, pan: -0.35 }); if (i % 2 === 0) brush(t + i * q, i % 4 ? 0.028 : 0.014, 5200, 0.06, 0.3); });
    },
    (b, t, q, { note, drum, brush }) => {                 // drums, and horns that swell
        for (const [i, l] of [[0, 0.5], [3, 0.26], [6, 0.34], [8, 0.42], [11, 0.26], [14, 0.34]]) drum(t + i * q, l, i % 8 ? 118 : 92, i % 8 ? 70 : 50);
        for (const i of b % 4 === 3 ? [4, 10, 12, 13, 14, 15] : [4, 12]) brush(t + i * q, 0.10 + (i > 12 ? (i - 12) * 0.012 : 0), 1500, 0.16, 0.1);
        for (const n of [BASS[b] + 12, BASS[b] + 19]) note(n, t, { rise: BAR * 0.6, len: BAR * 0.75, fall: 0.4, loud: 0.12, tops: [260, 900], spread: 6, pan: 0.2 });
    },
    (b, t, q, { note }) => {                              // high strings that tremble, and the run again an octave up
        note([81, 82, 82, 79, 81, 82, 79, 80][b], t, { rise: 0.4, len: BAR * 0.9, fall: 0.5, loud: 0.06, tops: [2000, 2600], spread: 8, pan: 0.3, shake: 12.6 });
        RUN.forEach((k, i) => note(CHORD[b][k] + 12, t + i * q, { rise: 0.01, len: 0.04, fall: 0.11, loud: i % 4 ? 0.05 : 0.085, tops: [2300, 900], spread: 10, pan: 0.4 }));
    },
];
let made = null, now = null;
// one layer after another, so that the page never stops for long
export const compose = () => made ||= (async () => { const loops = []; for (const l of LAYERS) loops.push(await layer(l)); return loops; })().catch(() => []);
const up = (v, a, b) => Math.max(0, Math.min(1, (v - a) / (b - a)));
function begin(audio) {
    now = { audio, all: audio.createGain(), parts: [], last: {} }; now.all.gain.value = 0; now.all.connect(audio.destination); const mine = now;
    compose().then(loops => {
        if (now !== mine) return; const at = audio.currentTime + 0.05;
        for (const [i, b] of loops.entries()) { const s = audio.createBufferSource(), v = audio.createGain(), m = audio.createGain(); m.gain.value = MIX[i]; s.buffer = b; s.loop = true; v.gain.value = 0; s.connect(v).connect(m).connect(mine.all); s.start(at); mine.parts.push({ s, v }); }
    });
}
const glide = (param, key, to, slow) => { if (Math.abs((now.last[key] ?? -1) - to) < 0.004) return; now.last[key] = to; param.setTargetAtTime(to, now.audio.currentTime, slow); };
// called every frame. at: { fight, left and whole: seconds on the clock, boss }; false: quiet for now; nothing: the game is closed
export function music(audio, at) {
    if (now && (at === undefined || audio !== now.audio)) { const { all, parts, audio: a } = now; now = null; all.gain.setTargetAtTime(0, a.currentTime, 0.12); for (const p of parts) p.s.stop(a.currentTime + 0.8); }
    if (!audio || at === undefined) return; if (!now) { if (!at) return; begin(audio); }
    glide(now.all.gain, 'all', at ? LOUD : 0, at ? 0.5 : 0.25); if (!at || !now.parts.length) return;
    const gone = at.fight ? 1 - at.left / at.whole : 0, end = at.fight ? 1 - up(at.left, 6, 20) : 0;
    const want = at.fight ? [1, Math.max(0.4 + 0.6 * up(gone, 0.1, 0.4), end), Math.max(up(gone, 0.35, 0.65), at.boss ? 0.6 : 0, end), end] : [0.8, 0.12, 0, 0];
    now.parts.forEach((p, i) => { glide(p.v.gain, i, want[i], 0.9); glide(p.s.playbackRate, 'r' + i, 1 + 0.07 * Math.round(end * 8) / 8, 0.4); });              // and a little faster for the last seconds
}
