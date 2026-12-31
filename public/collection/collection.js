// Volumes: places the front copy of each volume in the 3D
// layer, exactly where room.webp shows them, and draws a copy out when it is
// chosen: forward off the stack, into the middle of the view, facing you,
// where it stays shut, turned a little so its pages show; chosen again, the
// cover turns, bending like paper, and the volume loads. Coming back, the copy is in
// your hands as the page comes up and goes back onto its stack.
//
// The numbers are tools/collection-bake/scene.json's (vh): change them
// together. Walls: rotateY in CSS; the left wall's x runs toward the corner,
// so a distance s from the corner along it is x = -s there.
(() => {
    const P = 150, OY = -8, CX = 8, CZ = 0;
    const WALL = [36, -54];                       // each wall's rotateY, degrees
    const MAG = { w: 20, h: 26, t: 0.55, lean: 12 };
    // the front copy of each volume: wall, s of its centre, d of its bottom
    // back edge (bake.html's mags(): the copies behind push it out), shelf y
    const lean = MAG.lean * Math.PI / 180;
    const front = (s, ledge, k, jit) => ({ s: s + jit, d: MAG.h * Math.sin(lean) + k * (MAG.t + 0.02) / Math.cos(lean), y: ledge - 0.01 });
    const VOLS = [
        { wall: 0, ...front(55.5, 10, 2, -0.22) },   // VOL. 01: 3 copies, out along the left wall
        { wall: 0, ...front(28, 10, 3, 0.14) },      // VOL. 02: 4 copies, nearer the corner
    ];
    const rad = d => d * Math.PI / 180;
    const xOn = (wall, s) => (wall === 0 ? -s : s);

    // A copy's pose, in what the eye sees: where its bottom centre is on the
    // screen (Sx, Sy, stage vh from the middle), how much nearness enlarges
    // it (f = P / (P - z)), its turn and its lean. Moving between poses in
    // these terms draws a straight, even path on the screen; moving in 3D
    // terms would swing it low as it nears the eye.
    const toLocal = (wall, p) => {                 // pose → the copy's transform on its wall
        const z = P - P / p.f, x = p.Sx / p.f, y = OY + (p.Sy - OY) / p.f;
        const a = rad(WALL[wall]), vx = x - CX, vz = z - CZ;
        const lx = vx * Math.cos(a) - vz * Math.sin(a), lz = vx * Math.sin(a) + vz * Math.cos(a);
        return `translate3d(${lx}vh, ${y}vh, ${lz}vh) rotateY(${p.ry - WALL[wall]}deg) rotateX(${p.rx}deg) translateZ(${MAG.t}vh)`;
    };
    const restPose = v => {                         // on the shelf
        const a = rad(WALL[v.wall]), xl = xOn(v.wall, v.s);
        const x = CX + xl * Math.cos(a) + v.d * Math.sin(a), z = CZ - xl * Math.sin(a) + v.d * Math.cos(a);
        const f = P / (P - z);
        return { Sx: x * f, Sy: OY + (v.y - OY) * f, f, ry: WALL[v.wall], rx: MAG.lean };
    };

    const vols = [...document.querySelectorAll('.vol')];

    // The cover, two ways. At rest, drawn out and held, it is the printed face
    // in the page (.whole in collection.css): one continuous texture, sharp,
    // no seams. While the board actually bends (settling, lifting, turning)
    // that face is hidden and the cover is drawn by WebGL instead, as one
    // continuous mesh with the print as one texture: a bend has no strips, so
    // no seams, and its light changes smoothly with the paper's angle. The
    // mesh is placed with exactly this scene's camera (toLocal, the stage's
    // perspective, pan and scale), so the hand-over is in place. Without
    // WebGL the cover turns rigidly about the spine and does not bend.
    const RAD = Math.PI / 180;
    const SUN = [-0.36, 0.93];      // the light in the cover's terms: from the left, in front
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    vols.forEach(a => {
        a.querySelector('.cover').innerHTML =
            '<span class="whole"><span class="wf"><span class="x3"></span></span><span class="wb"></span></span>';
        a.lip = document.createElement('span'); a.lip.className = 'lip';
        a.querySelector('.inside').appendChild(a.lip);
        a.def = { th: 0, bend: 0, curl: 0 };
        a.whole = a.querySelector('.whole'); a.lift = a.querySelector('.lift');
    });

    const paperGL = (() => {
        const canvas = document.createElement('canvas');
        canvas.className = 'paper';
        const g = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true });
        if (!g) return null;
        document.body.appendChild(canvas);
        const shader = (type, src) => { const sh = g.createShader(type); g.shaderSource(sh, src); g.compileShader(sh); return sh; };
        const program = fs => {
            const pr = g.createProgram();
            g.attachShader(pr, shader(g.VERTEX_SHADER, `attribute vec4 p; attribute vec2 uv; attribute vec2 lit;
                varying vec2 vUv; varying vec2 vLit; void main() { gl_Position = p; vUv = uv; vLit = lit; }`));
            g.attachShader(pr, shader(g.FRAGMENT_SHADER, 'precision mediump float; varying vec2 vUv; varying vec2 vLit;' + fs));
            g.linkProgram(pr);
            return pr;
        };
        // the print, then the shade turned from the sun (#1D1812) and the sheen turned toward it (#FFFDF8)
        const front = program(`uniform sampler2D tex; void main() {
            vec3 c = texture2D(tex, vUv).rgb;
            c = mix(c, vec3(0.114, 0.094, 0.071), vLit.x); c = mix(c, vec3(1.0, 0.992, 0.973), vLit.y);
            gl_FragColor = vec4(c, 1.0); }`);
        // the inside of the cover (#ECE8E1), darker at the spine, shaded by its angle
        const back = program(`void main() {
            vec3 c = vec3(0.925, 0.910, 0.882);
            c *= 1.0 - 0.25 * clamp(1.0 - vUv.x / 0.14, 0.0, 1.0);
            c = mix(c, vec3(0.114, 0.094, 0.071), vLit.x);
            gl_FragColor = vec4(c, 1.0); }`);
        const C = 64;                                         // columns across the cover
        const pos = new Float32Array((C + 1) * 2 * 4), uv = new Float32Array((C + 1) * 2 * 2);
        const litF = new Float32Array((C + 1) * 2 * 2), litB = new Float32Array((C + 1) * 2 * 2);
        for (let j = 0; j <= C; j++) for (let r = 0; r < 2; r++) uv.set([j / C, r], (j * 2 + r) * 2);
        const idx = [];
        for (let j = 0; j < C; j++) { const q = j * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
        const buf = data => { const b = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, b); g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW); return b; };
        const bPos = buf(pos), bUv = buf(uv), bLitF = buf(litF), bLitB = buf(litB);
        const bIdx = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, bIdx);
        g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), g.STATIC_DRAW);
        const aniso = g.getExtension('EXT_texture_filter_anisotropic');
        const textures = new Map();

        // the face in your hands (--even): the print, or the plain stock's light,
        // on a power-of-two canvas so it can be mipmapped and stay sharp as it shrinks
        const textureFor = a => {
            const vol = a.dataset.vol;
            if (textures.has(vol)) return textures.get(vol);
            const entry = { tex: null };
            textures.set(vol, entry);
            const even = getComputedStyle(a).getPropertyValue('--even').trim();
            const upload = draw => {
                const c = document.createElement('canvas'); c.width = c.height = 2048;
                draw(c.getContext('2d'), 2048);
                const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
                g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
                g.generateMipmap(g.TEXTURE_2D);
                g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
                g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
                g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
                g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
                if (aniso) g.texParameterf(g.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, g.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
                entry.tex = t;
            };
            const url = even.match(/url\(["']?([^"')]+)["']?\)/);
            if (url) {
                const img = new Image();
                img.onload = () => upload((x, n) => x.drawImage(img, 0, 0, n, n));
                const file = url[1].replace(/\\(.)/g, '$1');      // WebKit gives it CSS-escaped: vol-01\.webp
                img.src = new URL(file, new URL('collection/', location.href)).href;
            } else {
                const hex = even.match(/#[0-9a-f]{6}/gi) || ['#F1EEE8', '#E6E1D9'];
                upload((x, n) => {                             // 170deg: from the top, a little to the left
                    const gr = x.createLinearGradient(n * 0.413, 0, n * 0.587, n);
                    gr.addColorStop(0, hex[0]); gr.addColorStop(1, hex[1] || hex[0]);
                    x.fillStyle = gr; x.fillRect(0, 0, n, n);
                });
            }
            return entry;
        };

        const size = () => {
            const d = Math.min(2, devicePixelRatio || 1);
            canvas.width = Math.round(innerWidth * d); canvas.height = Math.round(innerHeight * d);
        };
        size(); addEventListener('resize', size);
        let shown = false;
        const clear = () => { if (shown) { g.viewport(0, 0, canvas.width, canvas.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); shown = false; } };

        // the copy a, at its pose, its cover bent by a.def
        const draw = a => {
            const tex = textureFor(a).tex, p = a.pose, d = a.def;
            if (!tex || !p) return false;
            // the copy's frame in the stage, as toLocal places it
            const z0 = P - P / p.f, x0 = p.Sx / p.f, y0 = OY + (p.Sy - OY) / p.f;
            const cy = Math.cos(p.ry * RAD), sy = Math.sin(p.ry * RAD), cx = Math.cos(p.rx * RAD), sx = Math.sin(p.rx * RAD);
            const ax = innerHeight / 100 / (innerWidth / 2);   // vh to clip space
            // and whatever .lift is doing (the pull off the shelf eases out over the
            // flight): its transform, about its centre, between the copy and its cover
            const ct = getComputedStyle(a.lift).transform;
            const m = ct && ct !== 'none' ? new DOMMatrix(ct) : null;
            const pxvh = innerHeight / 100;
            let u = -MAG.w / 2, zc = 0;
            for (let j = 0; j <= C; j++) {
                const x = j / C;
                // the paper's angle here: the turn, the outer part trailing it, the free edge lifted
                const phi = d.th - d.bend / 2 + d.bend * x - d.curl * x * x * x;
                if (j > 0) {                                   // walk along the bent board
                    const xm = (j - 0.5) / C, pm = (d.th - d.bend / 2 + d.bend * xm - d.curl * xm * xm * xm) * RAD;
                    u += Math.cos(pm) * MAG.w / C; zc -= Math.sin(pm) * MAG.w / C;
                }
                const nx = Math.sin(phi * RAD), nz = Math.cos(phi * RAD);
                const lit = nx * SUN[0] + nz * SUN[1] - SUN[1];
                const fD = clamp(-lit * 1.4, 0, 0.5), fL = clamp(lit * 2.4, 0, 0.32);
                const bD = clamp((SUN[1] + nx * SUN[0] + nz * SUN[1]) * 0.55, 0, 0.5);
                for (let r = 0; r < 2; r++) {
                    let lu = u, lv = r ? 0 : -MAG.h, lw = zc;     // top, bottom (the copy's origin is its bottom centre)
                    if (m) {                                   // .lift's transform, in px, about (0, -h/2)
                        const q = m.transformPoint(new DOMPoint(lu * pxvh, (lv + MAG.h / 2) * pxvh, lw * pxvh));
                        lu = q.x / pxvh; lv = q.y / pxvh - MAG.h / 2; lw = q.z / pxvh;
                    }
                    const v = lv, lz = lw + MAG.t;
                    // rotateX(rx), then rotateY(ry), then to the copy's place
                    const y1 = v * cx - lz * sx, z1 = v * sx + lz * cx;
                    const X = x0 + lu * cy + z1 * sy, Y = y0 + y1, Z = z0 - lu * sy + z1 * cy;
                    const w = (P - Z) / P;                     // the stage's perspective
                    const k3 = (j * 2 + r);
                    pos.set([(dx * w + k * X) * ax, -(k * OY * w + k * (Y - OY)) / 50, 0, w], k3 * 4);
                    litF.set([fD, fL], k3 * 2); litB.set([bD, 0], k3 * 2);
                }
            }
            g.viewport(0, 0, canvas.width, canvas.height);
            g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT);
            g.enable(g.CULL_FACE); g.frontFace(g.CW);
            const run = (pr, lit, cull) => {
                g.useProgram(pr); g.cullFace(cull);
                const attr = (name, b, data, n) => {
                    const l = g.getAttribLocation(pr, name); if (l < 0) return;
                    g.bindBuffer(g.ARRAY_BUFFER, b); if (data) g.bufferSubData(g.ARRAY_BUFFER, 0, data);
                    g.enableVertexAttribArray(l); g.vertexAttribPointer(l, n, g.FLOAT, false, 0, 0);
                };
                attr('p', bPos, pos, 4); attr('uv', bUv, null, 2); attr('lit', lit === litF ? bLitF : bLitB, lit, 2);
                g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, bIdx);
                g.drawElements(g.TRIANGLES, C * 6, g.UNSIGNED_SHORT, 0);
            };
            g.bindTexture(g.TEXTURE_2D, tex);
            run(front, litF, g.BACK);
            run(back, litB, g.FRONT);
            shown = true;
            return true;
        };
        return { draw, clear, prepare: a => textureFor(a) };
    })();

    const isFlat = d => Math.abs(d.th) + Math.abs(d.bend) + Math.abs(d.curl) < 0.02;
    // draw a copy's cover as it is now: the page's face when flat, WebGL when bent
    const render = a => {
        const d = a.def;
        a.lip.style.opacity = d.th > -2 ? clamp(d.curl / 13, 0, 1).toFixed(3) : '0';
        // bent and drawable: the mesh is drawn, then the page's face hidden, in one frame
        if (paperGL && !isFlat(d) && paperGL.draw(a)) { a.classList.add('gl'); a.whole.style.transform = ''; return; }
        a.classList.remove('gl');
        if (paperGL) paperGL.clear();
        // flat; or no WebGL, or its texture not in yet: the page's face, turned rigidly about the spine
        a.whole.style.transform = d.th ? `rotateY(${d.th}deg)` : '';
    };
    // the cover at angle th (degrees: 0 shut, -165 open), its outer part
    // trailing the spine's turn by bend in all, its free edge lifted by curl
    const setCover = (a, th, bend, curl = 0) => { a.def = { th, bend, curl }; render(a); };
    const clearCover = a => setCover(a, 0, 0, 0);
    // every placing of a copy goes through here, so a bent cover follows it
    const place = (a, p) => {
        a.pose = p;
        a.style.transform = toLocal(VOLS[+a.dataset.vol].wall, p);
        if (a.def && !isFlat(a.def)) render(a);   // (the shelf stock has no cover of its own)
    };

    // turning the cover from one angle to another: the outer edge lags the
    // spine and catches up, most of all half way; the top pages lift a touch.
    // A lift the edge already has (curl0) carries into the turn.
    const flip = (a, from, to, ms, curl0 = 0) => new Promise(done => {
        const inside = a.querySelector('.inside'), t0 = performance.now();
        const lag = -Math.sign(to - from) * 48;
        const step = now => {
            const t = Math.min(1, (now - t0) / ms), e = ease(t), b = Math.sin(Math.PI * e);
            setCover(a, from + (to - from) * e, lag * b, curl0 * (1 - e));
            inside.style.transform = `translateZ(-0.03vh) rotateY(${(-3 * b).toFixed(2)}deg)`;
            if (t < 1) requestAnimationFrame(step);
            else { inside.style.transform = ''; done(); }
        };
        requestAnimationFrame(step);
    });

    // In your hands, the cover is paper: as the copy arrives its free edge
    // gives once and settles; when it has been still a while the edge lifts
    // a little off the pages, as if about to turn, and falls back (once per
    // taking); and a mouse nearing the free edge bends it, the nearer the
    // more. One loop, only while something moves; still, it is the whole face.
    const paper = { a: null, t0: 0, last: 0, raf: 0, near: 0, aim: 0, curl: 0 };
    const HINT = 1400;                                        // settled (~600 ms), then still ~800 ms
    const give = t => 5.5 * (t / 140) * Math.exp(1 - t / 140);   // one give, no spring
    const lift = t => {                                       // the turn begun, and let go
        if (t < 0) return 0;
        if (t < 480) return 12 * (1 - (1 - t / 480) ** 3);
        if (t < 600) return 12;
        if (t < 1550) return 12 * (1 - ease((t - 600) / 950));
        return 0;
    };
    const paperStep = now => {
        const t = now - paper.t0, dt = Math.min(64, now - paper.last);
        paper.last = now;
        paper.near += (paper.aim - paper.near) * (1 - Math.exp(-dt / 110));
        if (paper.aim === 0 && paper.near < 0.02) paper.near = 0;
        paper.curl = Math.min(16, give(t) + lift(t - HINT) + paper.near);
        setCover(paper.a, 0, 0, paper.curl < 0.02 ? 0 : paper.curl);
        if (t > HINT + 1600 && paper.near === 0 && paper.aim === 0) { paper.raf = 0; paper.curl = 0; return; }
        paper.raf = requestAnimationFrame(paperStep);
    };
    const wake = () => {
        if (paper.a && !paper.raf) { paper.last = performance.now(); paper.raf = requestAnimationFrame(paperStep); }
    };
    const startPaper = a => {
        if (!paperGL) return;                                 // without the mesh the cover does not bend
        Object.assign(paper, { a, t0: performance.now(), near: 0, aim: 0, curl: 0 });
        wake();
    };
    const stopPaper = () => {                                 // what lift the edge had, for the turn
        if (paper.raf) cancelAnimationFrame(paper.raf);
        const c = paper.curl;
        Object.assign(paper, { a: null, raf: 0, near: 0, aim: 0, curl: 0 });
        return c;
    };
    // a mouse near the free edge: from 45% of the width in from it to 12%
    // past it, eased; above or below the cover, nothing
    const fine = matchMedia('(hover: hover) and (pointer: fine)');
    addEventListener('pointermove', e => {
        if (!paper.a || e.pointerType !== 'mouse' || !fine.matches) return;
        const r = paper.a.querySelector('.whole').getBoundingClientRect();
        let p = 0;
        if (e.clientY > r.top - 0.1 * r.height && e.clientY < r.bottom + 0.1 * r.height) {
            const d = r.right - e.clientX;
            p = clamp(d >= 0 ? 1 - d / (0.45 * r.width) : 1 + d / (0.12 * r.width), 0, 1);
        }
        paper.aim = 9 * p * p * (3 - 2 * p);
        wake();
    });
    document.addEventListener('mouseout', e => { if (!e.relatedTarget && paper.a) { paper.aim = 0; wake(); } });
    const atRest = a => place(a, restPose(VOLS[+a.dataset.vol]));
    vols.forEach(atRest);
    document.querySelectorAll('.stock').forEach(atRest);

    // the view is panned right of the picture's centre (a shift lens: the
    // perspective is unchanged), the corner at the middle of the view; on
    // narrow screens the stage scales so both fit (screen x -62 to -2 vh,
    // with a margin) and pans only as far as needed to keep them in
    let k = 1, dx = 0;
    const L = -62, R = -2, PAN = 8, EDGE = 130;
    const fit = () => {
        const aspect = innerWidth / innerHeight;
        k = Math.max(0.455, Math.min(1, aspect * 100 / (R - L + 6)));
        const hw = 50 * aspect / k;                     // half the visible width, in stage vh
        let c = Math.min(Math.max(PAN, R - hw), L + hw); // the visible centre, as near PAN as allowed
        c = Math.min(Math.max(c, -EDGE + hw), EDGE - hw); // and inside the picture
        dx = -c * k;
        const st = document.querySelector('.stage').style;
        st.setProperty('--k', k); st.setProperty('--dx', dx);
    };
    fit(); addEventListener('resize', fit);

    // in your hands: the middle of the view, facing you, about two thirds of
    // its height (or of what the width allows)
    const handsPose = () => {
        const want = Math.min(0.64 * innerHeight, 0.78 * innerWidth * MAG.h / MAG.w) / (k * innerHeight / 100);
        const f = want / MAG.h;
        return { Sx: -dx / k, Sy: MAG.h * f / 2, f, ry: -9, rx: 4 };   // turned a little: its page edges show
    };

    // into the page: the open copy's inside page fills the screen's width,
    // its top at the top; the volume's real page carries on from there
    const divePose = () => {
        const f = innerWidth / (k * innerHeight / 100) / MAG.w;
        return { Sx: -dx / k, Sy: -50 / k + MAG.h * f, f, ry: 0, rx: 0 };
    };

    // what is printed inside each cover: the volume's page as it opens (the
    // way in) or once it is up (the way out); tools/collection-bake/pages.js
    const size = () => (innerWidth < 700 ? 'm' : 'd');
    const pageArt = (vol, state) => `url("/collection/page-${vol}-${state}-${size()}.webp")`;
    setTimeout(() => vols.forEach(a => ['open', 'full'].forEach(st => {
        new Image().src = `/collection/page-${a.dataset.vol}-${st}-${size()}.webp`;
    })), 1200);

    // between two poses, eased; nearness eases in proportion (so a zoom reads
    // even), and a flight may rise along a shallow arc
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const fly = (a, from, to, ms, arc = 4) => new Promise(done => {
        const t0 = performance.now();
        const lerp = (p, q, e) => p + (q - p) * e;
        const step = now => {
            const t = Math.min(1, (now - t0) / ms), e = ease(t);
            const p = {
                Sx: lerp(from.Sx, to.Sx, e), Sy: lerp(from.Sy, to.Sy, e) - Math.sin(Math.PI * e) * arc,
                f: Math.exp(lerp(Math.log(from.f), Math.log(to.f), e)), ry: lerp(from.ry, to.ry, e), rx: lerp(from.rx, to.rx, e),
            };
            place(a, p);
            if (t < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
    });

    const body = document.body;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    const toneOf = a => getComputedStyle(a).getPropertyValue('--tone');
    let busy = false, held = null;

    // first click: off the shelf into your hands, and it stays there, shut.
    // The way back is a history entry, so the back button puts it back too.
    const take = async a => {
        busy = true;
        const v = VOLS[+a.dataset.vol];
        body.style.setProperty('--tone', toneOf(a));
        a.classList.add('go');
        body.classList.add('reading');
        a.style.zIndex = 3;
        history.pushState({ held: +a.dataset.vol }, '');
        a.style.setProperty('--page', pageArt(+a.dataset.vol, 'open'));   // under the cover, for when it lifts
        if (paperGL) paperGL.prepare(a);
        if (reduce) place(a, handsPose());
        else await fly(a, restPose(v), handsPose(), 560);
        held = a; a.classList.add('held');
        if (!reduce) startPaper(a);
        busy = false;
    };

    // put it back: the cover's light goes, the room comes up, onto its stack
    const putBack = async () => {
        const a = held;
        if (!a || busy) return;
        busy = true; held = null;
        const v = VOLS[+a.dataset.vol];
        stopPaper(); clearCover(a);
        a.classList.remove('held');
        a.classList.add('homing'); a.classList.remove('go');
        body.classList.remove('reading');
        if (reduce) place(a, restPose(v));
        else await fly(a, handsPose(), restPose(v), 620);
        a.classList.remove('homing'); a.style.zIndex = '';
        busy = false;
    };

    // second click: the cover opens on the volume's first page; the eye goes
    // on into that page until it is the screen, and the volume's real page
    // takes over at exactly that picture
    const open = async a => {
        busy = true; held = null;
        const vol = +a.dataset.vol;
        // in place of the held entry: back from the volume comes to the shelf
        const go = () => { location.replace(a.getAttribute('href')); };
        try { sessionStorage.setItem('shelf.out', JSON.stringify({ vol, t: Date.now() })); } catch {}
        a.classList.remove('held');
        const curl0 = stopPaper();
        if (reduce) { body.classList.add('leaving'); setTimeout(go, 200); return; }
        a.style.setProperty('--page', pageArt(vol, 'open'));
        a.classList.add('open');
        flip(a, 0, -165, 620, curl0);   // from however the edge is lifted now
        await wait(290);
        body.classList.add('diving');
        await fly(a, handsPose(), divePose(), 660, 0);
        go();
    };

    vols.forEach(a => a.addEventListener('click', e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;   // new tab: let it
        e.preventDefault();
        if (busy) return;
        if (held === a) open(a);
        else if (!held) take(a);
    }));
    // anywhere else, Esc, or the back button: back onto the shelf
    document.addEventListener('click', e => {
        if (held && !busy && !e.target.closest('.vol.held')) history.back();
    });
    addEventListener('keydown', e => { if (e.key === 'Escape' && held && !busy) history.back(); });
    addEventListener('popstate', () => { if (held) putBack(); });
    addEventListener('resize', () => { if (held) place(held, handsPose()); });

    // back from a volume (by its SHELF link or the browser's back button): the
    // way in, backwards. The page comes up as the volume's page, inside the
    // open cover; the eye draws back out of it, the cover closes and the copy
    // goes back onto its stack, the room coming up. Once: the note left on
    // the way out is used up.
    const returning = async () => {
        let out = null;
        try { out = JSON.parse(sessionStorage.getItem('shelf.out')); sessionStorage.removeItem('shelf.out'); } catch {}
        busy = false; held = null; stopPaper();
        vols.forEach(a => { a.classList.remove('go', 'open', 'homing', 'held'); a.style.zIndex = ''; clearCover(a); atRest(a); });
        body.classList.remove('reading', 'leaving', 'diving');
        const a = out && !reduce && Date.now() - out.t < 3 * 3600e3 ? vols.find(x => +x.dataset.vol === out.vol) : null;
        if (!a) { document.documentElement.classList.remove('returning'); return; }
        const v = VOLS[out.vol];
        busy = true;
        body.style.setProperty('--tone', toneOf(a));
        a.style.setProperty('--page', pageArt(out.vol, 'full'));
        body.classList.add('snap', 'reading', 'diving');
        a.classList.add('go', 'open'); a.style.zIndex = 3; place(a, divePose()); if (paperGL) paperGL.prepare(a); setCover(a, -165, 0);
        document.documentElement.classList.remove('returning');
        void a.offsetWidth;                                    // all of it applied, with no transitions
        body.classList.remove('snap');
        await new Promise(requestAnimationFrame);
        body.classList.remove('diving');
        const back = fly(a, divePose(), handsPose(), 600, 0);
        await wait(330);
        a.classList.remove('open');
        await flip(a, -165, 0, 560);
        clearCover(a);
        await back;
        a.classList.add('homing'); a.classList.remove('go');      // the shelf's light comes back onto it
        body.classList.remove('reading');
        await fly(a, handsPose(), restPose(v), 620);
        a.classList.remove('homing'); a.style.zIndex = '';
        busy = false;
    };
    returning();
    addEventListener('pageshow', e => { if (e.persisted) returning(); });
})();
