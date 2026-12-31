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

    // the cover as N strips, each nested in the one before and hinged on its
    // edge: turned a little each, they bend the board like paper
    const N = 12;
    vols.forEach(a => {
        let parent = a.querySelector('.cover');
        a.strips = [];
        for (let i = 0; i < N; i++) {
            const st = document.createElement('span');
            st.className = 's'; st.dataset.i = i; st.style.setProperty('--i', i);
            st.innerHTML = '<span class="f"><span class="d"></span></span><span class="b"><span class="d"></span></span>';
            parent.appendChild(st); a.strips.push(st); parent = st;
        }
    });
    // the cover at angle th (degrees, 0 shut, -165 open) with a bend: the
    // outer strips trail the spine's turn by bend degrees in all
    const setCover = (a, th, bend) => {
        const step = bend / (N - 1);
        let cum = 0;
        a.strips.forEach((st, i) => {
            const ang = i === 0 ? th - bend / 2 : step;
            cum += ang;
            st.style.transform = `rotateY(${ang}deg)`;
            const c = Math.cos(cum * Math.PI / 180);      // the light falls from the front
            const [df, db] = st.querySelectorAll(':scope > .f > .d, :scope > .b > .d');
            df.style.opacity = (0.45 * (1 - c)).toFixed(3);
            db.style.opacity = (0.45 * (1 + c)).toFixed(3);
        });
    };
    const clearCover = a => a.strips.forEach(st => {
        st.style.transform = '';
        st.querySelectorAll(':scope > .f > .d, :scope > .b > .d').forEach(d => { d.style.opacity = ''; });
    });
    // turning the cover from one angle to another: the outer edge lags the
    // spine and catches up, most of all half way; the top pages lift a touch
    const flip = (a, from, to, ms) => new Promise(done => {
        a.classList.add('flipping');
        const inside = a.querySelector('.inside'), t0 = performance.now();
        const lag = -Math.sign(to - from) * 48;
        const step = now => {
            const t = Math.min(1, (now - t0) / ms), e = ease(t), b = Math.sin(Math.PI * e);
            setCover(a, from + (to - from) * e, lag * b);
            inside.style.transform = `translateZ(-0.03vh) rotateY(${(-3 * b).toFixed(2)}deg)`;
            if (t < 1) requestAnimationFrame(step);
            else { inside.style.transform = ''; a.classList.remove('flipping'); done(); }
        };
        requestAnimationFrame(step);
    });
    const atRest = a => { const v = VOLS[+a.dataset.vol]; a.style.transform = toLocal(v.wall, restPose(v)); };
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
        const wall = VOLS[+a.dataset.vol].wall, t0 = performance.now();
        const lerp = (p, q, e) => p + (q - p) * e;
        const step = now => {
            const t = Math.min(1, (now - t0) / ms), e = ease(t);
            const p = {
                Sx: lerp(from.Sx, to.Sx, e), Sy: lerp(from.Sy, to.Sy, e) - Math.sin(Math.PI * e) * arc,
                f: Math.exp(lerp(Math.log(from.f), Math.log(to.f), e)), ry: lerp(from.ry, to.ry, e), rx: lerp(from.rx, to.rx, e),
            };
            a.style.transform = toLocal(wall, p);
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
        if (reduce) a.style.transform = toLocal(v.wall, handsPose());
        else await fly(a, restPose(v), handsPose(), 560);
        held = a; a.classList.add('held');
        busy = false;
    };

    // put it back: the cover's light goes, the room comes up, onto its stack
    const putBack = async () => {
        const a = held;
        if (!a || busy) return;
        busy = true; held = null;
        const v = VOLS[+a.dataset.vol];
        a.classList.remove('held');
        a.classList.add('homing'); a.classList.remove('go');
        body.classList.remove('reading');
        if (reduce) a.style.transform = toLocal(v.wall, restPose(v));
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
        if (reduce) { body.classList.add('leaving'); setTimeout(go, 200); return; }
        a.style.setProperty('--page', pageArt(vol, 'open'));
        a.classList.add('open');
        flip(a, 0, -165, 620);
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
    addEventListener('resize', () => { if (held) held.style.transform = toLocal(VOLS[+held.dataset.vol].wall, handsPose()); });

    // back from a volume (by its SHELF link or the browser's back button): the
    // way in, backwards. The page comes up as the volume's page, inside the
    // open cover; the eye draws back out of it, the cover closes and the copy
    // goes back onto its stack, the room coming up. Once: the note left on
    // the way out is used up.
    const returning = async () => {
        let out = null;
        try { out = JSON.parse(sessionStorage.getItem('shelf.out')); sessionStorage.removeItem('shelf.out'); } catch {}
        busy = false; held = null;
        vols.forEach(a => { a.classList.remove('go', 'open', 'homing', 'held'); a.style.zIndex = ''; clearCover(a); atRest(a); });
        body.classList.remove('reading', 'leaving', 'diving');
        const a = out && !reduce && Date.now() - out.t < 3 * 3600e3 ? vols.find(x => +x.dataset.vol === out.vol) : null;
        if (!a) { document.documentElement.classList.remove('returning'); return; }
        const v = VOLS[out.vol];
        busy = true;
        body.style.setProperty('--tone', toneOf(a));
        a.style.setProperty('--page', pageArt(out.vol, 'full'));
        body.classList.add('snap', 'reading', 'diving');
        a.classList.add('go', 'open', 'flipping'); setCover(a, -165, 0); a.style.zIndex = 3; a.style.transform = toLocal(v.wall, divePose());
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
