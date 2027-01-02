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
        return `translate3d(${lx}vh, ${y}vh, ${lz}vh) rotateY(${p.ry - WALL[wall]}deg) rotateX(${p.rx}deg) translateZ(${MAG.t}vh)`
            + (p.rz ? ` translateX(-${MAG.w / 2}vh) rotateZ(${p.rz}deg) translateX(${MAG.w / 2}vh)` : '');
    };
    const restPose = v => {                         // on the shelf
        const a = rad(WALL[v.wall]), xl = xOn(v.wall, v.s);
        const x = CX + xl * Math.cos(a) + v.d * Math.sin(a), z = CZ - xl * Math.sin(a) + v.d * Math.cos(a);
        const f = P / (P - z);
        return { Sx: x * f, Sy: OY + (v.y - OY) * f, f, ry: WALL[v.wall], rx: MAG.lean };
    };

    const vols = [...document.querySelectorAll('.vol')];

    const RAD = Math.PI / 180;
    const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
    vols.forEach(a => {
        a.querySelector('.cover').innerHTML =
            '<span class="whole"><span class="wf"><span class="x3"></span></span><span class="wb"></span></span>';
        a.lip = document.createElement('span'); a.lip.className = 'lip';
        a.querySelector('.inside').appendChild(a.lip);
        a.def = { th: 0, bend: 0, curl: 0 };
        a.whole = a.querySelector('.whole'); a.lift = a.querySelector('.lift');
        a.wf = a.querySelector('.wf'); a.x3 = a.querySelector('.wf > .x3');
        a.soft = { on: false, q: [0, 0, 0, 0], v: [0, 0, 0, 0], path: null, last: 0 };
    });

    // ---- The copy as a soft body ------------------------------------------
    // Taken off the shelf and put back, the copy is not a rigid board: it is
    // a soft-cover magazine held in one hand at the grip, a patch near the
    // free edge a little below the middle. Its shape is the flat copy plus a
    // few smooth modes over the sheet (s across from the spine 0 to the free
    // edge 1, t down from the top 0 to the bottom 1), each measured from the
    // grip, where the hand holds it flat:
    //   bend   a wide arc across the width, small at the bound spine
    //   twist  (s - grip)(t - grip): top and bottom turn against each other,
    //          so the four corners leave one plane
    //   sag    the lower, far part drooping under gravity
    //   cover  the cover alone lifting off the pages at its free edge
    // Each mode is a damped oscillator, x'' + 2ζωx' + ω²x = ω²·K·load, the
    // load being what the paper feels in the hand's moving frame: gravity
    // (only once it is off the shelf and until the other hand takes it) less
    // the acceleration of each part of the copy, and the air it moves
    // through (a drag on its speed), along the cover's normal.
    // So the far side lags as the copy is pulled toward you, is held back
    // by the air while it travels fastest, and catches up as it slows; nothing is keyed to the animation's progress. Integrated
    // in fixed 2 ms steps, so the frame rate does not change the feel.
    // Every number for the feel is here.
    const PAPER = {
        grip: [{ s: 0.84, t: 0.58 }, { s: 0.84, t: 0.58 }],   // per wall: both stand on the left wall, the free
                                                              // edge toward the corner swings toward you first
        g: 850,                                               // gravity, vh/s² (the copy is 26 vh ≈ 30 cm tall)
        drag: 4.2,                                            // the air's hold on the sheet, per second of speed
        //        ω rad/s          ζ      K: vh (cover: degrees of curl) per vh/s² of load
        bend:  { w: 2 * Math.PI * 4.2, z: 0.82, k: 1 / 1000 },
        twist: { w: 2 * Math.PI * 5.0, z: 0.80, k: 1 / 950, lead: 0.6 },
        sag:   { w: 2 * Math.PI * 3.4, z: 0.90, k: 1 / 400, buckle: 0.22 },
        cover: { w: 2 * Math.PI * 6.0, z: 0.70, k: 1 / 140 },
        spine: 0.75,                                          // how much stiffer the bound spine is than the sheet
        past: 0.5,                                            // the strip past the hand, held: half as soft
    };
    const MODES = [PAPER.bend, PAPER.twist, PAPER.sag, PAPER.cover];
    const NC = 64, NR = 40, NV = (NC + 1) * (NR + 1);         // the sheet's grid
    const smooth01 = t => t * t * (3 - 2 * t);
    // the shape of each mode on the grid, for a grip: values and slopes (per vh)
    const shapes = new Map();
    const shapeFor = grip => {
        const key = grip.s + ',' + grip.t;
        if (shapes.has(key)) return shapes.get(key);
        // bend: curvature 1 across the sheet, less at the spine and past the hand,
        // integrated twice out from the grip (no value, no slope there)
        const kappa = s => (1 - PAPER.spine * (1 - smooth01(clamp(s / 0.25, 0, 1))))
            * (1 - (1 - PAPER.past) * smooth01(clamp((s - grip.s) / 0.08 + 0.5, 0, 1)));
        const M = 1280, val = new Float64Array(M + 1), slope = new Float64Array(M + 1), kg = Math.round(grip.s * M);
        for (let k = kg + 1; k <= M; k++) { slope[k] = slope[k - 1] + kappa((k - 0.5) / M) / M; val[k] = val[k - 1] + (slope[k] + slope[k - 1]) / 2 / M; }
        for (let k = kg - 1; k >= 0; k--) { slope[k] = slope[k + 1] - kappa((k + 0.5) / M) / M; val[k] = val[k + 1] - (slope[k] + slope[k + 1]) / 2 / M; }
        const top = val[0];
        const B = new Float32Array(NC + 1), Bs = new Float32Array(NC + 1);
        for (let j = 0; j <= NC; j++) { const k = Math.round(j / NC * M); B[j] = val[k] / top; Bs[j] = slope[k] / top / MAG.w; }
        const tn = Math.max(grip.s, 1 - grip.s) * Math.max(grip.t, 1 - grip.t);
        const sh = { B, Bs, tn, jg: Math.round(grip.s * NC), ig: Math.round(grip.t * NR), grip };
        shapes.set(key, sh);
        return sh;
    };

    const hump = (t, a, b) => {                              // 0 at both ends with no speed or acceleration, 1 at its peak
        const m = a / (a + b);
        return t <= 0 || t >= 1 ? 0 : (t ** a * (1 - t) ** b) / (m ** a * (1 - m) ** b);
    };
    const P5 = t => t * t * t * (t * (t * 6 - 15) + 10);      // eased with no jump in speed or acceleration
    // a point of the copy (lu, lv: from its bottom centre, in its plane) in the stage, at a pose
    const stagePoint = (p, lu, lv, out, o) => {
        if (p.rz) {                                           // the hand's side up, about the spine's foot
            const r = p.rz * RAD, c = Math.cos(r), sn = Math.sin(r), x = lu + MAG.w / 2;
            lu = -MAG.w / 2 + x * c - lv * sn; lv = x * sn + lv * c;
        }
        const z0 = P - P / p.f, x0 = p.Sx / p.f, y0 = OY + (p.Sy - OY) / p.f;
        const cy = Math.cos(p.ry * RAD), sy = Math.sin(p.ry * RAD), cx = Math.cos(p.rx * RAD), sx = Math.sin(p.rx * RAD);
        const y1 = lv * cx - MAG.t * sx, z1 = lv * sx + MAG.t * cx;
        out[o] = x0 + lu * cy + z1 * sy; out[o + 1] = y0 + y1; out[o + 2] = z0 - lu * sy + z1 * cy;
    };
    // the load on the paper at time tau (ms) of a flight: targets for each mode
    const SAMPLE = new Float64Array(9 * 4), LOAD = new Float64Array(4);
    const loadAt = (soft, tau, out) => {
        const path = soft.path;
        if (!path) { out.fill(0); return; }
        const grip = path.grip, d = 6, ht = d / 1000;
        const pts = [[grip.s, grip.t], [0, 0], [0, 1]];       // the hand, the far top corner, the far bottom corner
        const poses = [path.at(clamp((tau - d) / path.ms, 0, 1)), path.at(clamp(tau / path.ms, 0, 1)), path.at(clamp((tau + d) / path.ms, 0, 1))];
        poses.forEach((p, n) => pts.forEach(([s, t], k) =>
            stagePoint(p, -MAG.w / 2 + s * MAG.w, -MAG.h + t * MAG.h, SAMPLE, (k * 3 + n) * 3)));
        const p = poses[1], air = path.air(clamp(tau / path.ms, 0, 1)), G = PAPER.g * air;
        const cy = Math.cos(p.ry * RAD), sy = Math.sin(p.ry * RAD), cx = Math.cos(p.rx * RAD), sx = Math.sin(p.rx * RAD);
        const nx = cx * sy, ny = -sx, nz = cx * cy;           // the cover's normal, toward its front
        const yx = sx * sy, yy = cx, yz = sx * cy;            // down the cover
        for (let k = 0; k < 3; k++) {
            const acc = i => (SAMPLE[(k * 3 + 2) * 3 + i] - 2 * SAMPLE[(k * 3 + 1) * 3 + i] + SAMPLE[(k * 3) * 3 + i]) / (ht * ht)
                + PAPER.drag * (SAMPLE[(k * 3 + 2) * 3 + i] - SAMPLE[(k * 3) * 3 + i]) / (2 * ht);   // and the air's drag
            const ax = acc(0), ay = acc(1), az = acc(2);
            LOAD[k] = nx * -ax + ny * (G - ay) + nz * -az;    // n · (gravity - acceleration)
            if (k === 0) LOAD[3] = yx * -ax + yy * (G - ay) + yz * -az;   // and down the cover, at the hand
        }
        const LG = LOAD[0], LT = LOAD[1], LB = LOAD[2], mean = (LT + LB) / 2;
        out[0] = PAPER.bend.k * mean;
        out[1] = PAPER.twist.k * ((LT - LB) / 2 + PAPER.twist.lead * mean);   // the hand below the middle: the top lags more
        out[2] = air * (PAPER.sag.k * ny * PAPER.g - PAPER.sag.buckle * Math.max(0, LOAD[3]) / PAPER.g);
        out[3] = PAPER.cover.k * LG;
    };
    const TARGET = new Float64Array(4);
    const softAdvance = (a, now) => {
        const s = a.soft;
        if (!s.on) return;
        let t = Math.max(s.last, now - 100);
        while (t < now - 1e-6) {
            const h = Math.min(2, now - t); t += h;
            loadAt(s, s.path ? t - s.path.t0 : 0, TARGET);
            const dt = h / 1000;
            for (let i = 0; i < 4; i++) {
                const m = MODES[i];
                s.v[i] += (m.w * m.w * (TARGET[i] - s.q[i]) - 2 * m.z * m.w * s.v[i]) * dt;
                s.q[i] += s.v[i] * dt;
            }
        }
        s.last = now;
        const over = !s.path || now - s.path.t0 > s.path.ms + 30;
        if (over && s.q.every(x => Math.abs(x) < 0.004) && s.v.every(x => Math.abs(x) < 0.08)) {
            s.on = false; s.path = null; s.q.fill(0); s.v.fill(0);
        }
    };
    const startSoft = (a, path) => {                          // a new flight: the paper keeps whatever it was doing
        const s = a.soft;
        if (!s.on) s.last = path.t0;
        s.on = true; s.path = path;
    };
    const resetSoft = a => { const s = a.soft; s.on = false; s.path = null; s.q.fill(0); s.v.fill(0); };
    // the cover only lifts off the pages, never into them: eased in from 0,
    // and held to about 3° by the pages it is bound to (~1.3% of the width)
    const coverLift = q => (q > 0 ? 3 * Math.tanh((q * q) / (q + 0.5) / 3) : 0);

    // The cover, two ways. At rest, drawn out and held, it is the printed face
    // in the page (.whole in collection.css): one continuous texture, sharp,
    // no seams. While the board bends (settling, lifting, turning) that face
    // is hidden and the cover is drawn by WebGL instead, as one continuous
    // mesh with the print as one texture: no strips, so no seams, and its
    // light changes smoothly with the paper's angle. In flight (.solid) the
    // whole copy is drawn so: cover, pages, edges, spine and back are offsets
    // of one surface along its normal, so they bend together and stay joined.
    // The mesh is placed with exactly this scene's camera (toLocal, the
    // stage's perspective, pan and scale, .lift's live transform), so the
    // hand-over is in place. Without WebGL the copy flies rigid and the cover
    // turns rigidly about the spine.
    const SUN = [-0.36, -0.12, 0.92];   // the light in the cover's terms: from the left, a little above, in front
    const paperGL = (() => {
        const canvas = document.createElement('canvas');
        canvas.className = 'paper';
        const g = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true });
        if (!g) return null;
        document.body.appendChild(canvas);
        const deriv = !!g.getExtension('OES_standard_derivatives');
        const shader = (type, src) => { const sh = g.createShader(type); g.shaderSource(sh, src); g.compileShader(sh); return sh; };
        const program = fs => {
            const pr = g.createProgram();
            g.attachShader(pr, shader(g.VERTEX_SHADER, `attribute vec4 p; attribute vec2 uv; attribute vec3 lit;
                varying vec2 vUv; varying vec3 vLit; void main() { gl_Position = p; vUv = uv; vLit = lit; }`));
            g.attachShader(pr, shader(g.FRAGMENT_SHADER, (fs.includes('fwidth') ? '#extension GL_OES_standard_derivatives : enable\n' : '') +
                'precision highp float; varying vec2 vUv; varying vec3 vLit;' + fs));
            g.linkProgram(pr);
            const u = {}; ['face', 'even', 'mixEven', 'glint', 'kind', 'colour', 'depth', 'lip'].forEach(n => { u[n] = g.getUniformLocation(pr, n); });
            return { pr, u, a: { p: g.getAttribLocation(pr, 'p'), uv: g.getAttribLocation(pr, 'uv'), lit: g.getAttribLocation(pr, 'lit') } };
        };
        // the shade turned from the sun (#1D1812) and the sheen turned toward it (#FFFDF8)
        const LIGHT = 'vec3 light(vec3 c) { c = mix(c, vec3(0.114, 0.094, 0.071), vLit.x); return mix(c, vec3(1.0, 0.992, 0.973), vLit.y); }';
        // the print: as the shelf's light falls on it (--face), fading to the even
        // light in your hands (--even, as .x3's opacity is now), and the glint
        // sweeping off it (as .wf::after is now: 115deg, 250% wide, at glint.x)
        const front = program(LIGHT + `uniform sampler2D face; uniform sampler2D even; uniform float mixEven; uniform vec2 glint;
            void main() {
                vec3 c = mix(texture2D(face, vUv).rgb, texture2D(even, vUv).rgb, mixEven);
                vec2 q = vec2(vUv.x, vUv.y * 1.3);
                float L = 2.5 * 0.9063 + 1.3 * 0.4226;
                float g = dot(q - vec2(1.25 - 1.5 * glint.x, 0.65), vec2(0.9063, 0.4226)) / L + 0.5;
                float a = 0.55 * glint.y * (g < 0.48 ? clamp((g - 0.30) / 0.18, 0.0, 1.0) : clamp((0.62 - g) / 0.14, 0.0, 1.0));
                c = mix(c, vec3(1.0, 0.988, 0.961), a);
                gl_FragColor = vec4(light(c), 1.0); }`);
        // the inside of the cover (--inside), darker at the spine, shaded by its angle
        const under = program(`uniform vec3 colour; void main() {
            vec3 c = colour;
            c *= 1.0 - 0.25 * clamp(1.0 - vUv.x / 0.14, 0.0, 1.0);
            c = mix(c, vec3(0.114, 0.094, 0.071), vLit.z);
            gl_FragColor = vec4(c, 1.0); }`);
        // the rest of the copy, as collection.css draws it: the page block's
        // edges (fine layers, darker at the boards: .edge::before), the spine
        // (.lift::after), the back (.back), the first page under the cover
        // (--tone, shaded at the spine and where the cover's edge lifts: .lip)
        const STRIPE = deriv
            ? `float F(float x) { return floor(x / 0.42) * 0.28 + min(mod(x, 0.42), 0.28); }
               float light01(float x) { float h = max(fwidth(x), 1e-4) * 0.5; return (F(x + h) - F(x - h)) / (2.0 * h); }`
            : 'float light01(float x) { return 0.6667; }';
        const rest = program(LIGHT + STRIPE + `uniform float kind; uniform vec3 colour; uniform float depth; uniform float lip;
            void main() {
                vec3 c;
                if (kind < 0.5) {                                  // edges: g 0 to 1 along the gradient, layers every 0.14 vh
                    float g = vUv.x;
                    c = mix(vec3(0.722, 0.678, 0.620), vec3(0.937, 0.910, 0.859), light01(g * depth * 3.0));
                    c = mix(c, vec3(0.412, 0.373, 0.329), clamp(1.0 - g / 0.14, 0.0, 1.0));
                    c = mix(c, vec3(0.525, 0.475, 0.420), clamp((g - 0.82) / 0.18, 0.0, 1.0));
                } else if (kind < 1.5) {                           // the spine
                    float g = vUv.x;
                    c = g < 0.32 ? mix(vec3(0.663, 0.620, 0.557), vec3(0.961, 0.941, 0.910), g / 0.32)
                      : g < 0.8 ? mix(vec3(0.961, 0.941, 0.910), vec3(0.824, 0.780, 0.722), (g - 0.32) / 0.48)
                      : mix(vec3(0.824, 0.780, 0.722), vec3(0.573, 0.529, 0.471), (g - 0.8) / 0.2);
                } else if (kind < 2.5) {                           // the back
                    c = colour;
                } else if (kind > 3.5) {                           // a leaf's back, riffled past: plain paper
                    c = colour * (1.0 - 0.3 * clamp(1.0 - vUv.x / 0.12, 0.0, 1.0));
                    c = mix(c, vec3(0.114, 0.094, 0.071), vLit.z);
                    gl_FragColor = vec4(c, 1.0); return;
                } else {                                           // the first page
                    c = colour * (1.0 - 0.3 * clamp(1.0 - vUv.x / 0.12, 0.0, 1.0));
                    float r = clamp((1.0 - vUv.x) / 0.22, 0.0, 1.0);
                    float s = r < 0.45 ? mix(0.32, 0.08, r / 0.45) : mix(0.08, 0.0, (r - 0.45) / 0.55);
                    c = mix(c, vec3(0.114, 0.094, 0.071), s * lip);
                }
                gl_FragColor = vec4(light(c), 1.0); }`);

        // vertices: the cover, back and first page are grids; the four edges strips
        const R = { cover: 0, back: NV, page: 2 * NV, fore: 3 * NV, spine: 3 * NV + 2 * (NR + 1),
            top: 3 * NV + 4 * (NR + 1), bottom: 3 * NV + 4 * (NR + 1) + 2 * (NC + 1) };
        const TOTAL = R.bottom + 2 * (NC + 1);
        const pos = new Float32Array(TOTAL * 4), lit = new Float32Array(TOTAL * 3), uv = new Float32Array(TOTAL * 2);
        const idx = [];
        const grid = base => {
            const start = idx.length;
            for (let i = 0; i <= NR; i++) for (let j = 0; j <= NC; j++) uv.set([j / NC, i / NR], (base + i * (NC + 1) + j) * 2);
            for (let i = 0; i < NR; i++) for (let j = 0; j < NC; j++) {
                const q = base + i * (NC + 1) + j, b = q + 1, c = q + NC + 1, d = c + 1;
                idx.push(q, b, c, c, b, d);
            }
            return [start, idx.length - start];
        };
        // a strip of n+1 pairs (front of the block, back of the block); g01: uv.x at front and back
        const strip = (base, n, gFront, gBack) => {
            const start = idx.length;
            for (let k = 0; k <= n; k++) { uv.set([gFront, k / n], (base + k * 2) * 2); uv.set([gBack, k / n], (base + k * 2 + 1) * 2); }
            for (let k = 0; k < n; k++) { const q = base + k * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
            return [start, idx.length - start];
        };
        const D = {
            cover: grid(R.cover), back: grid(R.back), page: grid(R.page),
            fore: strip(R.fore, NR, 1, 0), spine: strip(R.spine, NR, 0, 1),     // as the CSS gradients run
            top: strip(R.top, NC, 1, 0), bottom: strip(R.bottom, NC, 0, 1),
        };
        const bPos = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, bPos); g.bufferData(g.ARRAY_BUFFER, pos, g.DYNAMIC_DRAW);
        const bLit = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, bLit); g.bufferData(g.ARRAY_BUFFER, lit, g.DYNAMIC_DRAW);
        const bUv = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, bUv); g.bufferData(g.ARRAY_BUFFER, uv, g.STATIC_DRAW);
        const bIdx = g.createBuffer(); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, bIdx);
        g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), g.STATIC_DRAW);
        const aniso = g.getExtension('EXT_texture_filter_anisotropic');
        const textures = new Map();

        // the print, on power-of-two canvases so it can be mipmapped and stay
        // sharp as it shrinks: --face (as the shelf's light falls on it, over
        // #E9E5DE, blended as --blend says) and --even (in your hands)
        const upload = (draw, n = 2048) => {
            const c = document.createElement('canvas'); c.width = c.height = n;
            draw(c.getContext('2d'), n);
            const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
            g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, c);
            g.generateMipmap(g.TEXTURE_2D);
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR);
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
            g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
            if (aniso) g.texParameterf(g.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, g.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
            return t;
        };
        const urls = v => [...v.matchAll(/url\(["']?([^"')]+)["']?\)/g)]
            .map(m => new URL(m[1].replace(/\\(.)/g, '$1'), new URL('collection/', location.href)).href);   // WebKit gives them CSS-escaped
        const load = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
        const textureFor = a => {
            const vol = a.dataset.vol;
            if (textures.has(vol)) return textures.get(vol);
            const entry = { face: null, even: null };
            textures.set(vol, entry);
            const cs = getComputedStyle(a);
            const even = cs.getPropertyValue('--even').trim(), face = cs.getPropertyValue('--face').trim();
            const multiply = cs.getPropertyValue('--blend').trim() === 'multiply';
            Promise.all([Promise.all(urls(even).map(load)), Promise.all(urls(face).map(load))]).then(([ev, fa]) => {
                entry.even = upload((x, n) => {
                    if (ev.length && ev[0]) { x.drawImage(ev[0], 0, 0, n, n); return; }
                    const hex = even.match(/#[0-9a-f]{6}/gi) || ['#F1EEE8', '#E6E1D9'];
                    const gr = x.createLinearGradient(n * 0.413, 0, n * 0.587, n);   // 170deg: from the top, a little to the left
                    gr.addColorStop(0, hex[0]); gr.addColorStop(1, hex[1] || hex[0]);
                    x.fillStyle = gr; x.fillRect(0, 0, n, n);
                });
                entry.face = upload((x, n) => {
                    x.fillStyle = '#E9E5DE'; x.fillRect(0, 0, n, n);
                    if (multiply) x.globalCompositeOperation = 'multiply';
                    fa.slice().reverse().forEach(img => img && x.drawImage(img, 0, 0, n, n));   // the last layer is the lowest
                });
            });
            return entry;
        };

        // the pages riffled past: 'print:<tone hex>' is a leaf of plain setting,
        // type too small to read in a blur of leaves (the volume's page is kept
        // for the last, under them all); anything else is a picture to load
        const leaves = new Map();
        const leafTexture = src => {
            if (!src || src.startsWith('undefined')) return null;
            if (!leaves.has(src)) {
                const entry = { tex: null };
                leaves.set(src, entry);
                if (src.startsWith('print:')) entry.tex = upload((x, n) => printLeaf(x, n, src.slice(6)), 1024);   // seen only in a blur
                else load(src).then(img => { if (img) entry.tex = upload((x, n) => x.drawImage(img, 0, 0, n, n)); });
            }
            return leaves.get(src).tex;
        };
        // a page of plain setting: a head, columns of lines too small to read in a
        // blur of leaves; every third a picture block, every other three columns
        const printLeaf = (x, n, spec) => {
            const [hex, variant = '0'] = spec.split(':');
            const vn = +variant;
            const [r, gr, b] = (hex.match(/[0-9a-f]{2}/gi) || ['F5', 'F0', 'E8']).map(h => parseInt(h, 16));
            const dark = r + gr + b < 384;
            x.fillStyle = `rgb(${r} ${gr} ${b})`; x.fillRect(0, 0, n, n);
            const ink = dark ? 'rgb(232 228 220 / 0.34)' : 'rgb(40 36 32 / 0.3)';
            const solid = dark ? 'rgb(232 228 220 / 0.7)' : 'rgb(40 36 32 / 0.72)';
            let seed = 7 + vn * 131;
            const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
            const cols = vn % 2 ? 3 : 2, m = n * 0.09, gut = n * 0.045;
            const colW = (n - 2 * m - gut * (cols - 1)) / cols, line = n * 0.0135;
            x.fillStyle = solid;
            x.fillRect(m, m, n * (0.3 + 0.2 * rnd()), n * 0.045);                   // a head
            if (rnd() < 0.6) x.fillRect(m, m + n * 0.06, n * (0.2 + 0.15 * rnd()), n * 0.045);
            let top = m + n * 0.16;
            if (vn % 3 === 2) {                                                       // a picture
                x.fillStyle = dark ? 'rgb(232 228 220 / 0.14)' : 'rgb(40 36 32 / 0.12)';
                x.fillRect(m, top, n - 2 * m, n * 0.3); top += n * 0.33;
            }
            x.fillStyle = ink;
            for (let c = 0; c < cols; c++) {
                const x0 = m + c * (colW + gut);
                for (let y = top; y < n - m; y += line * 1.75) {
                    if (rnd() < 0.07) { y += line * 1.2; continue; }                     // a paragraph break
                    x.fillRect(x0, y, colW * (rnd() < 0.12 ? 0.35 + 0.5 * rnd() : 1), line);
                }
            }
        };

        const size = () => {
            const d = Math.min(2, devicePixelRatio || 1);
            canvas.width = Math.round(innerWidth * d); canvas.height = Math.round(innerHeight * d);
        };
        size(); addEventListener('resize', size);
        let shown = false;
        const clear = () => {
            if (!shown) return;
            g.viewport(0, 0, canvas.width, canvas.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
            shown = false;
        };

        // the sheet now, in the copy's own frame (vh, origin its bottom centre,
        // z out of the cover; the block from z 0 back to -depth): its middle
        // surface B, its normal N, and the cover lying on it
        const W = MAG.w, H = MAG.h;
        const u0 = new Float32Array(NC + 1).map((_, j) => -W / 2 + j / NC * W);
        const v0 = new Float32Array(NR + 1).map((_, i) => -H + i / NR * H);
        const w = new Float32Array(NV), wu = new Float32Array(NV), wv = new Float32Array(NV);
        const cu = new Float32Array(NV), cv = new Float32Array(NV);
        const B = new Float32Array(NV * 3), N = new Float32Array(NV * 3), CV = new Float32Array(NV * 3), PL = new Float32Array(3);
        const ucol = new Float32Array(NC + 1), zcol = new Float32Array(NC + 1);
        let depth = 0.82;

        const sheet = (sh, q) => {
            const { B: bS, Bs, tn, jg, ig, grip } = sh;
            for (let i = 0; i <= NR; i++) {
                const t = i / NR, dt = t - grip.t, sagT = 0.25 + 0.75 * t;
                for (let j = 0; j <= NC; j++) {
                    const k = i * (NC + 1) + j, ds = j / NC - grip.s;
                    w[k] = q[0] * bS[j] + q[1] * ds * dt / tn + q[2] * bS[j] * sagT;
                    wu[k] = q[0] * Bs[j] + q[1] * dt / tn / W + q[2] * Bs[j] * sagT;
                    wv[k] = q[1] * ds / tn / H + q[2] * bS[j] * 0.75 / H;
                }
            }
            // keep the paper's length: what it rises out of the plane it gives up
            // toward the hand, along rows and down columns (to first order)
            const du = W / NC, dvv = H / NR;
            for (let i = 0; i <= NR; i++) {
                const r = i * (NC + 1);
                cu[r + jg] = 0;
                for (let j = jg + 1; j <= NC; j++) { const m = (wu[r + j] + wu[r + j - 1]) / 2; cu[r + j] = cu[r + j - 1] - 0.5 * m * m * du; }
                for (let j = jg - 1; j >= 0; j--) { const m = (wu[r + j] + wu[r + j + 1]) / 2; cu[r + j] = cu[r + j + 1] + 0.5 * m * m * du; }
            }
            for (let j = 0; j <= NC; j++) {
                cv[ig * (NC + 1) + j] = 0;
                for (let i = ig + 1; i <= NR; i++) { const k = i * (NC + 1) + j, m = (wv[k] + wv[k - NC - 1]) / 2; cv[k] = cv[k - NC - 1] - 0.5 * m * m * dvv; }
                for (let i = ig - 1; i >= 0; i--) { const k = i * (NC + 1) + j, m = (wv[k] + wv[k + NC + 1]) / 2; cv[k] = cv[k + NC + 1] + 0.5 * m * m * dvv; }
            }
            const zm = -depth / 2;
            for (let i = 0; i <= NR; i++) for (let j = 0; j <= NC; j++) {
                const k = i * (NC + 1) + j, l = Math.hypot(wu[k], wv[k], 1);
                B[k * 3] = u0[j] + cu[k]; B[k * 3 + 1] = v0[i] + cv[k]; B[k * 3 + 2] = zm + w[k];
                N[k * 3] = -wu[k] / l; N[k * 3 + 1] = -wv[k] / l; N[k * 3 + 2] = 1 / l;
            }
        };
        // a layer of the block at z (0 the cover, -depth the back): B + (z - zm) N
        const layer = (k, z, out, o) => {
            const e = z + depth / 2;
            out[o] = B[k * 3] + e * N[k * 3]; out[o + 1] = B[k * 3 + 1] + e * N[k * 3 + 1]; out[o + 2] = B[k * 3 + 2] + e * N[k * 3 + 2];
        };

        // the copy's frame in the stage, as toLocal and .lift place it, and the projection
        let F = null;
        const frame = a => {
            const p = a.pose, pxvh = innerHeight / 100;
            const ct = getComputedStyle(a.lift).transform;
            const m = ct && ct !== 'none' ? new DOMMatrix(ct) : null;
            const r = (p.rz || 0) * RAD;
            F = {
                z0: P - P / p.f, x0: p.Sx / p.f, y0: OY + (p.Sy - OY) / p.f,
                cy: Math.cos(p.ry * RAD), sy: Math.sin(p.ry * RAD), cx: Math.cos(p.rx * RAD), sx: Math.sin(p.rx * RAD),
                cr: Math.cos(r), sr: Math.sin(r), rz: !!p.rz,
                m: m && [m.m11, m.m12, m.m13, m.m21, m.m22, m.m23, m.m31, m.m32, m.m33, m.m41, m.m42, m.m43], pxvh,
                ax: pxvh / (innerWidth / 2),
            };
        };
        const project = (lx, ly, lz, vtx) => {
            if (F.m) {                                         // .lift's transform, in px, about the copy's centre
                const M = F.m, x = lx * F.pxvh, y = (ly + MAG.h / 2) * F.pxvh, z = lz * F.pxvh;
                lx = (M[0] * x + M[3] * y + M[6] * z + M[9]) / F.pxvh;
                ly = (M[1] * x + M[4] * y + M[7] * z + M[10]) / F.pxvh - MAG.h / 2;
                lz = (M[2] * x + M[5] * y + M[8] * z + M[11]) / F.pxvh;
            }
            if (F.rz) {                                        // the hand's side up, about the spine's foot
                const x = lx + MAG.w / 2;
                lx = -MAG.w / 2 + x * F.cr - ly * F.sr; ly = x * F.sr + ly * F.cr;
            }
            lz += MAG.t;
            const y1 = ly * F.cx - lz * F.sx, z1 = ly * F.sx + lz * F.cx;
            const X = F.x0 + lx * F.cy + z1 * F.sy, Y = F.y0 + y1, Z = F.z0 - lx * F.sy + z1 * F.cy;
            const ww = (P - Z) / P;                             // the stage's perspective
            pos[vtx * 4] = (dx * ww + k * X) * F.ax; pos[vtx * 4 + 1] = -(k * OY * ww + k * (Y - OY)) / 50;
            pos[vtx * 4 + 2] = -Z / 400 * ww; pos[vtx * 4 + 3] = ww;
        };
        // the light on a vertex: its normal against the sun, less the light it has flat
        const shade = (vtx, nx, ny, nz, rx, ry, rzz) => {
            const l = nx * SUN[0] + ny * SUN[1] + nz * SUN[2] - (rx * SUN[0] + ry * SUN[1] + rzz * SUN[2]);
            lit[vtx * 3] = clamp(-l * 2.2, 0, 0.5); lit[vtx * 3 + 1] = clamp(l * 1.2, 0, 0.12);   // matte: more shade than sheen
        };
        const TMP = new Float32Array(6);
        // a grid's normals from its points (pts: NV*3), by central differences
        const gridNormal = (pts, k, i, j, out) => {
            const kl = i * (NC + 1) + Math.max(0, j - 1), kr = i * (NC + 1) + Math.min(NC, j + 1);
            const ku = Math.max(0, i - 1) * (NC + 1) + j, kd = Math.min(NR, i + 1) * (NC + 1) + j;
            const ax = pts[kr * 3] - pts[kl * 3], ay = pts[kr * 3 + 1] - pts[kl * 3 + 1], az = pts[kr * 3 + 2] - pts[kl * 3 + 2];
            const bx = pts[kd * 3] - pts[ku * 3], by = pts[kd * 3 + 1] - pts[ku * 3 + 1], bz = pts[kd * 3 + 2] - pts[ku * 3 + 2];
            let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
            const l = Math.hypot(nx, ny, nz) || 1;
            out[0] = nx / l; out[1] = ny / l; out[2] = nz / l;
        };

        // the copy a, at its pose: its sheet shaped by a.soft, its cover bent by
        // a.def and lifted off the pages by lift (degrees); solid: all of it
        const draw = (a, solid, coverUp) => {
            const tx = textureFor(a), p = a.pose, d = a.def;
            if (!tx.face || !tx.even || !p) return false;
            depth = parseFloat(getComputedStyle(a.lift).getPropertyValue('--depth')) || MAG.t;
            const sh = shapeFor(PAPER.grip[VOLS[+a.dataset.vol].wall]);
            sheet(sh, a.soft.q);
            frame(a);
            // the cover across, as the hinge has it: the turn, the outer part
            // trailing it, the free edge lifted (by the hand's curl and the air)
            const curl = d.curl + coverUp;
            let uu = -W / 2, zc = 0;
            for (let j = 0; j <= NC; j++) {
                if (j > 0) {
                    const xm = (j - 0.5) / NC, pm = (d.th - d.bend / 2 + d.bend * xm - curl * xm * xm * xm) * RAD;
                    uu += Math.cos(pm) * W / NC; zc -= Math.sin(pm) * W / NC;
                }
                ucol[j] = uu - u0[j]; zcol[j] = zc;
            }
            // the cover: on the sheet at z 0, moved along it and off it as the hinge says
            for (let i = 0; i <= NR; i++) for (let j = 0; j <= NC; j++) {
                const k = i * (NC + 1) + j;
                layer(k, 0, CV, k * 3);
                const tl = Math.hypot(1, wu[k]), tux = 1 / tl, tuz = wu[k] / tl;
                CV[k * 3] += ucol[j] * tux + zcol[j] * N[k * 3];
                CV[k * 3 + 1] += zcol[j] * N[k * 3 + 1];
                CV[k * 3 + 2] += ucol[j] * tuz + zcol[j] * N[k * 3 + 2];
            }
            for (let i = 0; i <= NR; i++) for (let j = 0; j <= NC; j++) {
                const k = i * (NC + 1) + j, vtx = R.cover + k;
                project(CV[k * 3], CV[k * 3 + 1], CV[k * 3 + 2], vtx);
                gridNormal(CV, k, i, j, TMP);
                shade(vtx, TMP[0], TMP[1], TMP[2], 0, 0, 1);
                // the cover's inside: darker the more its print faces the sun
                lit[vtx * 3 + 2] = clamp((SUN[2] + TMP[0] * SUN[0] + TMP[2] * SUN[2]) * 0.55, 0, 0.5);
            }
            let n = NV;
            if (solid) {
                for (let k = 0; k < NV; k++) {
                    const i = (k / (NC + 1)) | 0, j = k - i * (NC + 1);
                    layer(k, -depth, TMP, 0); project(TMP[0], TMP[1], TMP[2], R.back + k);
                    shade(R.back + k, -N[k * 3], -N[k * 3 + 1], -N[k * 3 + 2], 0, 0, -1);
                    layer(k, -0.03, TMP, 0); project(TMP[0], TMP[1], TMP[2], R.page + k);
                    shade(R.page + k, N[k * 3], N[k * 3 + 1], N[k * 3 + 2], 0, 0, 1);
                    void i; void j;
                }
                // the edges: the block from the cover (z 0) back to the back (-depth),
                // facing out along the sheet, at the free edge, the spine, top, bottom
                const edge = (base, count, kOf, sign, along, rest) => {
                    for (let e = 0; e <= count; e++) {
                        const kk = kOf(e);
                        const k2 = along === 'u' ? kk + (sign > 0 ? -1 : 1) : kk + (sign > 0 ? -(NC + 1) : NC + 1);
                        let tx_ = (B[kk * 3] - B[k2 * 3]), ty = (B[kk * 3 + 1] - B[k2 * 3 + 1]), tz = (B[kk * 3 + 2] - B[k2 * 3 + 2]);
                        const l = Math.hypot(tx_, ty, tz) || 1; tx_ /= l; ty /= l; tz /= l;
                        layer(kk, 0, TMP, 0); project(TMP[0], TMP[1], TMP[2], base + e * 2);
                        layer(kk, -depth, TMP, 0); project(TMP[0], TMP[1], TMP[2], base + e * 2 + 1);
                        shade(base + e * 2, tx_, ty, tz, rest[0], rest[1], rest[2]);
                        shade(base + e * 2 + 1, tx_, ty, tz, rest[0], rest[1], rest[2]);
                    }
                };
                edge(R.fore, NR, e => e * (NC + 1) + NC, 1, 'u', [1, 0, 0]);
                edge(R.spine, NR, e => e * (NC + 1), -1, 'u', [-1, 0, 0]);
                edge(R.top, NC, e => e, -1, 'v', [0, -1, 0]);
                edge(R.bottom, NC, e => NR * (NC + 1) + e, 1, 'v', [0, 1, 0]);
                n = TOTAL;
            }
            g.viewport(0, 0, canvas.width, canvas.height);
            g.clearColor(0, 0, 0, 0); g.clearDepth(1); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
            g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL);
            g.bindBuffer(g.ARRAY_BUFFER, bPos); g.bufferSubData(g.ARRAY_BUFFER, 0, pos.subarray(0, n * 4));
            g.bindBuffer(g.ARRAY_BUFFER, bLit); g.bufferSubData(g.ARRAY_BUFFER, 0, lit.subarray(0, n * 3));
            g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, bIdx);
            const use = pr => {
                g.useProgram(pr.pr);
                [['p', bPos, 4], ['uv', bUv, 2], ['lit', bLit, 3]].forEach(([nm, b, c]) => {
                    const l = pr.a[nm]; if (l < 0) return;
                    g.bindBuffer(g.ARRAY_BUFFER, b); g.enableVertexAttribArray(l); g.vertexAttribPointer(l, c, g.FLOAT, false, 0, 0);
                });
                return pr.u;
            };
            const run = ([start, count]) => g.drawElements(g.TRIANGLES, count, g.UNSIGNED_SHORT, start * 2);
            // the cover: its print facing out, its inside facing in
            g.enable(g.CULL_FACE); g.frontFace(g.CW);
            let u = use(front);
            g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tx.face);
            g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, tx.even);
            g.uniform1i(u.face, 0); g.uniform1i(u.even, 1);
            const after = getComputedStyle(a.wf, '::after');
            const gx = parseFloat(after.backgroundPositionX);
            g.uniform1f(u.mixEven, parseFloat(getComputedStyle(a.x3).opacity) || 0);
            g.uniform2f(u.glint, (isNaN(gx) ? 100 : gx) / 100, parseFloat(after.opacity) || 0);
            g.cullFace(g.BACK); run(D.cover);
            u = use(under);
            const ins = (getComputedStyle(a).getPropertyValue('--inside').match(/[0-9a-f]{2}/gi) || ['EC', 'E8', 'E1']).map(h => parseInt(h, 16) / 255);
            g.uniform3f(u.colour, ins[0], ins[1], ins[2]);
            g.cullFace(g.FRONT); run(D.cover);
            g.disable(g.CULL_FACE);
            if (solid) {
                u = use(rest);
                g.uniform1f(u.depth, depth);
                g.uniform1f(u.kind, 0); run(D.fore); run(D.top); run(D.bottom);
                g.uniform1f(u.kind, 1); run(D.spine);
                g.uniform1f(u.kind, 2); g.uniform3f(u.colour, 0.886, 0.867, 0.835); run(D.back);
                const tone = (getComputedStyle(a).getPropertyValue('--tone').match(/[0-9a-f]{2}/gi) || ['F5', 'F0', 'E8']).map(h => parseInt(h, 16) / 255);
                g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1, 2);
                g.uniform1f(u.kind, 3); g.uniform3f(u.colour, tone[0], tone[1], tone[2]); g.uniform1f(u.lip, clamp(curl / 3, 0, 1)); run(D.page);
                g.disable(g.POLYGON_OFFSET_FILL);
            }
            // the leaves under the cover, riffled past as it opens (a.leaves: each
            // hinged at the spine like the cover, a hair under the one before)
            // and the page they open at, under them all: drawn here too, from its
            // full-size print, so it stays sharp as the eye goes into it
            const lt = !solid && a.leaves && leafTexture(`${a.leafArt}:0`), pt = lt && leafTexture(a.landArt);
            if (lt && pt) {
                const tone = (getComputedStyle(a).getPropertyValue('--tone').match(/[0-9a-f]{2}/gi) || ['F5', 'F0', 'E8']).map(h => parseInt(h, 16) / 255);
                const coverMag = a.def ? -a.def.th : 180;          // no leaf gets ahead of the cover
                [...a.leaves, { k: 0, A: 0, tex: pt, z: -0.03 }].forEach((L, n) => {
                    const z0 = L.z ?? -0.004 * (n + 1), cap = Math.max(0, coverMag - 4 - n);
                    for (let i = 0; i <= NR; i++) {
                        // the foot (i = NR, under the thumb) goes first, the head a little after;
                        // along the leaf the spine leads (es) and the free edge trails (ee)
                        const kr = clamp((L.k - 0.14 * (1 - i / NR)) / 0.86, 0, 1);
                        const es = P5(clamp(kr * 1.3, 0, 1)), ee = P5(clamp(kr * 1.3 - 0.3, 0, 1));
                        let lu = -W / 2, lz = z0;
                        for (let j = 0; j <= NC; j++) {
                            if (j > 0) {
                                const xm = (j - 0.5) / NC, pm = -Math.min(cap, L.A * (es + (ee - es) * Math.pow(xm, 1.5))) * RAD;
                                lu += Math.cos(pm) * W / NC; lz -= Math.sin(pm) * W / NC;
                            }
                            const k = i * (NC + 1) + j;
                            CV[k * 3] = lu; CV[k * 3 + 1] = v0[i]; CV[k * 3 + 2] = lz;
                        }
                    }
                    for (let i = 0; i <= NR; i++) for (let j = 0; j <= NC; j++) {
                        const k = i * (NC + 1) + j, vtx = R.page + k;
                        project(CV[k * 3], CV[k * 3 + 1], CV[k * 3 + 2], vtx);
                        gridNormal(CV, k, i, j, TMP);
                        shade(vtx, TMP[0], TMP[1], TMP[2], 0, 0, 1);
                        lit[vtx * 3 + 2] = clamp((SUN[2] + TMP[0] * SUN[0] + TMP[2] * SUN[2]) * 0.55, 0, 0.5);
                    }
                    g.bindBuffer(g.ARRAY_BUFFER, bPos); g.bufferSubData(g.ARRAY_BUFFER, R.page * 16, pos.subarray(R.page * 4, (R.page + NV) * 4));
                    g.bindBuffer(g.ARRAY_BUFFER, bLit); g.bufferSubData(g.ARRAY_BUFFER, R.page * 12, lit.subarray(R.page * 3, (R.page + NV) * 3));
                    g.enable(g.CULL_FACE);
                    u = use(front);
                    // both faces printed, each leaf its own setting (the back reads mirrored: a blur of lines)
                    const tx = L.tex || leafTexture(`${a.leafArt}:${L.variant}`) || lt;
                    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, tx);
                    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, tx);
                    g.uniform1i(u.face, 0); g.uniform1i(u.even, 1); g.uniform1f(u.mixEven, 0); g.uniform2f(u.glint, 1, 0);
                    g.cullFace(g.BACK); run(D.page);
                    if (!L.tex) {
                        const bx = leafTexture(`${a.leafArt}:${(L.variant + 3) % 6}`) || tx;
                        g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, bx);
                        g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, bx);
                    } else {
                        u = use(rest); g.uniform1f(u.kind, 4); g.uniform3f(u.colour, tone[0], tone[1], tone[2]);
                    }
                    g.cullFace(g.FRONT); run(D.page);
                    g.disable(g.CULL_FACE);
                });
            }
            g.disable(g.DEPTH_TEST);
            shown = true;
            return true;
        };
        return { draw, clear, prepare: a => { textureFor(a); if (a.leafArt) for (let n = 0; n < 6; n++) leafTexture(`${a.leafArt}:${n}`); leafTexture(a.landArt); } };
    })();

    const isFlat = d => Math.abs(d.th) + Math.abs(d.bend) + Math.abs(d.curl) < 0.02;
    // draw a copy as it is now: the page when flat and still; WebGL while the
    // paper moves (all of it, .solid, in flight; just the cover in your hands)
    const render = a => {
        const d = a.def;
        softAdvance(a, performance.now());
        const soft = a.soft.on, up = coverLift(a.soft.q[3]);
        a.lip.style.opacity = d.th > -2 ? clamp(d.curl / 13, 0, 1).toFixed(3) : '0';
        const solid = soft && !a.classList.contains('open');
        if (paperGL && (soft || !isFlat(d)) && paperGL.draw(a, solid, up)) {
            a.classList.add('gl'); a.classList.toggle('solid', solid); a.whole.style.transform = ''; return;
        }
        a.classList.remove('gl', 'solid');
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
        if (a.def && (!isFlat(a.def) || a.soft.on)) render(a);   // (the shelf stock has no cover of its own)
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
    const HINT = 1250;                                        // from its arrival: settled (~400 ms), then still ~800 ms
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
        paper.curl = Math.min(16, lift(t - HINT) + paper.near);
        setCover(paper.a, 0, 0, paper.curl < 0.02 ? 0 : paper.curl);   // and the paper settling from the flight
        if (t > HINT + 1600 && paper.near === 0 && paper.aim === 0 && !paper.a.soft.on) { paper.raf = 0; paper.curl = 0; return; }
        paper.raf = requestAnimationFrame(paperStep);
    };
    const wake = () => {
        if (paper.a && !paper.raf) { paper.last = performance.now(); paper.raf = requestAnimationFrame(paperStep); }
    };
    const startPaper = a => {
        if (!paperGL) return;                                 // without the mesh the cover does not bend
        Object.assign(paper, { a, t0: performance.now(), near: 0, aim: 0, curl: a.def.curl });
        wake();
    };
    const stopPaper = () => {                                 // what lift the edge had, for the turn
        if (paper.raf) cancelAnimationFrame(paper.raf);
        const c = paper.curl + (paper.a ? coverLift(paper.a.soft.q[3]) : 0);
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
        return { Sx: -dx / k, Sy: MAG.h * f / 2, f, ry: -17, rx: 5 };   // turned a little: its page edges show
    };

    // into the page: the open copy's inside page at the size it was printed,
    // its top at the top; the volume's real page carries on from there
    const divePose = () => {
        // the page printed at the window width nearest this one (DESK, every 60 px),
        // shown 1:1 so the real page lands on it; a phone's fills the width
        const art = size();
        const fe = (art === 'm' ? innerWidth : +art) / (k * innerHeight / 100) / MAG.w;
        // that is the nearness of the copy's face, MAG.t in front of its pose
        // point (toLocal): this close to the eye the difference is a few %
        const f = P / (P / fe + MAG.t);
        const x = -dx / k / fe, y = OY + (-50 / k + MAG.h * fe - OY) / fe;
        return { Sx: x * f, Sy: OY + (y - OY) * f, f, ry: 0, rx: 0 };
    };

    // what is printed inside each cover: the volume's page as it opens (the
    // way in) or once it is up (the way out); tools/collection-bake/pages.js
    // a desktop page printed at these window widths (tools/collection-bake/pages.js):
    // the nearest one laid out like this window, between the same two of the
    // volumes' breakpoints (VOL. 01: 900; VOL. 02: 760, 900, 1000, 1100)
    const DESK = [...Array.from({ length: 15 }, (_, i) => 740 + 60 * i), 1600], BREAKS = [760, 900, 1000, 1100];
    const band = w => BREAKS.filter(b => w > b).length;
    const size = () => {
        if (innerWidth < 700) return 'm';
        const same = DESK.filter(w => band(w) === band(innerWidth));
        return String(same.reduce((b, w) => (Math.abs(w - innerWidth) < Math.abs(b - innerWidth) ? w : b)));
    };
    const pageArt = (vol, state) => `url("/collection/pages/page-${vol}-${state}-${size()}.webp")`;
    // the page the copy opens at: VOL. 01's page printed in full (the page
    // then skips its develop: vol/01/arrive.js); VOL. 02's as its press run begins
    const firstPage = vol => pageArt(vol, vol === 0 ? 'full' : 'open');
    // a few leaves riffled past after the cover, fast, each turning with its
    // free edge trailing, one after another, as a thumb lets them go
    const riffle = a => new Promise(done => {
        // a thumb letting the pages go from the foot of the fore-edge: each leaf
        // turns from the spine first, its free edge trailing, then whipping over
        // (paperGL draws the curl from k); several are in the air at once
        const N = 7, START = 100, GAP = 36, MS = 270, t0 = performance.now();
        a.leaves = Array.from({ length: N }, (_, n) => ({ k: 0, A: 163 - n * 1.2, variant: n % 6 }));
        const step = () => {
            const t = performance.now() - t0;
            let left = false, air = false;
            a.leaves.forEach((L, n) => {
                const e = clamp((t - START - n * GAP) / MS, 0, 1);
                if (e < 1) left = true;
                if (e < 0.6) air = true;          // eased out, the last is over by then
                L.k = e;
            });
            if (!air) done();                     // the rest of the way it settles on its own
            if (left) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    });
    setTimeout(() => vols.forEach(a => ['open', 'full'].forEach(st => {
        new Image().src = `/collection/pages/page-${a.dataset.vol}-${st}-${size()}.webp`;
    })), 1200);

    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const lerp = (from, to, t) => from + (to - from) * t;
    const travel = (a, ms, poseAt) => new Promise(done => {
        const t0 = performance.now();
        const step = now => {
            const t = clamp((now - t0) / ms, 0, 1);
            place(a, poseAt(t));
            if (t < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
    });

    const fly = (a, from, to, ms) => travel(a, ms, t => {
        const e = ease(t);
        return {
            Sx: lerp(from.Sx, to.Sx, e), Sy: lerp(from.Sy, to.Sy, e),
            f: Math.exp(lerp(Math.log(from.f), Math.log(to.f), e)),
            ry: lerp(from.ry, to.ry, e), rx: lerp(from.rx, to.rx, e),
        };
    });

    // Off the shelf and into your hands (or back): one hand at the grip. The
    // hand's side comes up first (rz) while the far side stays by the shelf;
    // it lifts clear of the lip, comes toward you as it turns to face you,
    // and slows into the reading pose. Each part of the path starts and ends
    // with no jump in speed or acceleration (P5, hump), so the paper, which
    // feels the path's accelerations (PAPER), never gets a kick. The paper is
    // in the air (gravity on it) once it leaves the shelf, until the other
    // hand takes it. Taking: 780 ms; putting back: 760 ms, the same path back.
    const shelfFlight = (a, v, returning = false) => {
        const shelf = restPose(v), hand = handsPose();
        const ms = returning ? 760 : 780;
        const seg = (t, t0, t1) => P5(clamp((t - t0) / (t1 - t0), 0, 1));
        const at = elapsed => {
            const t = returning ? 1 - elapsed : elapsed;
            const rise = hump(t, 3, 5);                       // up off the ledge, early
            return {
                Sx: lerp(shelf.Sx, hand.Sx, seg(t, 0.12, 0.94)),
                Sy: lerp(shelf.Sy, hand.Sy, seg(t, 0.05, 0.92)) - 5.5 * rise,
                f: 1 / lerp(1 / shelf.f, 1 / hand.f, seg(t, 0.05, 0.92)),   // even in depth: fastest half way, as a hand moves
                ry: lerp(shelf.ry, hand.ry, seg(t, 0.15, 0.86)) - 4 * hump(t, 4, 3),
                rx: lerp(shelf.rx, hand.rx, seg(t, 0.02, 0.9)) + 5 * rise,
                rz: -2.4 * hump(t, 3, 7),                     // the hand's side first
            };
        };
        const air = elapsed => {
            const t = returning ? 1 - elapsed : elapsed;
            return seg(t, 0.04, 0.32) * (1 - seg(t, 0.7, 1));
        };
        if (paperGL) startSoft(a, { at, air, ms, t0: performance.now(), grip: PAPER.grip[v.wall] });
        // the room stays on it: the shelf's light (--face) until it is well
        // out of the shelf, fading to the even light in your hands as it comes
        // near; and where it stood, its shadow on the copy behind, opening out
        // and fading as it draws away (both by the path, not by the clock)
        const stock = document.querySelector(`.stock[data-vol="${a.dataset.vol}"]`);
        a.x3.style.transition = 'none';
        if (stock) stock.classList.add('cast');
        const look = elapsed => {
            const t = returning ? 1 - elapsed : elapsed;
            a.x3.style.opacity = seg(t, 0.22, 0.8).toFixed(3);
            if (stock) {
                const away = seg(t, 0, 0.55);
                stock.style.setProperty('--cast', (0.34 * (1 - away)).toFixed(3));
                stock.style.setProperty('--cast-x', (1.3 + 2.2 * away).toFixed(2) + 'vh');
                stock.style.setProperty('--cast-y', (1.8 + 3 * away).toFixed(2) + 'vh');
                stock.style.setProperty('--cast-blur', (0.9 + 2.2 * away).toFixed(2) + 'vh');
            }
        };
        return travel(a, ms, e => { look(e); return at(e); }).then(() => {
            a.x3.style.transition = a.x3.style.opacity = '';     // the class has the last word again
            if (stock) stock.classList.remove('cast');
        });
    };
    // the paper coming to rest after a flight, before the page takes over
    const settle = a => new Promise(done => {
        const t0 = performance.now();
        const step = now => {
            if (a.classList.contains('go')) { done(); return; }    // taken again: the flight carries the paper on
            render(a);
            if (a.soft.on && now - t0 < 900) requestAnimationFrame(step); else { if (a.soft.on) { resetSoft(a); render(a); } done(); }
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
    // what a copy in your hands carries for when it opens
    const inHand = a => {
        a.style.setProperty('--page', firstPage(+a.dataset.vol));   // under the cover, for when it lifts
        a.leafArt = `print:${toneOf(a).trim()}`;                     // printed on the leaves riffled past
        a.landArt = firstPage(+a.dataset.vol).slice(5, -2);          // and the page they open at
        if (paperGL) paperGL.prepare(a);
    };
    const take = async a => {
        busy = true;
        const v = VOLS[+a.dataset.vol];
        body.style.setProperty('--tone', toneOf(a));
        a.classList.remove('homing'); a.classList.add('go');   // (it may still be settling from being put back)
        body.classList.add('reading');
        a.style.zIndex = 3;
        history.pushState({ held: +a.dataset.vol }, '');
        inHand(a);
        if (reduce) place(a, handsPose());
        else await shelfFlight(a, v);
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
        else {
            await shelfFlight(a, v, true);
            busy = false;                                     // on its stack: it may be taken again as the paper settles
            await settle(a);
        }
        if (!a.classList.contains('go')) { a.classList.remove('homing'); a.style.zIndex = ''; }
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
        a.style.setProperty('--page', firstPage(vol));
        a.classList.add('open');
        flip(a, 0, -165, 620, curl0);   // from however the edge is lifted now
        // and a few leaves after it, to the volume's page: the eye goes in once
        // the last is nearly over, onto the page, never through a leaf in the air
        await Promise.all([paperGL ? riffle(a) : wait(290), wait(290)]);
        body.classList.add('diving');
        await fly(a, handsPose(), divePose(), 660);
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
    // open cover; the eye draws back out of it and the cover closes, the copy
    // left in your hands. Once: the note left on
    // the way out is used up.
    const returning = async () => {
        let out = null;
        try { out = JSON.parse(sessionStorage.getItem('shelf.out')); sessionStorage.removeItem('shelf.out'); } catch {}
        busy = false; held = null; stopPaper();
        vols.forEach(a => { a.classList.remove('go', 'open', 'homing', 'held'); a.style.zIndex = ''; a.leaves = null; resetSoft(a); clearCover(a); atRest(a); });
        body.classList.remove('reading', 'leaving', 'diving');
        const a = out && !reduce && Date.now() - out.t < 3 * 3600e3 ? vols.find(x => +x.dataset.vol === out.vol) : null;
        if (!a) { document.documentElement.classList.remove('returning'); return; }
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
        const back = fly(a, divePose(), handsPose(), 600);
        await wait(330);
        a.classList.remove('open');
        await flip(a, -165, 0, 560);
        clearCover(a);
        await back;
        // and it stays in your hands, shut, as it was before it was opened: a
        // click opens it again; outside, Esc or the back button put it back
        history.pushState({ held: out.vol }, '');
        inHand(a);
        held = a; a.classList.add('held');
        startPaper(a);
        busy = false;
    };
    returning();
    addEventListener('pageshow', e => { if (e.persisted) returning(); });
})();
