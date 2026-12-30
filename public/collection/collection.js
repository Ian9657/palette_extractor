// Volumes: hovering a magazine casts its inks onto the table; clicking one
// lifts it to face you, opens the cover and lets the volume's own page
// colour fill the screen before the volume loads.
(() => {
    const room = document.querySelector('.room');
    const spill = document.querySelector('.spill');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tilt = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tilt')) || 50;

    // Each ink as a soft pool around the cover, plus one long streak toward
    // the viewer, as a lit colour would lie on a polished top
    function cast(mag) {
        const r = mag.querySelector('.book').getBoundingClientRect();
        const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const inks = mag.dataset.inks.split(' ');
        const layers = inks.map((c, i) => {
            const a = (i / inks.length) * Math.PI * 2 - Math.PI / 2;
            const x = cx + Math.cos(a) * r.width * 0.62, y = cy + Math.sin(a) * r.height * 0.7;
            return `radial-gradient(${r.width * 0.75}px ${r.height * 0.55}px at ${x}px ${y}px, ${c}55, transparent)`;
        });
        layers.push(`radial-gradient(${r.width * 0.55}px ${r.height * 0.9}px at ${cx}px ${cy + r.height * 0.95}px, ${inks[0]}30, transparent)`);
        spill.style.background = layers.join(',');
        spill.classList.add('on');
    }
    const clear = () => spill.classList.remove('on');

    let leaving = false;
    for (const mag of document.querySelectorAll('.mag')) {
        mag.addEventListener('pointerenter', () => !leaving && cast(mag));
        mag.addEventListener('pointerleave', clear);
        mag.addEventListener('focus', () => !leaving && cast(mag));
        mag.addEventListener('blur', clear);
        mag.addEventListener('click', e => {
            if (still || e.metaKey || e.ctrlKey || e.shiftKey || leaving) return;
            e.preventDefault();
            pickUp(mag);
        });
    }

    function pickUp(mag) {
        leaving = true;
        const book = mag.querySelector('.book');
        const box = book.getBoundingClientRect();
        const W = book.offsetWidth, H = book.offsetHeight;
        const rz = getComputedStyle(mag).getPropertyValue('--r').trim() || '0deg';
        const page = mag.dataset.page;

        const lift = document.createElement('div');
        lift.className = 'lift';
        lift.style.cssText = `width:${W}px;height:${H}px;left:${box.left + box.width / 2 - W / 2}px;top:${box.top + box.height / 2 - H / 2}px;--page:${page};--w:${W}px`;
        const inside = document.createElement('div'); inside.className = 'inside';
        const front = document.createElement('div'); front.className = 'front';
        front.append(book.querySelector('.cover').cloneNode(true));
        lift.append(inside, front);
        // start where it lies: flat on the table, foreshortened
        const sy = box.height / H, sx = box.width / W;
        lift.style.transform = `perspective(1700px) rotateX(${tilt() * 0.85}deg) rotateZ(${rz}) scale(${Math.max(sx, sy * 1.2)})`;
        document.body.append(lift);
        mag.style.visibility = 'hidden';
        room.classList.add('leaving');
        clear();

        const flood = document.createElement('div');
        flood.className = 'flood'; flood.style.setProperty('--page', page);
        document.body.append(flood);

        // to the middle of the screen, face on
        const s = Math.min(innerHeight * 0.8 / H, innerWidth * 0.62 / W);
        const dx = innerWidth / 2 - (box.left + box.width / 2), dy = innerHeight / 2 - (box.top + box.height / 2);
        requestAnimationFrame(() => requestAnimationFrame(() => {
            lift.style.transform = `translate(${dx}px, ${dy}px) perspective(2400px) rotateX(0deg) rotateZ(0deg) scale(${s})`;
        }));
        // the cover opens on its spine; behind it, the volume's own page
        setTimeout(() => { front.style.transform = 'perspective(2400px) rotateY(-178deg)'; }, 560);
        setTimeout(() => flood.classList.add('on'), 980);
        setTimeout(() => { location.href = mag.href; }, 1230);
    }

    // coming back with the browser's back button: the table as it was
    addEventListener('pageshow', e => {
        if (!e.persisted) return;
        leaving = false;
        document.querySelectorAll('.lift, .flood').forEach(n => n.remove());
        document.querySelectorAll('.mag').forEach(m => { m.style.visibility = ''; });
        room.classList.remove('leaving');
    });
})();
