// Hexfront's sounds, made on the spot: soft low bells and breaths of air. Everything starts slowly, stays quiet, sits in one
// scale and goes through the same warm filter and small room, so no two of them clash and none of them jumps out.
const BELLS = {                                     // [note, when, how long, how loud], notes as on a keyboard: 60 is middle C
    click: [[69, 0, 0.16, 0.2]], lift: [[62, 0, 0.2, 0.2]], drop: [[57, 0, 0.28, 0.4]], no: [[52, 0, 0.3, 0.3]],
    buy: [[64, 0, 0.35, 0.35], [69, 0.07, 0.45, 0.3]], coin: [[69, 0, 0.35, 0.25], [73, 0.06, 0.4, 0.2]], xp: [[62, 0, 0.4, 0.3], [66, 0.09, 0.5, 0.25]],
    item: [[62, 0, 0.4, 0.35], [69, 0.08, 0.5, 0.25]], orb: [[66, 0, 0.6, 0.25]], pick: [[62, 0, 0.6, 0.35], [66, 0.1, 0.6, 0.3], [69, 0.2, 0.8, 0.25]],
    join: [[57, 0, 0.8, 0.35], [64, 0.1, 0.8, 0.3], [69, 0.2, 1, 0.25]], star: [[62, 0, 0.9, 0.35], [66, 0.11, 0.9, 0.3], [69, 0.22, 1, 0.28], [74, 0.33, 1.3, 0.2]],
    level: [[57, 0, 0.9, 0.35], [62, 0.13, 0.9, 0.3], [66, 0.26, 1.3, 0.28]], start: [[50, 0, 1.2, 0.5], [57, 0.12, 1.3, 0.3]],
    win: [[62, 0, 1, 0.35], [66, 0.16, 1, 0.3], [69, 0.32, 1.5, 0.28]], lose: [[62, 0, 1, 0.3], [59, 0.2, 1, 0.3], [54, 0.4, 1.5, 0.35]],
    cast: [[57, 0, 0.7, 0.12], [62, 0.05, 0.8, 0.08]],
};
const AIR = { roll: [700, 0.3, 0.3], lift: [500, 0.2, 0.15], hit: [420, 0.16, 0.2], boom: [160, 0.7, 0.5], die: [300, 0.5, 0.25] };       // [pitch, how long, how loud]
const GAP = { hit: 420, cast: 700, boom: 900, die: 600 };             // the shortest time between two of the same, in milliseconds
const VOLUME = 0.05;
let out = null, air = null; const last = {};

function room(audio) {                              // where every sound goes: a filter that keeps it warm, and a little echo
    const n = audio.sampleRate, warm = audio.createBiquadFilter(), echo = audio.createConvolver(), wet = audio.createGain(), tail = audio.createBuffer(2, n, n);
    for (const c of [0, 1]) { const d = tail.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / n * 40) * Math.exp(-i / n * 6); }
    air = audio.createBuffer(1, n, n); const d = air.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    warm.type = 'lowpass'; warm.frequency.value = 1400; warm.Q.value = 0.3; echo.buffer = tail; wet.gain.value = 0.5;
    warm.connect(audio.destination); warm.connect(echo).connect(wet).connect(audio.destination);
    return warm;
}
export function play(audio, name) {
    if (!audio) return;
    const now = performance.now(); if (now - (last[name] ?? -1e9) < (GAP[name] || 90)) return;
    last[name] = now; if (out?.context !== audio) out = room(audio);
    const t = audio.currentTime + 0.01, swell = (from, when, rise, len, loud) => {
        const v = audio.createGain(); v.gain.setValueAtTime(0, t + when); v.gain.linearRampToValueAtTime(loud * VOLUME, t + when + rise); v.gain.setTargetAtTime(0, t + when + rise, len / 4);
        from.connect(v).connect(out); from.start(t + when); from.stop(t + when + rise + len * 1.6);
    };
    for (const [note, when, len, loud] of BELLS[name] || []) { const o = audio.createOscillator(); o.frequency.value = 440 * 2 ** ((note - 69) / 12); swell(o, when, 0.03, len, loud); }
    if (AIR[name]) {
        const [pitch, len, loud] = AIR[name], s = audio.createBufferSource(), f = audio.createBiquadFilter(); s.buffer = air; s.loop = true; f.type = 'lowpass'; f.frequency.value = pitch * (0.85 + Math.random() * 0.3); f.Q.value = 0.2;
        const v = audio.createGain(); v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(loud * VOLUME, t + len * 0.35); v.gain.setTargetAtTime(0, t + len * 0.35, len / 4);
        s.connect(f).connect(v).connect(out); s.start(t, Math.random() * 0.5); s.stop(t + len * 2);
    }
}
