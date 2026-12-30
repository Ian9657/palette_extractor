// Volumes: places the front copy of each volume and its shelf tag in the 3D
// layer, exactly where room.webp shows them, and draws a copy out when it is
// chosen: forward off the stack, into the middle of the view, facing you,
// then the cover opens and the volume loads.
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
    const deg = d => d * Math.PI / 180;
    const xOn = (wall, s) => (wall === 0 ? -s : s);
    const rest = v => `translate3d(${xOn(v.wall, v.s)}vh, ${v.y}vh, ${v.d}vh) rotateY(0deg) rotateX(${MAG.lean}deg) translateZ(${MAG.t}vh)`;

    const vols = [...document.querySelectorAll('.vol')];
    vols.forEach(a => { a.style.transform = rest(VOLS[+a.dataset.vol]); });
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
    // its height (or of what the width allows), at the depth that makes it so
    const hands = v => {
        const vh = innerHeight / 100;
        const want = Math.min(0.64 * innerHeight, 0.78 * innerWidth * MAG.h / MAG.w) / (k * vh);   // in stage vh
        const f = want / MAG.h, z = P - P / f;
        const xc = -dx / k / f;                         // under the middle of the screen
        const yb = OY - OY / f + MAG.h / 2;             // its bottom, the middle at the eye's line through the centre
        const vx = xc - CX, vy = yb, vz = z - CZ;
        const a = deg(WALL[v.wall]);
        const lx = vx * Math.cos(a) - vz * Math.sin(a), lz = vx * Math.sin(a) + vz * Math.cos(a);
        return `translate3d(${lx}vh, ${vy}vh, ${lz}vh) rotateY(${-WALL[v.wall]}deg) rotateX(0deg) translateZ(${MAG.t}vh)`;
    };

    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let busy = false;
    vols.forEach(a => a.addEventListener('click', e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;   // new tab: let it
        e.preventDefault();
        if (busy) return;
        busy = true;
        const v = VOLS[+a.dataset.vol], go = () => { location.href = a.getAttribute('href'); };
        if (reduce) { document.body.classList.add('leaving'); setTimeout(go, 200); return; }
        a.classList.add('go');
        document.body.classList.add('reading');
        a.style.zIndex = 3;
        // off the stack first (the hover pose, if it was not already), then out
        requestAnimationFrame(() => {
            a.style.transform = hands(v);
            setTimeout(() => a.classList.add('open'), 1000);
            setTimeout(() => document.body.classList.add('leaving'), 1550);
            setTimeout(go, 1900);
        });
    }));

    // back from a volume (page restored from the cache): put everything back
    addEventListener('pageshow', e => {
        if (!e.persisted) return;
        busy = false;
        document.body.classList.remove('reading', 'leaving');
        vols.forEach(a => { a.classList.remove('go', 'open'); a.style.zIndex = ''; a.style.transform = rest(VOLS[+a.dataset.vol]); });
    });
})();
