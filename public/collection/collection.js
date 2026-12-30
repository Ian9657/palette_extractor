// Volumes: places the front copy of each volume and its shelf tag in the 3D
// layer, exactly where room.webp shows them, and draws a copy out when it is
// chosen: forward off the stack, into the middle of the view, facing you,
// then the cover opens and the volume loads. Coming back, the copy is in
// your hands as the page comes up and goes back onto its stack.
//
// The numbers are tools/collection-bake/scene.json's (vh): change them
// together. Walls: rotateY in CSS; the left wall's x runs toward the corner,
// so a distance s from the corner along it is x = -s there.
(() => {
    const P = 150, OY = -8, CX = 8, CZ = 0, DEEP = 10, LIP = 1.4;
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
    const atRest = a => { const v = VOLS[+a.dataset.vol]; a.style.transform = toLocal(v.wall, restPose(v)); };
    vols.forEach(atRest);
    document.querySelectorAll('.tag').forEach(t => {
        const v = VOLS[+t.dataset.vol];
        // on the lip's face, its top a little above the lip, hanging below it
        t.style.transform = `translate3d(${xOn(v.wall, v.s)}vh, ${v.y - LIP + 0.3}vh, ${DEEP + 0.06}vh)`;
    });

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
        return { Sx: -dx / k, Sy: MAG.h * f / 2, f, ry: 0, rx: 0 };
    };

    // between two poses, eased, along a shallow arc upward
    const ease = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const fly = (a, from, to, ms) => new Promise(done => {
        const wall = VOLS[+a.dataset.vol].wall, t0 = performance.now();
        const lerp = (p, q, e) => p + (q - p) * e;
        const step = now => {
            const t = Math.min(1, (now - t0) / ms), e = ease(t);
            const p = {
                Sx: lerp(from.Sx, to.Sx, e), Sy: lerp(from.Sy, to.Sy, e) - Math.sin(Math.PI * e) * 4,
                f: lerp(from.f, to.f, e), ry: lerp(from.ry, to.ry, e), rx: lerp(from.rx, to.rx, e),
            };
            a.style.transform = toLocal(wall, p);
            if (t < 1) requestAnimationFrame(step); else done();
        };
        requestAnimationFrame(step);
    });

    const body = document.body;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const wait = ms => new Promise(r => setTimeout(r, ms));
    let busy = false;
    vols.forEach(a => a.addEventListener('click', async e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;   // new tab: let it
        e.preventDefault();
        if (busy) return;
        busy = true;
        const v = VOLS[+a.dataset.vol], go = () => { location.href = a.getAttribute('href'); };
        try { sessionStorage.setItem('shelf.out', JSON.stringify({ vol: +a.dataset.vol, t: Date.now() })); } catch {}
        if (reduce) { body.classList.add('leaving'); setTimeout(go, 200); return; }
        // one motion, its parts overlapping: off the shelf into your hands;
        // the cover opens as it arrives, onto the volume's ground; that
        // ground fills the view; the volume's page takes over from it
        body.style.setProperty('--tone', getComputedStyle(a).getPropertyValue('--tone'));
        a.classList.add('go');
        body.classList.add('reading');
        a.style.zIndex = 3;
        fly(a, restPose(v), handsPose(), 680);
        await wait(430);
        a.classList.add('open');
        await wait(280);
        body.classList.add('leaving');
        await wait(320);
        go();
    }));

    // back from a volume (by its SHELF link or the browser's back button): the
    // copy you took is in your hands, closed, as the page comes up; it goes
    // back onto the stack and the room comes up again. Once: the note left
    // on the way out is used up.
    const returning = async () => {
        let out = null;
        try { out = JSON.parse(sessionStorage.getItem('shelf.out')); sessionStorage.removeItem('shelf.out'); } catch {}
        document.documentElement.classList.remove('returning');
        busy = false;
        vols.forEach(a => { a.classList.remove('go', 'open', 'homing'); a.style.zIndex = ''; atRest(a); });
        body.classList.remove('reading', 'leaving');
        if (!out || Date.now() - out.t > 3 * 3600e3 || reduce) return;
        const a = vols.find(x => +x.dataset.vol === out.vol);
        if (!a) return;
        const v = VOLS[out.vol];
        busy = true;
        // in place at once, as the way in ended: the volume's ground over
        // everything, the copy open in your hands; then the ground clears,
        // the cover closes and the copy goes back, the room coming up
        body.style.setProperty('--tone', getComputedStyle(a).getPropertyValue('--tone'));
        body.classList.add('snap', 'reading', 'leaving');
        a.classList.add('go', 'open'); a.style.zIndex = 3; a.style.transform = toLocal(v.wall, handsPose());
        void a.offsetWidth;
        body.classList.remove('snap');
        await new Promise(requestAnimationFrame);
        body.classList.remove('leaving');
        await wait(120);
        a.classList.remove('open');
        await wait(260);
        a.classList.add('homing'); a.classList.remove('go');      // the shelf's light comes back onto it
        body.classList.remove('reading');
        await fly(a, handsPose(), restPose(v), 700);
        a.classList.remove('homing'); a.style.zIndex = '';
        busy = false;
    };
    returning();
    addEventListener('pageshow', e => { if (e.persisted) returning(); });
})();
