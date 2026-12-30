// Proof: the deposited photo re-rendered as one cel, using only the palette
// (DESIGN.md §6.2), and pulled apart as colour separations: one plate per
// extracted ink. The line work is printed in the darkest ink, so it rides
// on that ink's plate (no second plate of the same colour).
//
// Seated, the plates are the cel: every pixel on exactly one plate, solid.
// EJECT lifts them into a spaced stack inside the frame; on the way each
// plate turns from its solid cel into its film: a halftone screen whose
// dots grow with how much of that ink the photo really holds, the plate's
// shapes as a faint flat with a crisp contour (proof-worker.js,
// composeFilm). Click a plate to pull it out, face on, to fill the frame.
//
// Material: each plate is a slab of clear film with thickness, a lit top
// edge, two registration punches and a contact shadow on a shared floor.
// Motion: one timeline; the colours leave one by one, top first, each on
// a spring (inertia, then a firm stop); a drag scrubs the timeline. A
// moving plate stamps flat silhouettes of its colour at even steps, which
// fade on their own. Seating closes the inks into register with one hit.
// Pulled out, a plate becomes a poster: ground, ink grain, its hex large.
//
// The previous version stays reachable as ?eject=classic (proof-classic.js).
(() => {
    if (new URLSearchParams(location.search).get('eject') === 'classic') {
        const s = document.createElement('script');
        s.src = 'js/proof-classic.js';
        document.currentScript.after(s);
        return;
    }
    const stage0 = document.getElementById('proof-stage');
    const W = Math.round(Math.min(1920, Math.max(960, stage0.clientWidth * (window.devicePixelRatio || 1))) / 16) * 16;
    const H = W / 16 * 9;
    const S = W / 960;
    const STEPS = 6;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const $ = id => document.getElementById(id);
    const stage = $('proof-stage'), rig = $('proof-rig');
    stage.classList.add('film');

    // One slab per plate: a face (the solid cel, its film, its poster), four
    // thin sides that give it thickness, a contact shadow on the shared floor,
    // and a pool of afterimages that are stamped as it moves.
    const GW = 480, GH = 270, STAMPS = 4;
    const plates = [];
    function setPlateCount(n) {
        while (plates.length < n) {
            const wrap = document.createElement('div');
            wrap.className = 'proof-layer';
            const face = document.createElement('div');
            face.className = 'proof-face';
            const mk = cls => { const c = document.createElement('canvas'); c.width = W; c.height = H; c.className = cls; return c; };
            const solid = mk('proof-solid'), film = mk('proof-film'), poster = mk('proof-poster');
            const tag = document.createElement('span');
            tag.className = 'proof-tag';
            tag.setAttribute('aria-hidden', 'true');
            const ground = document.createElement('div');
            ground.className = 'proof-ground';
            face.append(ground, solid, film, poster, tag);
            const sides = ['top', 'bottom', 'left', 'right'].map(s => {
                const d = document.createElement('i');
                d.className = 'proof-side proof-side-' + s;
                return d;
            });
            wrap.append(...sides, face);
            const shadow = document.createElement('div');
            shadow.className = 'proof-shadow';
            shadow.setAttribute('aria-hidden', 'true');
            const stamps = [];
            for (let g = 0; g < STAMPS; g++) {
                const el = document.createElement('div');
                el.className = 'proof-ghost';
                el.setAttribute('aria-hidden', 'true');
                stamps.push(el);
            }
            plates.push({ wrap, face, shadow, stamps, live: [], last: null, kick: 0, kx: 0, shown: -1,
                ctx: solid.getContext('2d'), fctx: film.getContext('2d'), pctx: poster.getContext('2d'), posterFor: -1,
                tag, text: '', e: 0, v: 0, f: 0, fv: 0, h: 0, hv: 0, goal: 0, fgoal: 0, hgoal: 0,
                jx: 0, jy: 0, ink: null, share: 0, paper: false, ghostURL: null });
        }
        while (plates.length > n) {
            const P = plates.pop();
            if (P.ghostURL) URL.revokeObjectURL(P.ghostURL);
        }
        // paint order: every floor shadow, then each plate's afterimages and the plate, back to front
        rig.replaceChildren(...plates.map(P => P.shadow), ...plates.flatMap(P => [...P.stamps, P.wrap]));
        // the pulled-out plate is gone: leave the poster properly (caption,
        // PHOTO, chips, aria), not just forget the index
        if (focus >= n) unfocus(true);
        fitted.key = '';
        wake();
    }

    // Framing (here: only the page can read the image): slide a 16:9 window over the photo to hold the most saliency,
    // so the shot is composed around its subject instead of cut from the middle
    function frameCut(img) {
        const sw = img.naturalWidth, sh = img.naturalHeight;
        const g = 96 / Math.max(sw, sh);                 // small working copy
        const gw = Math.max(16, Math.round(sw * g)), gh = Math.max(16, Math.round(sh * g));
        const c = document.createElement('canvas');
        c.width = gw; c.height = gh;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0, gw, gh);
        const sal = saliencyMap(x.getImageData(0, 0, gw, gh).data, gw, gh);
        const I = new Float64Array((gw + 1) * (gh + 1));   // integral image
        for (let y = 0; y < gh; y++) for (let xx = 0; xx < gw; xx++) {
            I[(y + 1) * (gw + 1) + xx + 1] = sal[y * gw + xx] + I[y * (gw + 1) + xx + 1] + I[(y + 1) * (gw + 1) + xx] - I[y * (gw + 1) + xx];
        }
        const sum = (x0, y0, w, h) => I[(y0 + h) * (gw + 1) + x0 + w] - I[y0 * (gw + 1) + x0 + w] - I[(y0 + h) * (gw + 1) + x0] + I[y0 * (gw + 1) + x0];
        const best = () => {
            const s = Math.max(W / sw, H / sh);   // cover the 16:9 frame
            const w = Math.min(gw, Math.round(W / s * g)), h = Math.min(gh, Math.round(H / s * g));
            let top = { v: -1, x: 0, y: 0 };
            for (let y0 = 0; y0 + h <= gh; y0++) for (let x0 = 0; x0 + w <= gw; x0++) {
                const v = sum(x0, y0, w, h);
                if (v > top.v) top = { v, x: x0, y: y0 };
            }
            return { v: top.v, x: top.x / g, y: top.y / g, w: W / s, h: H / s };
        };
        // Slide only (no zoom: a tighter cut lost the crowd around a stage),
        // and only halfway from the centre: the subject leads, the scene stays
        const cut = best();
        cut.x = (cut.x + (sw - cut.w) / 2) / 2;
        cut.y = (cut.y + (sh - cut.h) / 2) / 2;
        return cut;
    }

    // Small sources (icons, logos) are objects, not scenes: shown whole
    const OBJECT_MAX = 480;    // longest side below this, in source pixels
    const OBJECT_FILL = 0.8;   // share of the frame's height (or width) it takes
    const ANALYSE_MAX = 1024;  // widest working size, whatever the frame

    // The ground an object stands on: the mean of its opaque border pixels,
    // or none where the border is mostly transparent
    function groundOf(img) {
        const sw = img.naturalWidth, sh = img.naturalHeight;
        const c = document.createElement('canvas');
        c.width = sw; c.height = sh;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, sw, sh).data;
        let r = 0, g = 0, b = 0, n = 0;
        const take = (px, py) => {
            const i = (py * sw + px) * 4;
            if (d[i + 3] < 128) return;
            r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
        };
        for (let px = 0; px < sw; px++) { take(px, 0); take(px, sh - 1); }
        for (let py = 1; py < sh - 1; py++) { take(0, py); take(sw - 1, py); }
        if (n < (sw + sh)) return null;          // mostly transparent: a cut-out
        return `rgb(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(b / n)})`;
    }

    // The worker develops the cut; the page only reads the photo and lays
    // the plates it returns. While a cut develops the last one stays up.
    const worker = new Worker('js/proof-worker.js');
    let job = 0, sent = { img: null, key: '' }, imgIds = new WeakMap(), nextImg = 0;
    function render(theme) {
        const img = currentImgEl || keptThumb();
        portal.hidden = true;
        if (!img) {
            stage.classList.add('empty');
            job++;                                    // a cut still developing is dropped
            setPlateCount(Object.keys(palette.theme).length + 1);
            plates.forEach(P => { P.ctx.clearRect(0, 0, W, H); P.fctx.clearRect(0, 0, W, H); });
            if (target > 0) runTo(0, 0);
            ejectBtn.disabled = true;
            stage.setAttribute('aria-disabled', 'true');
            stage.setAttribute('aria-label', 'Proof: no image yet');
            renderEmpty(theme);
            return;
        }
        // the card stays up, and nothing can be taken apart, until the cut arrives
        if (stage.classList.contains('empty')) {
            const why = stage.querySelector('.proof-why');
            if (why) why.textContent = 'DEVELOPING';
        }
        const key = Object.values(palette.theme).join('');
        const msg = { id: ++job, W, H, theme: palette.theme, shown: theme, algo: 'film' }, move = [];
        if (sent.img !== img || sent.key !== key) {
            // Working size: the source's own detail, 480 wide at least, the frame at most
            if (!imgIds.has(img)) imgIds.set(img, ++nextImg);
            const sw = img.naturalWidth, sh = img.naturalHeight;
            const object = Math.max(sw, sh) < OBJECT_MAX;
            const crop = object ? { x: 0, y: 0, w: sw, h: sh } : frameCut(img);
            // (capped at ANALYSE_MAX: the cels are enlarged as shapes, so a finer
            // reading only costs time — a worker may run on a slow core)
            const w = object ? 480 : Math.round(Math.min(W, ANALYSE_MAX, Math.max(480, crop.w)) / 16) * 16, h = w / 16 * 9;
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            const x = c.getContext('2d', { willReadFrequently: true });
            x.imageSmoothingQuality = 'high';   // a large photo shrinks without aliasing
            let soft = w / crop.w;
            if (object) {
                // An icon or logo is shown whole, centred on its own ground,
                // like an object on a plinth: never cropped to fill the frame.
                // A cut-out (transparent ground) stays cut out: the worker
                // prints nothing where it is transparent
                const k = Math.min(w * OBJECT_FILL / sw, h * OBJECT_FILL / sh);
                const ground = groundOf(img);
                if (ground) { x.fillStyle = ground; x.fillRect(0, 0, w, h); }
                x.drawImage(img, (w - sw * k) / 2, (h - sh * k) / 2, sw * k, sh * k);
                soft = k;
            } else {
                x.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, w, h);
            }
            const data = x.getImageData(0, 0, w, h).data;
            msg.src = { imgId: imgIds.get(img), data, w, h, soft, crop, object, srcW: sw, srcH: sh };
            move.push(data.buffer);
            sent = { img, key, reference: c, cropTop: crop.y * 1280 / sw };
        }
        worker.postMessage(msg, move);
    }
    worker.onmessage = e => {
        const r = e.data;
        if (r.id !== job) return;                     // a newer cut is on its way
        reference = sent.reference;
        stage.classList.remove('empty');
        ejectBtn.disabled = false;
        stage.removeAttribute('aria-disabled');
        stage.setAttribute('aria-label', `Proof: the photo redrawn in the ${Object.keys(palette.theme).length} extracted inks`);
        setPlateCount(r.plates.length);
        r.plates.forEach((buf, i) => {
            const P = plates[i];
            P.ctx.putImageData(new ImageData(new Uint8ClampedArray(buf), W, H), 0, 0);
            P.fctx.putImageData(new ImageData(new Uint8ClampedArray(r.films[i]), W, H), 0, 0);
            P.ink = r.inks[i].toUpperCase();
            P.share = r.shares[i];
            P.text = `P${i + 1}`;
            // an ink too dark to read on the sheet is proofed on paper
            P.paper = contrastRatio(hexToRgb(P.ink), hexToRgb('#111927')) < 1.9;
            P.wrap.classList.toggle('paper', P.paper);
            P.wrap.style.setProperty('--ink', P.ink);
            P.tag.style.setProperty('--ink', P.ink);
        });
        plates.forEach(makeGhost);
        buildChips();
        clean = plates.map(P => copyOf(P.ctx.canvas));
        readyJob = job;
        // measure the stack's fit now, not on the first frame of EJECT
        // (only while seated: the measuring moves the plates)
        if (p === 0 && !play) { fit(); plates.forEach(P => { P.wrap.style.transform = pose(plates.indexOf(P), 0, 0, 0); }); }
        if (focus >= 0) { drawPoster(plates[focus]); showCaption(); }
        syncPortal();
        $('proof-line').textContent = `${(Math.round(r.lineShare * 1000) / 10).toFixed(1)}%`;
        writeFilmMeta(r.dark);
        wake();
    };

    // Under the frame, in plain words: how many films, which colour covers
    // most and least of the photo, which one carries the outlines. (The
    // classic line, REV · SEED · COVER · LINE, stays for ?eject=classic.)
    // a share of the proof (after cropping, dots and lines), not of the source
    // photo: 0 is 0, a trace under the display step is <0.1%
    const fmtShare = s => s <= 0 ? '0%' : s < 0.0005 ? '<0.1%' : `${(Math.round(s * 1000) / 10).toFixed(1)}%`;
    const used = P => P.share > 0;
    const oldMeta = stage.closest('.proof-screen').querySelector('.proof-meta');
    const filmMeta = document.createElement('div');
    filmMeta.className = 'proof-meta proof-film-meta mono-text';
    if (oldMeta) { oldMeta.hidden = true; oldMeta.after(filmMeta); }
    function writeFilmMeta(dark) {
        const ink = P => `<i class="proof-meta-ink" style="--ink:${P.ink}"></i>${P.ink}`;
        const by = plates.filter(used).sort((a, b) => b.share - a.share);
        const unused = plates.length - by.length;
        const part = (label, value) => `<span class="proof-label">${label}</span> <span class="proof-value">${value}</span>`;
        const parts = [part(`${plates.length} FILMS`, 'ONE PER COLOUR')];
        if (by.length) {
            parts.push(part('MOST OF THE PROOF', `${ink(by[0])} ${fmtShare(by[0].share)}`));
            if (by.length > 1) parts.push(part('LEAST', `${ink(by[by.length - 1])} ${fmtShare(by[by.length - 1].share)}`));
        }
        if (unused) parts.push(part('UNUSED', String(unused)));
        const lines = plates[dark];
        if (lines && used(lines)) parts.push(part('OUTLINES', ink(lines)));
        filmMeta.innerHTML = parts.join(' <span class="proof-sep">·</span> ');
    }

    // An afterimage is the plate's colour as a flat silhouette with a crisp
    // outline, in its own ink: a clean shape that can pile up without mud.
    // Drawn once per cut at low resolution; every stamp shares the bitmap.
    const gcan = document.createElement('canvas');
    gcan.width = GW; gcan.height = GH;
    const gctx = gcan.getContext('2d', { willReadFrequently: true });
    function makeGhost(P) {
        gctx.clearRect(0, 0, GW, GH);
        gctx.drawImage(P.ctx.canvas, 0, 0, GW, GH);
        const img = gctx.getImageData(0, 0, GW, GH), d = img.data;
        const m = new Uint8Array(GW * GH);
        for (let p = 0; p < m.length; p++) m[p] = d[p * 4 + 3] > 90 ? 1 : 0;
        const { r, g, b } = hexToRgb(P.ink || '#F5F0E8');
        for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
            const p = y * GW + x, o = p * 4;
            let a = 0;
            if (m[p]) {
                const edge = x === 0 || y === 0 || x === GW - 1 || y === GH - 1 ||
                    !m[p - 1] || !m[p + 1] || !m[p - GW] || !m[p + GW];
                a = 255;
            }
            d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a;
        }
        gctx.putImageData(img, 0, 0);
        const mine = P;
        gcan.toBlob(blob => {
            if (!blob || !plates.includes(mine)) return;
            if (mine.ghostURL) URL.revokeObjectURL(mine.ghostURL);
            mine.ghostURL = URL.createObjectURL(blob);
            mine.stamps.forEach(el => { el.style.backgroundImage = `url("${mine.ghostURL}")`; });
        });
    }

    // A pulled-out plate is shown as a poster: the film on its own ground
    // (paper for a dark ink, the desk for a light one), with ink texture —
    // a fine grain of voids, as a screen print drops ink where the mesh
    // skips — over dots, flats and contour. Drawn when first pulled out.
    let grain = null;
    function grainOf() {
        if (grain) return grain;
        const w = W >> 1, h = H >> 1;
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        const x = c.getContext('2d'), img = x.createImageData(w, h), d = img.data;
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let p = 0; p < w * h; p++) {
            const v = rnd();
            d[p * 4 + 3] = v < 0.09 ? 255 : v < 0.16 ? 110 : 0;
        }
        x.putImageData(img, 0, 0);
        grain = c;
        return c;
    }
    function drawPoster(P) {
        if (P.posterFor === readyJob) return;
        P.posterFor = readyJob;
        const c = P.pctx;
        c.globalCompositeOperation = 'source-over';
        c.clearRect(0, 0, W, H);
        c.drawImage(P.fctx.canvas, 0, 0);
        c.globalCompositeOperation = 'destination-out';
        c.globalAlpha = 0.35;
        c.imageSmoothingEnabled = false;
        c.drawImage(grainOf(), 0, 0, W, H);
        c.imageSmoothingEnabled = true;
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
        // its ground is a layer of its own (.proof-ground), so PHOTO can thin it
    }

    // No image (default palette, or retrieved without a thumbnail): a test
    // card, like a set with no signal — SMPTE colour bars laid out in the
    // palette's own inks. As in SMPTE, the bars fall in lightness left to
    // right; each carries its hex. Nothing to take apart until a cut exists.
    function renderEmpty(theme) {
        const f = plates[0].ctx;
        const hex = Object.values(theme).slice()
            .sort((a, b) => toLch(hexToRgb(b)).L - toLch(hexToRgb(a)).L);
        const k = hex.length, bw = W / k;
        const darkest = hex[k - 1], lightest = hex[0];
        const byC = hex.slice().sort((a, b) => toLch(hexToRgb(b)).C - toLch(hexToRgb(a)).C);
        const H1 = Math.round(H * 0.67), H2 = Math.round(H * 0.075);
        const bar = (c, x, y, w, h) => { f.fillStyle = c; f.fillRect(Math.round(x), y, Math.ceil(w), h); };
        // top: the bars; middle: the reverse castellations, every other one dark
        hex.forEach((c, i) => {
            bar(c, i * bw, 0, bw, H1);
            const mirror = k - 1 - i === i ? (i + 1) % k : k - 1 - i;   // never the bar above
            bar(i % 2 ? darkest : hex[mirror], i * bw, H1, bw, H2);
        });
        // bottom, in SMPTE's proportions of the frame: the most vivid, the
        // lightest, the next vivid, dark ground, and a three-strip PLUGE
        // (dark, the next ink up, dark) where black level is checked
        const B = H1 + H2, q = W * 5 / 28, p = W / 21;
        bar(darkest, 0, B, W, H - B);
        bar(byC[0], 0, B, q, H - B);
        bar(lightest, q, B, q, H - B);
        bar(byC[1] || byC[0], 2 * q, B, q, H - B);
        bar(hex[k - 2], W * 5 / 7 + p, B, p, H - B);
        // each bar's hex, at its foot, in the ink that reads on it
        f.font = `600 ${10 * S}px "IBM Plex Mono", monospace`;
        f.textBaseline = 'bottom';
        hex.forEach((c, i) => {
            f.fillStyle = inkOn(c);
            f.fillText(c.toUpperCase(), i * bw + 8 * S, H1 - 8 * S);
        });
        const big = document.createElement('span'), why = document.createElement('span');
        big.className = 'proof-nosignal'; big.textContent = 'NO SIGNAL DETECTED';
        why.className = 'proof-why'; why.textContent = palette.isDefault ? 'AWAITING DEPOSIT' : 'SOURCE NOT KEPT';
        $('proof-empty-tag').replaceChildren(big, why);
        clean = [copyOf(f.canvas)];
        $('proof-line').textContent = '—';
        plates.forEach((P, i) => { P.text = i === plates.length - 1 ? 'K' : `P${i + 1}`; });
    }

    let reference = null;

    // A directional registration sweep accompanies the short tear.
    const sweep = document.createElement('div');
    sweep.className = 'proof-sweep';
    stage.appendChild(sweep);
    function scan(opening) {
        if (still) return;
        sweep.getAnimations().forEach(a => a.cancel());
        sweep.animate([
            { transform: 'translateX(0)', opacity: 0 },
            { opacity: 1, offset: 0.12 },
            { opacity: 0.9, offset: 0.82 },
            { transform: 'translateX(900%)', opacity: 0 }
        ], { duration: 510, direction: opening ? 'normal' : 'reverse', easing: 'steps(24)' });
    }

    // A few horizontal bands of the seated cel shift together for three frames.
    let clean = [], tearing = false, glitchTimer = 0, onScreen = false;
    function copyOf(canvas) {
        const c = document.createElement('canvas');
        c.width = W; c.height = H;
        c.getContext('2d').drawImage(canvas, 0, 0);
        return c;
    }
    function tear() {
        if (still || tearing || !clean.length) return;
        tearing = true;
        FX.split(stage, 220);
        let frame = 0;
        const step = () => {
            const bands = [];
            if (frame < 3) {
                for (let b = 0; b < 2 + (Math.random() * 3 | 0); b++) {
                    bands.push({
                        y: Math.random() * H | 0, h: (6 + Math.random() * 40) * S | 0,
                        dx: ((Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 70) * S) | 0
                    });
                }
            }
            clean.forEach((c, i) => {
                if (!c || !plates[i]) return;
                const f = plates[i].ctx;
                f.clearRect(0, 0, W, H);
                f.drawImage(c, 0, 0);
                for (const { y, h, dx } of bands) {
                    f.clearRect(0, y, W, h);
                    f.drawImage(c, 0, y, W, h, dx, y, W, h);
                    f.drawImage(c, 0, y, W, h, dx - Math.sign(dx) * W, y, W, h);   // wraps round
                }
            });
            if (frame++ < 3) setTimeout(step, 70); else tearing = false;
        };
        step();
    }
    function scheduleTear() {
        clearTimeout(glitchTimer);
        if (still || !onScreen) return;
        glitchTimer = setTimeout(() => {
            if (stage.classList.contains('empty') && target === 0) tear();
            scheduleTear();
        }, 2200 + Math.random() * 3800);
    }
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; scheduleTear(); }).observe(stage);

    // Seated again: the set reports it, an OSD plate for half a second
    const lock = document.createElement('span');
    lock.className = 'proof-lock';
    lock.textContent = 'SIGNAL LOCKED';
    stage.appendChild(lock);

    // The frame sits in a mount, so the plate readout can live outside the slider
    const portal = { hidden: true };
    const mount = document.createElement('div');
    mount.className = 'proof-mount';
    stage.before(mount);
    mount.append(stage);
    let readyJob = -1;
    function syncPortal() {}
    on('deposit', () => { unfocus(true); });

    function keptThumb() {
        if (typeof thumbs !== 'object' || !palette) return null;
        const t = thumbs[Object.values(palette.theme).join('')];
        if (!t) return null;
        if (!t.img) { t.img = new Image(); t.img.onload = () => applyMockupTheme(); t.img.src = t.src; }
        return t.img.complete && t.img.naturalWidth ? t.img : null;
    }

    // The proof follows the theme main.js shows in it (extracted, or its derived opposite)
    on('proof-theme', () => {
        if (!palette) return;
        $('mockup-badge').textContent = palette.coverage == null ? '—' : `${palette.coverage}%`;
        // main.js labels the button with the mode shown (◐ DARK / LIGHT), which
        // reads like a page theme switch; here it names its action, like EJECT ⇄ REASSEMBLE
        const inv = $('btn-invert');
        if (inv) {
            inv.textContent = proofInverted ? '◐ REVERT PROOF' : '◐ INVERT PROOF';
            inv.setAttribute('aria-pressed', proofInverted);
        }
        render(proofInverted ? invertTheme(palette.theme) : palette.theme);
    });


    // ---- Motion ----
    // Hard, like the rest of the sheet: the stack moves in 40 ms frames, as
    // the COLOUR BAR's Sandevistan does. One timeline p (0 seated … 1 apart)
    // places every plate: the colours leave one at a time, top first, fast
    // out and a hard stop with a two-frame kick; going back they speed up
    // into the seat, so the inks slam into register. Each frame a plate
    // moves, it leaves a solid silhouette of its colour where it was (four
    // at most); when it stops they drop out, farthest first, one per frame.
    // Cuts, never fades: solid → film, stack → poster, poster → poster.
    const POSE = { rx: -7, ry: 38, rz: 0, depth: 1.25, zoom: 0.5, persp: 7 };
    const PLAY_MS = 1150, STAGGER = 0.14, TICK = 40, KICK = 6, TURN_P = 0.24;
    let p = 0, play = null, target = 0, explode = 0, focus = -1, hovered = -1, raf = 0, tick = -1, dim = 0;
    // (window.__proofTime = 8 slows every move eightfold, for frame checks)
    const now = () => performance.now() / (window.__proofTime || 1);
    function wake() { if (!raf) raf = requestAnimationFrame(frame); }
    const clamp01 = x => Math.max(0, Math.min(1, x));
    const outQuart = t => 1 - Math.pow(1 - t, 4);
    // a step of the way per frame: fast, then a firm landing
    const approach = (x, g) => Math.abs(g - x) < 0.03 ? g : x + (g - x) * 0.45;

    // Two beats on one timeline. TURN (p 0 … TURN_P): the proof turns as
    // one block and steps back to the last plate's place. DEAL (TURN_P … 1):
    // the colours come off its top one at a time and move forward. Back again it runs in reverse:
    // the colours restack, the block turns face on, the inks seat.
    let turn = 0;
    const turnOf = () => outQuart(clamp01(p / TURN_P));
    function placeOf(i) {
        const n = plates.length, span = Math.min(STAGGER, 0.6 / Math.max(1, n - 1));
        const order = n - 1 - i;                                  // top plate first
        const d = clamp01((p - TURN_P) / (1 - TURN_P));
        return outQuart(clamp01((d - order * span) / (1 - (n - 1) * span)));
    }

    // The stack is fitted to the frame once per size and plate count:
    // measured at full separation, then shifted and scaled to sit centred
    let fitted = { key: '', dx: 0, dy: 0, k: 1 };
    function fit() {
        const key = stage.clientWidth + 'x' + stage.clientHeight + ':' + plates.length;
        if (fitted.key === key || !plates.length) return;
        fitted = { key, dx: 0, dy: 0, k: 1 };
        const box = stage.getBoundingClientRect();
        const keepTurn = turn; turn = 1;
        // perspective makes scale and shift interact: damped steps converge
        for (let pass = 0; pass < 10; pass++) {
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            plates.forEach((P, i) => {
                P.wrap.style.transform = pose(i, 1, 0, 0);
                const r = P.face.getBoundingClientRect();
                x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
            });
            const r = Math.min(box.width * 0.86 / (x1 - x0), box.height * 0.74 / (y1 - y0));
            const ex = box.left + box.width / 2 - (x0 + x1) / 2;
            // a little above centre: the floor shadows take the space below
            const ey = box.top + box.height * 0.5 - (y0 + y1) / 2;
            if (Math.abs(r - 1) < 0.004 && Math.abs(ex) < 1 && Math.abs(ey) < 1) break;
            fitted.k *= Math.pow(r, 0.55);
            fitted.dx += ex * 0.7;
            fitted.dy += ey * 0.7;
        }
        turn = keepTurn;
    }

    function pose(i, e, f, h, jx = 0, jy = 0) {
        const w = stage.clientWidth, n = plates.length, t = i - (n - 1) / 2;
        const F = fitted, u = turn * (1 - f), ef = e * (1 - f);
        jx += F.dx * u; jy += F.dy * u;
        const dz = w * POSE.depth / Math.max(1, n - 1);
        const arc = Math.sin(Math.PI * clamp01(f));
        const rx = POSE.rx * u, ry = POSE.ry * u - arc * 9, rz = POSE.rz * u - arc * 1.5;
        // Turned but not dealt, the films are a block standing at the last
        // plate's place, 6% of a gap apart; each leaves its top and travels
        // forward to its own slot (the last plate never moves)
        const zBlock = (-(n - 1) / 2 + i * 0.06) * dz, zSlot = t * dz;
        let z = u * (zBlock + (zSlot - zBlock) * e) + arc * w * 0.16 + h * w * 0.03;
        const zoom = (1 - (1 - POSE.zoom * F.k) * turn) * (1 - f) + f;
        if (i !== focus && !(plates[i].keep > performance.now())) z -= dim * w * 0.4;   // one being covered stays put
        const y = -h * w * 0.014;
        return `translate3d(${jx.toFixed(1)}px,${(jy + y).toFixed(1)}px,0) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale3d(${zoom.toFixed(4)},${zoom.toFixed(4)},${zoom.toFixed(4)}) translateZ(${z.toFixed(1)}px)`;
    }

    // Each plate holds three full-size canvases (solid, film, poster) and a
    // ground; drawn at once they overrun the GPU's tile budget and Chrome
    // drops tiles (a flash, a plate shown in part). Only what can be seen
    // stays in the layer tree; a fading one is kept until its fade is done.
    const FADE_MS = 360;
    function showOnly(P, film, poster, visible) {
        const t = performance.now();
        if (poster !== P.wasPoster) { P.wasPoster = poster; P.pfAt = t; setTimeout(wake, FADE_MS + 20); }
        const fading = t - (P.pfAt || 0) < FADE_MS;
        const want = {
            solid: visible && !film,
            film: visible && film && (!poster || fading),
            poster: visible && (poster || fading),
        };
        for (const k in want) if (P.shows?.[k] !== want[k]) P.face.classList.toggle('no-' + k, !want[k]);
        P.shows = want;
        P.wrap.style.visibility = visible ? '' : 'hidden';
    }

    // afterimages: a solid silhouette left at the plate's last place
    function pushStamp(P, i) {
        if (still || !P.ghostURL || !P.last) return;
        const el = P.stamps.find(g => !P.live.includes(g)) || P.live.shift();
        el.style.transform = P.last;
        el.style.zIndex = i === focus ? 49 : '';
        el.style.display = 'block';
        el.style.opacity = 1;
        P.live.push(el);
        if (P.live.length > STAMPS) hideStamp(P.live.shift());
    }
    function dropStamp(P) { const el = P.live.shift(); if (el) hideStamp(el); }
    // a hidden stamp leaves the layer tree, so it costs no GPU memory
    function hideStamp(el) { el.style.opacity = 0; el.style.display = 'none'; }

    // Poster → poster. The head is a 2 px line of the new ink with a slit
    // of its silhouette riding beside it, jittering in 40 ms steps; behind
    // it the new poster, ahead of it the old. One sweep, eased: seamless,
    // not a cut. (FIG. 1 develops its scan the same way.)
    const SWAP_MS = 520;
    const head = document.createElement('div');
    head.className = 'proof-head';
    head.setAttribute('aria-hidden', 'true');
    head.innerHTML = '<i class="proof-head-slit"></i><i class="proof-head-line"></i><b class="proof-head-tag mono-text"></b>';
    stage.append(head);
    const slit = head.firstChild, headTag = head.lastChild;
    function swap(N, dir) {
        if (still) return;
        const ease = 'cubic-bezier(.7,0,.25,1)';
        const from = dir > 0 ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)';
        N.face.getAnimations().forEach(a => a.cancel());
        // behind the head the new poster is whole at once: no fades
        N.wrap.classList.add('swapping');
        setTimeout(() => N.wrap.classList.remove('swapping'), SWAP_MS + 80);
        N.face.animate([{ clipPath: from }, { clipPath: 'inset(0)' }], { duration: SWAP_MS, easing: ease });
        head.style.setProperty('--ink', N.ink);
        head.classList.toggle('back', dir < 0);
        headTag.textContent = N.ink;
        FX.decode(headTag, N.ink, SWAP_MS * 0.6);
        slit.style.backgroundImage = N.ghostURL ? `url(${N.ghostURL})` : 'none';
        head.getAnimations().forEach(a => a.cancel());
        head.animate([
            { left: dir > 0 ? '0%' : '100%', opacity: 1 },
            { opacity: 1, offset: 0.9 },
            { left: dir > 0 ? '100%' : '0%', opacity: 0 }
        ], { duration: SWAP_MS, easing: ease });
        // the slit shows the part of the silhouette that is under it
        const w = stage.clientWidth;
        slit.style.width = Math.max(28, Math.round(w * 0.07)) + 'px';
        slit.style.backgroundSize = `${w}px 100%`;
        const sw = slit.offsetWidth;
        const bx = x => dir > 0 ? `${-x - 1}px 0` : `${-x + sw + 1}px 0`;
        slit.animate([{ backgroundPosition: bx(0) }, { backgroundPosition: bx(w) }].map((k, j) => dir > 0 ? k : [{ backgroundPosition: bx(w) }, { backgroundPosition: bx(0) }][j]),
            { duration: SWAP_MS, easing: ease });
        slit.animate([
            { translate: '0 0' }, { translate: '0 -3%' }, { translate: '0 2%' }, { translate: '0 -1%' },
            { translate: '0 4%' }, { translate: '0 -2%' }, { translate: '0 1%' }, { translate: '0 0' }
        ], { duration: SWAP_MS, easing: 'steps(1, end)' });
    }

    // The poster develops: the plate's flight is hard, its image settles soft
    function cutIn(P, from = 0) {
        if (still) return;
        P.face.animate([
            { opacity: from, transform: `translateX(${from ? 1.6 : 0}%) scale(${from ? 1.012 : 1})` },
            { opacity: 1, transform: 'none' }
        ], { duration: from ? 340 : 260, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }

    function frame() {
        raf = 0;
        const t = now(), k = Math.floor(t / TICK);
        if (k === tick && !still) { raf = requestAnimationFrame(frame); return; }
        tick = k;
        fit();
        let busy = false;
        if (play) {
            const q = play.ms ? clamp01((t - play.t0) / play.ms) : 1;
            p = play.from + (play.to - play.from) * q;
            if (q >= 1) play = null; else busy = true;
        }
        turn = turnOf();
        plates.forEach((P, i) => {
            const e0 = P.e, f0 = P.f;
            P.e = placeOf(i);
            P.f = still ? P.fgoal : approach(P.f, P.fgoal);
            P.h = still ? P.hgoal : approach(P.h, P.hgoal);
            const moved = Math.abs(P.e - e0) > 0.003 || Math.abs(P.f - f0) > 0.003;
            if (moved) { pushStamp(P, i); busy = true; }
            else if (P.live.length) { dropStamp(P); busy = true; }
            // landing in the stack: kick out, then sit
            if (e0 < 0.999 && P.e >= 0.999 && target === 1) P.kick = 2;
            // back on the block: a short knock the other way
            if (e0 > 0.001 && P.e <= 0.001 && target === 0) P.kick = -2;
            if (P.kick > 0) { P.kx = P.kick === 2 ? KICK : KICK / 2; P.kick--; busy = true; }
            else if (P.kick < 0) { P.kx = P.kick === -2 ? -KICK / 2 : -KICK / 4; P.kick++; busy = true; }
            else P.kx = 0;
            if (P.f !== P.fgoal || P.h !== P.hgoal) busy = true;
        });
        // a plate pulled out: the rest are cut away, not faded
        const F = focus >= 0 && plates[focus] ? plates[focus].f : 0;
        dim = F > 0.12 ? 1 : 0;
        stage.style.setProperty('--dim', dim);
        plates.forEach((P, i) => {
            const e = P.e;
            const tf = pose(i, e, P.f, P.h, P.jx + P.kx, P.jy);
            P.wrap.style.transform = tf;
            P.last = tf;
            P.wrap.style.setProperty('--e', e.toFixed(3));
            P.wrap.style.setProperty('--film', e > 0.1 ? 1 : 0);
            const poster = i === focus && P.f > 0.9 ? 1 : 0;
            if (poster && P.shown !== readyJob) P.shown = readyJob;   // film → poster crossfades in CSS
            if (!poster) P.shown = -1;
            P.wrap.style.setProperty('--pf', poster);
            const hoverDim = hovered >= 0 && hovered !== i && focus < 0 ? 0.45 : 1;
            const kept = P.keep > performance.now();
            if (kept) busy = true;
            P.wrap.style.setProperty('--op', i === focus || kept ? 1 : (1 - dim) * hoverDim);
            P.wrap.style.zIndex = i === focus ? 50 : kept || P.f > 0.02 ? 48 : '';
            if (kept) P.wrap.style.setProperty('--pf', 1);
            showOnly(P, e > 0.1, poster || kept, (i === focus || kept || (1 - dim) * hoverDim > 0));
            P.shadow.style.transform = pose(i, e, P.f, 0, P.jx + P.kx, P.jy) + ' translateY(50%) rotateX(90deg) scaleY(0.16)';
            P.shadow.style.opacity = e > 0.6 && P.f < 0.05 && !dim ? 1 : 0;
        });
        if (busy || play) raf = requestAnimationFrame(frame);
        else settled();
    }

    // When nothing moves: the slider value, the lock
    let wasApart = false;
    function settled() {
        const apart = target > 0;
        explode = Math.round(p * STEPS);
        stage.classList.toggle('apart', p > 0);
        if (wasApart && !apart && p === 0) seat();
        wasApart = apart;
        syncEject();
    }

    // The inks slip out of register for three frames before they lift
    function slip(amp) {
        if (still) return;
        let k = 0;
        const step = () => {
            plates.forEach(P => {
                P.jx = k < 3 ? (Math.random() - 0.5) * amp * (1 - k / 4) : 0;
                P.jy = k < 3 ? (Math.random() - 0.5) * amp / 3 : 0;
            });
            wake();
            if (k++ < 3) setTimeout(step, TICK);
        };
        step();
    }
    // Seated: the colours close into register from their own sides, the
    // frame takes the hit once, and the set reports it
    function seat() {
        if (!still) {
            const n = plates.length;
            let k = 0;
            const step = () => {
                plates.forEach((P, i) => {
                    const a = [5, 2, 0][k] || 0, dir = i - (n - 1) / 2;
                    P.jx = dir * a; P.jy = -dir * a * 0.3;
                });
                wake();
                if (k++ < 2) setTimeout(step, TICK);
            };
            step();
            rig.animate([{ transform: 'scale(1.016)' }, { transform: 'scale(1.006)' }, { transform: 'scale(1)' }], { duration: 120, easing: 'steps(1, end)' });
            FX.split(stage, 200);
        }
        lock.classList.remove('show'); void lock.offsetWidth; lock.classList.add('show');
    }

    // ---- Take apart / install ----
    function playTo(to, ms) {
        to = clamp01(to);
        play = { from: p, to, t0: now(), ms: still ? 0 : ms };
        tick = -1;
        wake();
    }
    function runTo(to, ms) {
        to = clamp01(to);
        if (to === target && !play && Math.abs(p - to) < 1e-3) return;
        if (to === 0 && focus >= 0) unfocus();
        const opening = p === 0 && to > 0;
        target = to;
        explode = 0;
        if (opening && !still) { slip(16); FX.split(stage, 220); scan(true); }
        else if (to === 0 && !still) scan(false);
        stage.classList.add('apart');
        playTo(to, ms ?? PLAY_MS * Math.max(0.35, Math.abs(to - p)));
        syncEject();
    }

    // ---- Pull one plate out: a poster ----
    const caption = document.createElement('div');
    caption.className = 'proof-caption';
    caption.hidden = true;
    const capHex = document.createElement('span');
    capHex.className = 'proof-cap-hex';
    const capShare = document.createElement('span');
    capShare.className = 'proof-cap-share mono-text';
    caption.append(capHex, capShare);
    const srcBtn = document.createElement('button');
    srcBtn.type = 'button';
    srcBtn.className = 'proof-source-btn mono-text';
    srcBtn.textContent = 'PHOTO';
    srcBtn.hidden = true;
    srcBtn.setAttribute('aria-pressed', 'false');
    srcBtn.title = 'Show the photo under this colour';
    mount.append(caption, srcBtn);
    const source = document.createElement('canvas');
    source.className = 'proof-source';
    source.setAttribute('aria-hidden', 'true');
    stage.insertBefore(source, rig);

    function showCaption() {
        const P = plates[focus];
        if (!P) return;
        capHex.textContent = P.ink;
        capHex.style.setProperty('--ink', P.ink);
        capShare.textContent = `${fmtShare(P.share)} OF THE PROOF`;
        caption.hidden = srcBtn.hidden = false;
        FX.decode(capHex, P.ink, 260);
    }
    function focusPlate(i) {
        if (i < 0 || i >= plates.length || target < 1 || stage.classList.contains('empty')) return;
        if (focus === i || !used(plates[i])) return;
        const prev = focus;
        focus = i;
        plates.forEach(P => { P.hgoal = 0; });
        hovered = -1;
        drawPoster(plates[i]);
        if (prev >= 0) {
            // poster to poster: a scan head in the new ink crosses the frame
            // and prints the new colour behind it; the old one stays ahead
            // of it, then goes home unseen
            const O = plates[prev], N = plates[i];
            const dir = i > prev ? 1 : -1;
            O.keep = performance.now() + SWAP_MS + 40;
            N.f = N.fgoal = 1;
            N.shown = readyJob;
            N.wrap.style.setProperty('--pf', 1);
            showOnly(N, true, true, true);
            swap(N, dir);
            setTimeout(() => {
                if (focus === prev) return;
                O.keep = 0; O.f = O.fgoal = 0;
                O.live.forEach(hideStamp); O.live = [];
                wake();
            }, SWAP_MS + 60);
        } else {
            plates[i].fgoal = 1;
            if (!still) FX.split(stage, 200);
        }
        showCaption();
        stage.classList.add('focused');
        wake();
        syncEject();
    }
    function unfocus(instant) {
        if (focus < 0) return;
        const P = plates[focus];
        focus = -1;
        if (P) { P.fgoal = 0; if (instant) { P.f = 0; P.fv = 0; } }
        caption.hidden = srcBtn.hidden = true;
        setSource(false);
        stage.classList.remove('focused');
        wake();
        syncEject();
    }
    function setSource(on) {
        srcBtn.setAttribute('aria-pressed', on);
        stage.classList.toggle('show-source', on);
        if (on && reference) {
            if (source.width !== W) { source.width = W; source.height = H; }
            source.getContext('2d').drawImage(reference, 0, 0, W, H);
        }
    }
    srcBtn.addEventListener('click', () => setSource(srcBtn.getAttribute('aria-pressed') !== 'true'));

    // One chip per colour beside REASSEMBLE: the way to pick a plate without
    // aiming at it in the stack. Hover lifts its plate; click pulls it out,
    // a second click puts it back.
    const chips = document.createElement('div');
    chips.className = 'proof-inks';
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Pull out one colour');
    chips.hidden = true;
    $('proof-eject').after(chips);
    function buildChips() {
        chips.replaceChildren(...plates.map((P, i) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'proof-chip';
            b.style.setProperty('--ink', P.ink);
            b.title = P.ink;
            b.setAttribute('aria-label', used(P) ? `Pull out ${P.ink}` : `${P.ink}, not used in this proof`);
            b.setAttribute('aria-pressed', 'false');
            // an ink with nothing on its plate has no poster to show
            if (!used(P)) { b.classList.add('unused'); b.setAttribute('aria-disabled', 'true'); }
            b.addEventListener('click', () => { if (!used(P)) return; if (focus === i) unfocus(); else focusPlate(i); });
            // the hint reads the colour out: what pulling it would show
            const read = () => { reading = used(P) ? `${P.ink} · ${fmtShare(P.share)} OF THE PROOF` : `${P.ink} · NOT USED IN THIS PROOF`; syncEject(); };
            b.addEventListener('pointerenter', () => { read(); if (focus < 0 && target === 1) { hovered = i; plates.forEach((Q, j) => { Q.hgoal = j === i ? 1 : 0; }); wake(); } });
            b.addEventListener('pointerleave', () => { reading = ''; syncEject(); if (focus < 0) leave(); });
            b.addEventListener('focus', read);
            b.addEventListener('blur', () => { reading = ''; syncEject(); });
            return b;
        }));
        syncChips();
    }
    // next/previous colour that has something on its plate
    function step(from, d) {
        const n = plates.length;
        for (let k = 1; k <= n; k++) { const j = ((from + d * k) % n + n) % n; if (used(plates[j])) return j; }
        return from;
    }
    // Keys for the whole proof: ← → step through the colours and Esc puts
    // the poster back, wherever focus is inside it (frame, chips, PHOTO);
    // a button keeps its own Enter and Space
    const screenEl = stage.closest('.proof-screen');
    screenEl.addEventListener('keydown', e => {
        if (e.target === stage || stage.classList.contains('empty')) return;   // the frame has its own
        const k = e.key;
        const onChip = e.target.closest && e.target.closest('.proof-chip');
        if (k === 'ArrowRight' || k === 'ArrowLeft') {
            const d = k === 'ArrowRight' ? 1 : -1;
            if (focus >= 0) { const to = step(focus, d); focusPlate(to); if (onChip) chips.children[to]?.focus(); }
            else if (onChip) { const cur = [...chips.children].indexOf(onChip); chips.children[((cur + d) % plates.length + plates.length) % plates.length]?.focus(); }
            else return;
            e.preventDefault();
        } else if (k === 'Escape' && focus >= 0) { unfocus(); e.preventDefault(); }
    });
    function syncChips() {
        chips.hidden = target < 1 || !plates.length || stage.classList.contains('empty');
        [...chips.children].forEach((b, i) => b.setAttribute('aria-pressed', focus === i));
    }

    // Keep the stack's depth right as the frame resizes
    function sizeDepth() { stage.style.setProperty('--persp', (stage.clientWidth * POSE.persp).toFixed(0) + 'px'); wake(); }
    new ResizeObserver(sizeDepth).observe(stage);

    // One control: EJECT takes it apart, the same button seats it again
    const ejectBtn = $('proof-eject');
    const hint = stage.closest('.proof-screen').querySelector('.proof-hint');
    const closedHint = 'CLICK OR DRAG THE FRAME';
    let reading = '';
    const narrow = matchMedia('(max-width: 600px)');
    narrow.addEventListener('change', () => syncEject());
    hint.textContent = closedHint;
    const syncEject = () => {
        const apart = target > 0;
        syncPortal();
        syncChips();
        const F = plates[focus];
        // on a narrow screen the caption is off the picture: the hint carries it
        const posterHint = F && narrow.matches ? `${F.ink} · ${fmtShare(F.share)} OF THE PROOF · TAP TO RETURN` : 'CLICK TO RETURN';
        hint.textContent = !apart ? closedHint : reading || (focus >= 0 ? posterHint : 'PICK A COLOUR');
        ejectBtn.textContent = apart ? 'REASSEMBLE' : 'EJECT PLATES';
        ejectBtn.setAttribute('aria-pressed', apart);
        stage.setAttribute('aria-valuenow', explode);
        stage.setAttribute('aria-valuetext', focus >= 0 ? `Colour ${focus + 1} of ${plates.length}, ${plates[focus].ink}, pulled out` :
            apart ? `Apart, step ${explode} of ${STEPS}` : 'Seated');
    };
    ejectBtn.addEventListener('click', () => runTo(target > 0 ? 0 : 1));

    // Pointer: drag scrubs the timeline, a click ejects, pulls a plate out or sends it back
    let drag = null;
    const layerIndex = el => { const l = el && el.closest && el.closest('.proof-layer'); return l ? plates.findIndex(P => P.wrap === l) : -1; };
    stage.addEventListener('pointerdown', e => {
        if (e.button !== 0 || stage.classList.contains('empty')) return;
        drag = { x: e.clientX, y: e.clientY, start: p, moved: false, id: e.pointerId, hit: layerIndex(e.target), vt: performance.now(), vp: p, v: 0 };
    });
    stage.addEventListener('pointermove', e => {
        if (drag && e.buttons) {
            const dx = e.clientX - drag.x;
            if (!drag.moved && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(e.clientY - drag.y) && focus < 0) {
                drag.moved = true;
                stage.setPointerCapture(drag.id);
                if (drag.start === 0 && !still) { slip(10); scan(true); }
                stage.classList.add('apart');
            }
            if (drag.moved) {
                play = null;
                p = clamp01(drag.start + dx / (stage.clientWidth * 0.6));
                const tn = performance.now(), dtm = tn - drag.vt;
                if (dtm > 12) { drag.v = drag.v * 0.4 + 0.6 * (p - drag.vp) / dtm * 1000; drag.vt = tn; drag.vp = p; }
                if (Math.abs(p - drag.vp) > 0.002) drag.vt = Math.max(drag.vt, tn - 12);
                target = p;
                wake();
            }
        } else if (e.pointerType !== 'touch' && focus < 0 && target === 1) {
            const i = layerIndex(e.target);
            if (i !== hovered) {
                if (hovered >= 0 && plates[hovered]) plates[hovered].hgoal = 0;
                hovered = i;
                if (i >= 0) plates[i].hgoal = 1;
                wake();
            }
        }
    });
    function leave() {
        if (hovered >= 0 && plates[hovered]) plates[hovered].hgoal = 0;
        hovered = -1;
        wake();
    }
    stage.addEventListener('pointerleave', leave);
    function fling(d) {
        // a flick keeps going the way it was thrown; a slow release goes to the nearer end
        const to = d.v > 0.9 ? 1 : d.v < -0.9 ? 0 : p >= 0.5 ? 1 : 0;
        const speed = Math.max(0.9, Math.abs(d.v));
        target = to;
        playTo(to, Math.min(PLAY_MS, Math.abs(to - p) / speed * 1000));
        syncEject();
    }
    stage.addEventListener('pointerup', e => {
        if (!drag) return;
        const d = drag;
        drag = null;
        // a rest before letting go spends the throw: the speed decays with
        // the time since the last move (gone after ~0.2 s)
        d.v *= Math.exp(-(performance.now() - d.vt) / 70);
        if (d.moved) { fling(d); return; }
        if (focus >= 0) unfocus();
        else if (target === 0) runTo(1);
        else if (d.hit >= 0 && layerIndex(e.target) === d.hit) focusPlate(d.hit);
    });
    stage.addEventListener('pointercancel', () => { if (drag && drag.moved) fling(drag); drag = null; });

    // The frame is a slider for keys: Enter/Space as EJECT ⇄ REASSEMBLE, →/← open
    // and close; apart, 1–9 pull a colour out, ←/→ move to the next, Esc returns
    stage.addEventListener('keydown', e => {
        if (stage.classList.contains('empty')) return;
        const k = e.key;
        let done = true;
        if (focus >= 0 && (k === 'ArrowRight' || k === 'ArrowLeft')) focusPlate(step(focus, k === 'ArrowRight' ? 1 : -1));
        else if (focus >= 0 && (k === 'Escape' || k === 'Enter' || k === ' ')) unfocus();
        else if (k === 'Enter' || k === ' ') runTo(target > 0 ? 0 : 1);
        else if (k === 'ArrowRight' || k === 'ArrowUp' || k === 'End') runTo(1);
        else if (k === 'ArrowLeft' || k === 'ArrowDown' || k === 'Home') runTo(0);
        else if (/^[1-9]$/.test(k) && target === 1) focusPlate(+k - 1);
        else done = false;
        if (done) e.preventDefault();
    });

    applyMockupTheme();
    // The test card's hex labels are drawn on the canvas: if the face wasn't
    // there yet they came out in a fallback font, so draw again once it is
    document.fonts.load(`600 ${10 * S}px "IBM Plex Mono"`).then(() => { if (stage.classList.contains('empty')) applyMockupTheme(); });
})();
