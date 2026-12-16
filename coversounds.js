// The sounds of Duck and Cover: real recordings, all from freesound.org and free of copyright (CC0), in one small file that is
// fetched when the game first opens. Each can come from a side and from far away.
const AT = {"pistol":[[0.1,0.835],[1.019,0.332]],"rifle":[[1.434,0.38],[1.897,0.46]],"shotgun":[[2.44,0.834]],"launcher":[[3.358,0.269]],"theirs":[[3.71,0.568],[4.362,0.71]],"boom":[[5.155,2.61]],"whiz":[[7.848,0.175],[8.107,0.087]],"ricochet":[[8.277,0.81],[9.17,0.245]],"hit":[[9.499,0.36]],"head":[[9.942,0.48]],"clank":[[10.506,0.402]],"reload":[[10.992,0.453]],"swap":[[11.528,0.21]],"item":[[11.821,0.43]],"ouch":[[12.334,0.203]],"die":[[12.62,0.421],[13.124,0.508],[13.715,0.207]],"fall":[[14.006,0.61]],"swish":[[14.699,0.51]],"throw":[[15.293,0.49]],"spin":[[15.866,0.607]],"rotor":[[16.556,1.33]]};
const GAP = { theirs: 70, ricochet: 180, hit: 60, whiz: 140, die: 120, clank: 90, boom: 90, fall: 150 };                  // the shortest time between two of the same, in milliseconds
const LOUD = 0.8; const last = {}; let bytes = null, sounds = null, asked = null, out = null, rotor = null;

export const fetchSounds = () => { bytes ||= fetch('assets/cover/sounds.mp3').then(r => r.arrayBuffer()).catch(() => null); };
function ready(audio) {
    if (out?.context !== audio) { out = audio.createGain(); out.gain.value = LOUD; out.connect(audio.destination); sounds = asked = null; }
    if (!asked) { fetchSounds(); asked = bytes.then(b => b && audio.decodeAudioData(b.slice(0))).then(s => { sounds = s; }, () => { /* plays silent */ }); }
    return sounds;
}
// side: -1 left to 1 right; far: metres away
export function play(audio, name, side = 0, far = 0, loud = 1) {
    if (!audio || !ready(audio) || !AT[name]) return; const now = performance.now(); if (now - (last[name] ?? -1e9) < (GAP[name] || 30)) return; last[name] = now;
    const takes = AT[name], [from, length] = takes[Math.random() * takes.length | 0], s = audio.createBufferSource(), v = audio.createGain(), p = audio.createStereoPanner(); s.buffer = sounds;
    s.playbackRate.value = 0.94 + Math.random() * 0.12; v.gain.value = loud / (1 + far / 14); p.pan.value = side * 0.7; let end = v;
    if (far > 8) { const f = audio.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 9000 - Math.min(far, 40) * 140; v.connect(f); end = f; }           // distance dulls
    s.connect(v); end.connect(p).connect(out); s.start(0, from, length + 0.02);
}
// the helicopter, going round and round; nothing to stop it
export function hover(audio, side, far) {
    if (far === undefined || !audio) { if (rotor) { rotor.v.gain.setTargetAtTime(0, rotor.v.context.currentTime, 0.1); rotor.s.stop(rotor.v.context.currentTime + 0.6); rotor = null; } return; }
    if (!ready(audio)) return;
    if (!rotor) { const [from, length] = AT.rotor[0], s = audio.createBufferSource(), v = audio.createGain(), p = audio.createStereoPanner(); s.buffer = sounds; s.loop = true; s.loopStart = from + 0.01; s.loopEnd = from + length - 0.03; v.gain.value = 0; s.connect(v).connect(p).connect(out); s.start(0, from); rotor = { s, v, p }; }
    rotor.v.gain.setTargetAtTime(1 / (1 + far / 16), audio.currentTime, 0.15); rotor.p.pan.setTargetAtTime(side * 0.7, audio.currentTime, 0.1);
}
