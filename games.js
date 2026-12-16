import { colossus } from './colossus.js';
import { hexfront } from './hexfront.js';
import { cover } from './cover.js';
import { ink } from './ink.js';

// Games: the machine that they run on. The ground bends (uBump) and lights are swarms of the page's own
// particles (uObj). theSite.js draws; the games only play.
// Positions are x, z on the ground, measured from the middle of the arena.

export const OBJECTS = 48, BUMPS = 64;

const GAMES = { hexfront, cover, colossus };

export function createArcade({ uniforms, origin, glitch, changed, small, project }) {
    const $ = id => document.getElementById(id);
    const touch = matchMedia('(pointer: coarse)').matches;
    const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
    const best = id => +store.get('best-' + id) || 0;
    const bumps = uniforms.uBump.value, objects = uniforms.uObj.value;
    const held = new Set();
    let id = null, game = null, score = 0, tapped = false, sound = store.get('sound') !== 'off', audio = null, sayTimer = 0, endedAt = 0, popAt = 0, noise = null, fresh = false;

    const g = {
        arena: null, cam: null, small, store, running: false, over: false, keyed: false, time: 0,
        pointer: { x: 0, z: 0, u: 0, v: 0, on: false, touch: false, id: 0 },       // x, z on the ground; u, v on the screen, -1 to 1
        bump(i, x, z, h, w) { bumps[i].set(x, z, h, 1 / (w * w)); },
        hoop(i, x, z, r, h) { bumps[i].set(x, z, h, -Math.max(r, 0.01)); },          // negative width means a ring of that radius
        glow(i, x, z, size) { bumps[i].set(x, z, size * 0.5, 2.2); },                // a light shines on, and lifts, the ground under it
        orb(i, x, y, z, size) { objects[i].set(x, y, z, size); },
        axis() {
            const on = (...k) => k.some(c => held.has(c)) ? 1 : 0;
            return { x: on('ArrowRight', 'KeyD') - on('ArrowLeft', 'KeyA'), z: on('ArrowDown', 'KeyS') - on('ArrowUp', 'KeyW') };
        },
        useKeys() { this.keyed = true; this.pointer.on = false; },
        tap() { const t = tapped; tapped = false; return t; },
        set(n) { score = 0; this.add(n); },
        add(n) { score += n; $('g-score').textContent = score.toLocaleString('en-US'); },
        status(label, value) { if ($('g-label').textContent !== label) $('g-label').textContent = label; if ($('g-value').textContent !== String(value)) $('g-value').textContent = value; },
        say(text, ms = 1300) { $('g-say').textContent = text; $('g-say').classList.remove('pop'); void $('g-say').offsetWidth; $('g-say').classList.add('pop'); clearTimeout(sayTimer); sayTimer = setTimeout(() => { $('g-say').classList.remove('pop'); }, ms); },
        meters(hull, shield, power, foe) {           // 0 to 1; foe below 0 means there is none
            $('m-hull').style.transform = `scaleX(${hull})`; $('m-shield').style.transform = `scaleX(${shield})`; $('m-power').style.transform = `scaleX(${power})`;
            $('g-power').classList.toggle('ready', power >= 1 && this.running);
            $('g-foe').hidden = foe < 0; if (foe >= 0) $('m-foe').style.transform = `scaleX(${foe})`;
        },
        get audio() { return sound ? audio : null; },
        screen(x, y, z) { return project(origin[0] + x, y, origin[1] + z); },
        tags(list) {                                 // labels that follow things in the scene
            [...$('g-tags').children].forEach((el, i) => {
                const t = list[i]; el.hidden = !t;
                if (!t) return;
                const [px, py] = project(origin[0] + t.x, t.y, origin[1] + t.z);
                if (el.firstChild.textContent !== t.title) { el.firstChild.textContent = t.title; el.lastChild.textContent = t.text; }
                el.style.transform = `translate(${px}px, ${py}px) translate(-50%, 0)`;
            });
        },
        pop(size) {                                  // an explosion: filtered noise
            const now = performance.now();
            if (!sound || !audio || now - popAt < 45) return;
            popAt = now;
            if (!noise) { noise = audio.createBuffer(1, audio.sampleRate, audio.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
            const s = audio.createBufferSource(), f = audio.createBiquadFilter(), v = audio.createGain(), t = audio.currentTime, len = 0.18 + size * 0.6;
            s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(1600, t); f.frequency.exponentialRampToValueAtTime(120, t + len);
            v.gain.setValueAtTime(0.05 + size * 0.1, t); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
            s.connect(f).connect(v).connect(audio.destination); s.start(t, Math.random() * 0.2); s.stop(t + len);
        },
        shake(power) { glitch(power); },
        scroll(m, v) { uniforms.uScroll.value = m; uniforms.uFlow.value = v; },
        tone(freq, len, type = 'triangle') {
            if (!sound || !audio) return;
            const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
            o.type = type; o.frequency.setValueAtTime(freq, t);
            if (type === 'sawtooth') o.frequency.exponentialRampToValueAtTime(30, t + len);
            v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.07, t + 0.012); v.gain.exponentialRampToValueAtTime(0.0001, t + len);
            o.connect(v).connect(audio.destination); o.start(t); o.stop(t + len + 0.05);
        },
        pause(title, text, button) { if (this.running) { this.running = false; held.clear(); card(title, text, button); } },
        end(reason, text, button) {
            if (!this.running) return;
            this.running = false; this.over = true; endedAt = performance.now();
            const record = score > best(id), go = button || 'Play again';
            if (record) store.set('best-' + id, score);
            if (text) card(reason, text, go);
            else card(record ? 'New best' : reason, `${record ? reason + '. ' : ''}You scored ${score.toLocaleString('en-US')}.${record ? '' : ` Your best is ${best(id).toLocaleString('en-US')}.`}`, go);
            showBest();
        },
    };

    function card(title, text, button, other) {
        $('g-new').hidden = !other; $('g-new').textContent = other || '';
        $('g-title').textContent = title; $('g-text').textContent = text; $('g-go').textContent = button;
        $('g-card').hidden = false;
    }
    function showBest() {
        for (const b of document.querySelectorAll('[data-game]')) { const n = best(b.dataset.game); b.querySelector('em').textContent = GAMES[b.dataset.game].badge ? GAMES[b.dataset.game].badge(g) : n ? `Best ${n.toLocaleString('en-US')}` : ''; }
        if (id) $('g-best').textContent = best(id).toLocaleString('en-US');
    }
    function clear() { for (const b of bumps) b.set(0, 0, 0, 1); for (const o of objects) o.w = 0; }
    function setup() {
        clear();
        g.arena = game.arena(innerWidth / Math.max(innerHeight - 70, 200));
        uniforms.uArena.value.set(g.arena.hx, g.arena.hz, g.arena.cz);
        g.scroll(0, 0);
        score = 0; g.over = false; g.running = false; g.keyed = false; g.cam = null; g.pointer.on = false; tapped = false;
        g.add(0); $('g-say').textContent = '';
        g.tags([]);
        game.start(g, fresh); fresh = false;
    }
    function open(next) {
        id = next; game = GAMES[id];
        document.body.classList.toggle('deep', !!game.deep);
        document.body.classList.toggle('table', !!game.table);
        document.body.classList.toggle('console', !!game.render);
        document.body.classList.add('playing');
        $('game').hidden = false;
        setup(); showBest();
        const help = touch ? game.help.touch : `${game.help.mouse} ${game.keys}`, saved = game.card?.(g);
        card(game.name, saved ? `${saved.text} ${help}` : help, saved?.go || 'Start', saved?.alt);
        $('game').hidden = false;
        $('g-go').focus({ preventScroll: true });
        changed();
    }
    function begin() {
        if (!game || g.running || performance.now() - endedAt < 450) return;       // a late tap should not skip the result
        if (g.over) setup();
        if (!audio && sound) try { audio = new AudioContext(); } catch { /* no sound */ }
        audio?.resume();
        $('g-card').hidden = true;
        document.activeElement?.blur();
        g.running = true; tapped = false;
        game.begin?.(g);
        if (!game.table && !game.render) g.tone(220, 0.15);
    }
    function close() {
        if (!game) return;
        const was = id;
        game.stop?.();
        game = id = null; g.running = false; g.cam = null; held.clear(); clear(); g.scroll(0, 0); g.tags([]);
        document.body.classList.remove('playing', 'deep', 'table', 'console');
        showBest();
        $('game').hidden = true;
        changed();
        document.querySelector(`[data-game="${was}"]`)?.focus({ preventScroll: true });
    }

    $('g-go').addEventListener('click', begin);
    $('g-new').addEventListener('click', () => { fresh = true; setup(); begin(); });
    $('g-power').addEventListener('pointerdown', e => { e.preventDefault(); if (g.running) tapped = true; });
    $('g-exit').addEventListener('click', close);
    $('g-sound').addEventListener('click', () => { sound = !sound; store.set('sound', sound ? 'on' : 'off'); label(); if (sound && !audio) try { audio = new AudioContext(); } catch { /* no sound */ } });
    const label = () => { $('g-sound').textContent = sound ? 'Sound on' : 'Sound off'; $('g-sound').setAttribute('aria-pressed', String(sound)); };
    label(); showBest();
    for (const b of document.querySelectorAll('[data-game]')) b.addEventListener('click', () => open(b.dataset.game));

    const TURN = ['ArrowRight', 'KeyD', 'ArrowLeft', 'KeyA', 'ArrowDown', 'KeyS', 'ArrowUp', 'KeyW'];
    addEventListener('keydown', e => {
        if (!game || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.code === 'Escape') return close();
        if (TURN.includes(e.code)) { e.preventDefault(); held.add(e.code); }
        if (!e.repeat) game.key?.(g, e.code);
        if ((e.code === 'Space' || e.code === 'Enter') && document.activeElement?.tagName !== 'BUTTON') {
            e.preventDefault();
            if (e.repeat) return;
            if (g.running) tapped = true; else begin();
        }
    });
    addEventListener('keyup', e => { held.delete(e.code); game?.keyup?.(g, e.code); });
    addEventListener('blur', () => held.clear());

    return {
        get playing() { return !!game; },
        close,
        // pointer events from the canvas, with the spot on the ground already worked out
        point(kind, e, x, z) {
            if (game.input) return game.input(g, kind, e);
            if (!e.isPrimary) { if (kind === 'down' && game.deep && g.running) tapped = true; return; }
            Object.assign(g.pointer, { x, z, u: e.clientX / innerWidth * 2 - 1, v: 1 - e.clientY / innerHeight * 2, touch: e.pointerType !== 'mouse' });
            if (kind === 'down') { g.pointer.id++; if (game.deep && g.running && e.pointerType === 'mouse') tapped = true; }
            if (kind === 'leave' || kind === 'up' && e.pointerType !== 'mouse') g.pointer.on = false; else g.pointer.on = true;
            game.point?.(g, kind, e);
            if (kind === 'up' && !g.running) begin();
        },
        get cam() { return g.cam; },
        get deep() { return !!(game?.deep || game?.input); },
        draw(renderer, W, H) { if (!game?.render) return false; game.render(g, renderer, W, H); return true; },      // a game that draws itself
        step(dt) { ink.n = 0; if (game) { g.time += dt; for (const b of bumps) b.z = 0; for (const o of objects) o.w = 0; game.step(g, dt); } },
    };
}
