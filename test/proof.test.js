// Run with: node --test
// The proof worker, run as it is: proof-worker.js and color.js are loaded
// into one context that stands in for the worker's global scope, a message
// goes in through self.onmessage and the plates come back through postMessage.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = f => fs.readFileSync(path.join(__dirname, '..', 'public', 'js', f), 'utf8');

function worker() {
    const replies = [];
    const self = { postMessage: r => replies.push(r) };
    const ctx = vm.createContext({ self, console, Math });
    ctx.importScripts = (...files) => files.forEach(f => vm.runInContext(read(f), ctx, { filename: f }));
    vm.runInContext(read('proof-worker.js'), ctx, { filename: 'proof-worker.js' });
    const send = m => { const before = replies.length; self.onmessage({ data: m }); return replies.length > before ? replies[replies.length - 1] : null; };
    return { send, hexToRgb: ctx.hexToRgb };
}

const THEME = { bg: '#1A1A1A', secondary: '#F5F0E8', primary: '#EF4444', accent: '#3B82F6', text: '#E8C547' };

// A working-size source as proof.js sends it: w × h RGBA, 16:9
function source(paint, { w = 480, imgId = 1 } = {}) {
    const h = w / 16 * 9;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const [r, g, b, a = 255] = paint(x / w, y / h);
        const i = (y * w + x) * 4;
        data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
    }
    return { imgId, data, w, h, soft: 1, crop: { x: 0, y: 0, w, h }, object: false, srcW: w, srcH: h };
}

// A small scene with every kind of edge: dark ground, light sky, a red
// sign, a blue disc, a yellow stripe and a lightness ramp for tone
const scene = (u, v) => {
    if ((u - 0.7) ** 2 + (v - 0.4) ** 2 < 0.02) return [59, 130, 246];
    if (u > 0.15 && u < 0.35 && v > 0.2 && v < 0.6) return [239, 68, 68];
    if (v > 0.75 && v < 0.8) return [232, 197, 71];
    if (v < 0.5) { const t = 200 + Math.round(45 * u); return [t, t - 5, t - 15]; }
    return [26, 26, 26];
};

const message = (src, { W = 960, theme = THEME, shown = theme, id = 1 } = {}) =>
    ({ id, W, H: W / 16 * 9, theme, shown, src });

// Per pixel: how many plates print it, and in which colour
function plateStats(reply, W) {
    const n = W * (W / 16 * 9);
    const hits = new Uint8Array(n);
    const colours = reply.plates.map(buf => {
        const px = new Uint8ClampedArray(buf);
        const seen = new Set();
        let count = 0;
        for (let p = 0; p < n; p++) if (px[p * 4 + 3]) {
            hits[p]++; count++;
            seen.add('#' + [0, 1, 2].map(c => px[p * 4 + c].toString(16).padStart(2, '0')).join('').toUpperCase());
        }
        return { seen, count, bytes: px.length };
    });
    return { hits, colours, n };
}

test('one plate per ink plus K, each the size of the frame', () => {
    const r = worker().send(message(source(scene)));
    assert.equal(r.plates.length, Object.keys(THEME).length + 1);
    for (const buf of r.plates) assert.equal(buf.byteLength, 960 * 540 * 4);
    assert.equal(r.id, 1);
});

test('every pixel is printed by exactly one plate', () => {
    const r = worker().send(message(source(scene)));
    const { hits, n } = plateStats(r, 960);
    let none = 0, many = 0;
    for (let p = 0; p < n; p++) { if (hits[p] === 0) none++; else if (hits[p] > 1) many++; }
    assert.equal(none, 0, `${none} pixels on no plate`);
    assert.equal(many, 0, `${many} pixels on more than one plate`);
});

test('plates print only the palette inks, each plate one ink, K in the darkest', () => {
    const r = worker().send(message(source(scene)));
    const { colours } = plateStats(r, 960);
    const inks = new Set(Object.values(THEME));
    for (const { seen } of colours) {
        assert.ok(seen.size <= 1, `a plate holds ${[...seen].join(', ')}`);
        for (const c of seen) assert.ok(inks.has(c), `${c} is not a palette ink`);
    }
    assert.deepEqual([...colours[colours.length - 1].seen], ['#1A1A1A']);
    assert.ok(r.lineShare > 0 && r.lineShare < 0.5, `line share ${r.lineShare}`);
});

test('ink plates are stacked by area, the largest at the bottom', () => {
    const r = worker().send(message(source(scene)));
    const counts = plateStats(r, 960).colours.slice(0, -1).map(c => c.count);
    for (let i = 1; i < counts.length; i++) assert.ok(counts[i] <= counts[i - 1], `plate ${i} (${counts[i]}) above a smaller one (${counts[i - 1]})`);
});

test('the shown theme sets the inks; the analysis is kept for the same image and palette', () => {
    const w = worker();
    w.send(message(source(scene)));
    const shown = { bg: '#F5F0E8', secondary: '#1A1A1A', primary: '#3B82F6', accent: '#EF4444', text: '#333333' };
    const r = w.send(message(null, { shown, id: 2 }));          // no pixels sent: the cached cut is reused
    assert.ok(r, 'a cached cut must still be printed');
    const used = new Set(plateStats(r, 960).colours.flatMap(c => [...c.seen]));
    for (const c of used) assert.ok(Object.values(shown).includes(c), `${c} is not in the shown theme`);
});

test('nothing is printed before any image has been sent', () => {
    assert.equal(worker().send(message(null)), null);
});

test('a cut-out prints nothing where it is transparent', () => {
    const cutout = (u, v) => ((u - 0.5) ** 2 + (v - 0.5) ** 2 < 0.05 ? [239, 68, 68, 255] : [0, 0, 0, 0]);
    const src = source(cutout);
    src.object = true;
    const r = worker().send(message(src));
    const { hits } = plateStats(r, 960);
    // the frame's corners lie outside the disc
    for (const p of [0, 959, 960 * 539, 960 * 540 - 1]) assert.equal(hits[p], 0, `corner pixel ${p} printed`);
    assert.equal(hits[270 * 960 + 480], 1, 'the disc centre is printed once');
});

for (const [name, paint] of [
    ['pure white', () => [255, 255, 255]],
    ['pure black', () => [0, 0, 0]],
    ['two colours', u => (u < 0.5 ? [239, 68, 68] : [59, 130, 246])],
    ['one pixel of colour in grey', (u, v) => (Math.abs(u - 0.5) < 0.002 && Math.abs(v - 0.5) < 0.004 ? [255, 0, 0] : [128, 128, 128])],
    ['noise', () => [Math.random() * 256, Math.random() * 256, Math.random() * 256]]
]) {
    test(`edge case: ${name} still gives a full set of plates`, () => {
        const r = worker().send(message(source(paint)));
        assert.equal(r.plates.length, 6);
        const { hits, n } = plateStats(r, 960);
        let wrong = 0;
        for (let p = 0; p < n; p++) if (hits[p] !== 1) wrong++;
        assert.equal(wrong, 0, `${wrong} pixels not on exactly one plate`);
    });
}

test('a larger frame (1920 wide) keeps the same plate count and coverage per ink', () => {
    const small = plateStats(worker().send(message(source(scene))), 960);
    const big = plateStats(worker().send(message(source(scene, { w: 1024 }), { W: 1920 })), 1920);
    assert.equal(big.colours.length, small.colours.length);
    // each ink covers about the same share of the frame at either size
    const share = s => Object.fromEntries(s.colours.map(c => [[...c.seen][0], c.count / s.n]));
    const a = share(small), b = share(big);
    for (const ink of Object.keys(a)) if (ink !== 'undefined') assert.ok(Math.abs(a[ink] - (b[ink] ?? 0)) < 0.06, `${ink}: ${a[ink].toFixed(3)} vs ${(b[ink] ?? 0).toFixed(3)}`);
});

// ---- Film separation (EJECT): algo 'film' ----
const JELLY = { bg: '#0B2C65', secondary: '#9C451A', primary: '#3875DA', accent: '#ED6304', text: '#F4A30A' };
// a blue sea that darkens in bands (shadows of the blue), an orange body on the right
const sea = (u, v) => {
    if ((u - 0.78) ** 2 + (v - 0.45) ** 2 < 0.02) return [237, 99, 4];
    const t = 0.55 + 0.45 * Math.cos(v * 9);          // 0.1 … 1: lit to shaded water
    return [Math.round(56 * t + 14), Math.round(117 * t + 20), Math.round(218 * t + 30)];
};
const countInk = (r, hex, x0, x1) => {
    let c = 0;
    for (const buf of r.plates) {
        const px = new Uint8ClampedArray(buf);
        for (let y = 0; y < 540; y++) for (let x = x0; x < x1; x++) {
            const i = (y * 960 + x) * 4;
            if (px[i + 3] && '#' + [0, 1, 2].map(k => px[i + k].toString(16).padStart(2, '0')).join('').toUpperCase() === hex) c++;
        }
    }
    return c;
};

test('film: one plate per ink (the line work rides on the darkest), every pixel on exactly one', () => {
    const r = worker().send({ ...message(source(scene)), algo: 'film' });
    assert.equal(r.plates.length, Object.keys(THEME).length);
    assert.equal(r.films.length, r.plates.length);
    for (const buf of r.films) assert.equal(buf.byteLength, 960 * 540 * 4);
    const { hits, colours, n } = plateStats(r, 960);
    let wrong = 0;
    for (let p = 0; p < n; p++) if (hits[p] !== 1) wrong++;
    assert.equal(wrong, 0, `${wrong} pixels not on exactly one plate`);
    const seen = colours.map(c => [...c.seen]);
    seen.forEach((s, i) => { assert.ok(s.length <= 1, `plate ${i} holds ${s.join(', ')}`); if (s.length) assert.equal(s[0], r.inks[i]); });
    assert.equal(new Set(seen.flat()).size, seen.flat().length, 'two plates share an ink');
    assert.equal(r.inks[r.dark], '#1A1A1A');
});

test('film: a blue sea\'s shadows stay blue — no ink from an unrelated hue (the old brown sea)', () => {
    const w = worker();
    const src = source(sea);
    const classic = w.send(message(src, { theme: JELLY }));
    const film = w.send({ ...message(null, { theme: JELLY, id: 2 }), algo: 'film' });
    // left two thirds: water only
    const oldBrown = countInk(classic, '#9C451A', 0, 600), newBrown = countInk(film, '#9C451A', 0, 600);
    assert.ok(oldBrown > 1000, `the classic cut is expected to shade the sea in brown (${oldBrown})`);
    assert.equal(newBrown, 0, `${newBrown} brown pixels in the sea`);
    assert.equal(countInk(film, '#F4A30A', 0, 600) + countInk(film, '#ED6304', 0, 600), 0, 'orange or yellow in the sea');
});

test('film: INVERT re-inks the same plates — every film and solid keeps its shape, order and screen', () => {
    const w = worker();
    const r1 = w.send({ ...message(source(scene)), algo: 'film' });
    // the opposite mode: the neutrals trade lightness, the rest keep theirs
    const shown = { ...THEME, bg: THEME.text, text: THEME.bg };
    const r2 = w.send({ ...message(null, { shown, id: 2 }), algo: 'film' });
    assert.equal(r2.plates.length, r1.plates.length);
    assert.equal(r2.dark, r1.dark, 'the line work moved to another plate');
    const alphaOf = buf => { const a = new Uint8Array(buf); return a.filter((_, i) => i % 4 === 3); };
    for (let i = 0; i < r1.films.length; i++) {
        const f1 = alphaOf(r1.films[i]), f2 = alphaOf(r2.films[i]);
        const s1 = alphaOf(r1.plates[i]), s2 = alphaOf(r2.plates[i]);
        let df = 0, ds = 0;
        for (let p = 0; p < f1.length; p++) { if (f1[p] !== f2[p]) df++; if (s1[p] !== s2[p]) ds++; }
        assert.equal(df, 0, `film ${i}: ${df} pixels differ`);
        assert.equal(ds, 0, `solid ${i}: ${ds} pixels differ`);
    }
    // same plates, the shown inks
    const role = hex => Object.keys(THEME).find(k => THEME[k] === hex);
    r1.inks.forEach((ink, i) => assert.equal(r2.inks[i], shown[role(ink)]));
});

test('film: an ink\'s dots stay on and round its own shapes — none spread over regions printed in another', () => {
    const w = worker();
    for (const [name, src, theme] of [['scene', source(scene), THEME], ['sea', source(sea), JELLY]]) {
        const r = w.send({ ...message(src, { theme }), algo: 'film' });
        const W = 960, H = 540, R = 12;
        r.films.forEach((buf, i) => {
            const f = new Uint8Array(buf), s = new Uint8Array(r.plates[i]);
            // distance-to-own-solid within R: grow the solid by R (square)
            const t = new Uint8Array(W * H), near = new Uint8Array(W * H);
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (s[(y * W + x) * 4 + 3]) for (let dx = -R; dx <= R; dx++) { const xx = x + dx; if (xx >= 0 && xx < W) t[y * W + xx] = 1; }
            for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (t[y * W + x]) for (let dy = -R; dy <= R; dy++) { const yy = y + dy; if (yy >= 0 && yy < H) near[yy * W + x] = 1; }
            let ink = 0, stray = 0;
            for (let p = 0; p < W * H; p++) { const v = f[p * 4 + 3]; if (!v) continue; ink += v; if (!near[p]) stray += v; }
            // (a few contour pixels of its own shapes may sit under line work)
            assert.ok(stray <= Math.max(ink * 0.002, 255 * 60), `${name} film ${i} (${r.inks[i]}): ${(stray / Math.max(1, ink) * 100).toFixed(1)}% of its dots are away from its own shapes`);
        });
    }
});
