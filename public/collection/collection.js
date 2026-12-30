// Volumes: the latest issues (up to three) face out on the rack, oldest
// on the left; every earlier one lies in the basket under it. Hovering an
// issue casts its inks onto the wall; clicking lifts it to the middle,
// opens the cover and lets the volume's page colour fill the screen
// before the volume loads. ?sim adds made-up issues to see the rack grow.
(() => {
    const VOLS = [
        { n: '01', date: 'APR 2026', href: '../zine/', page: '#F4F0E8', inks: ['#EF4444', '#3B82F6', '#F5F0E8'] },
        { n: '02', date: 'DEC 2026', href: '../', page: '#111927', inks: ['#3875DA', '#ED6304', '#F4A30A', '#00E5FF'] },
    ];
    const ON_RACK = 3;
    const SIM_INKS = [['#7BC67E', '#F2C14E', '#5B8DEF'], ['#E85D75', '#4FB3BF', '#F6E7CB'], ['#C08CFF', '#FFB86B', '#3DDC97'], ['#FF6B4A', '#2E86AB', '#F7F7F2']];
    const simVol = i => ({ n: String(i + 1).padStart(2, '0'), date: 'SIM', href: '', page: '#E6E2DA', inks: SIM_INKS[i % SIM_INKS.length], sim: true });

    const params = new URLSearchParams(location.search);
    const sim = params.has('sim');
    let count = sim ? Math.max(1, +params.get('sim') || VOLS.length) : VOLS.length;
    const vols = () => Array.from({ length: count }, (_, i) => VOLS[i] || simVol(i));

    const room = document.querySelector('.room'), spill = document.querySelector('.spill');
    const rack = document.querySelector('.rack'), slots = document.querySelector('.slots');
    const basket = document.querySelector('.basket'), pile = document.querySelector('.pile');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

    function issue(v) {
        const a = el('a', 'mag');
        a.href = v.href || '#';
        Object.assign(a.dataset, { n: v.n, page: v.page, inks: v.inks.join(' ') });
        if (v.sim) a.dataset.sim = '1';
        a.append(el('span', 'shadow'), el('span', 'book', `<span class="cover blank"><span>VOL. ${v.n}</span><em>COVER</em></span>`));
        return a;
    }
    function slot(v) {
        const s = el('div', 'slot');
        s.append(issue(v), el('span', 'tag', `<b>VOL. ${v.n}</b>${v.date}`));
        return s;
    }

    // ---- lay out: rack and basket from the list ----
    function render() {
        const all = vols(), front = all.slice(-ON_RACK), back = all.slice(0, -ON_RACK);
        rack.style.setProperty('--slots', front.length);
        slots.replaceChildren(...front.map(slot));
        pile.replaceChildren(...back.map((v, i) => {
            const s = el('span', 'spine', `VOL. ${v.n}`);
            s.dataset.n = v.n;
            s.style.setProperty('--dx', `${((i * 37) % 9) - 4}px`);   // a loose pile, not a ruler-straight one
            return s;
        }));
        // a pile that would rise past the rim gets thinner issues, never a taller basket
        const bh = basket.getBoundingClientRect().height, t0 = slots.firstChild.offsetHeight * 0.03;
        basket.style.setProperty('--t', `${Math.max(2, Math.min(t0, bh * 1.1 / Math.max(1, back.length)))}px`);
        basket.classList.toggle('empty', !back.length);
        basket.querySelector('.basket-tag').innerHTML = `<b>BACK ISSUES</b>${back.length}`;
        document.querySelector('.mark-count').textContent = `VOLUMES 01–${all[all.length - 1].n}`;
    }

    // ---- a new issue comes out: the rack shifts left, the oldest drops into the basket ----
    function publish() {
        const before = new Map([...slots.querySelectorAll('.mag')].map(m => [m.dataset.n, m.getBoundingClientRect()]));
        count++;
        render();
        if (still) return;
        const newest = vols()[count - 1].n;
        for (const m of slots.querySelectorAll('.mag')) {
            const was = before.get(m.dataset.n);
            if (!was) { if (m.dataset.n === newest) m.parentElement.classList.add('arrive'); continue; }
            const now = m.getBoundingClientRect();
            m.animate([{ transform: `translate(${was.left - now.left}px, ${was.top - now.top}px)` }, { transform: 'none' }],
                { duration: 650, easing: 'cubic-bezier(0.3, 0.7, 0.2, 1)' });
        }
        // the issue that left the rack: lifted out, then laid flat on the pile
        for (const s of pile.querySelectorAll('.spine')) {
            const was = before.get(s.dataset.n);
            if (!was) continue;
            const to = s.getBoundingClientRect();
            const fly = el('div', 'flying', `<span class="cover blank"><span>VOL. ${s.dataset.n}</span><em>COVER</em></span>`);
            fly.style.cssText = `position:fixed;left:${was.left}px;top:${was.top}px;width:${was.width}px;height:${was.height}px;z-index:4;transform-origin:0 0;box-shadow:0 10px 30px rgba(0,0,0,.6)`;
            document.body.append(fly);
            s.style.visibility = 'hidden';
            const dx = to.left - was.left, dy = to.top - was.top, sx = to.width / was.width, sy = to.height / was.height;
            fly.animate([
                { transform: 'none' },
                { transform: `translateY(${-was.height * 0.18}px)`, offset: 0.3 },
                { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
            ], { duration: 900, easing: 'cubic-bezier(0.5, 0, 0.3, 1)' }).finished.then(() => { fly.remove(); s.style.visibility = ''; });
        }
    }

    // ---- hover: the issue's inks on the wall and ground around it ----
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

    // ---- back issues spread out to choose from ----
    let browsing = null;
    function browse() {
        const back = vols().slice(0, -ON_RACK);
        if (!back.length) return;
        browsing = el('div', 'browse');
        // the largest card size at which every back issue fits on one screen
        let best = 0;
        for (let cols = 1; cols <= back.length; cols++) {
            const rows = Math.ceil(back.length / cols);
            const w = Math.min(innerWidth * 0.86 / (cols * 1.16), innerHeight * 0.8 / (rows * 2.1));
            best = Math.max(best, w);
        }
        browsing.style.setProperty('--w', `${Math.min(best, innerWidth * 0.15, innerHeight * 0.26)}px`);
        browsing.append(...back.map((v, i) => { const s = slot(v); s.style.setProperty('--i', i); return s; }));
        document.body.append(browsing);
    }
    const closeBrowse = () => { browsing?.remove(); browsing = null; clear(); };

    let leaving = false;
    document.addEventListener('mouseover', e => {
        const m = e.target.closest('.mag');
        if (m && !leaving && !m.contains(e.relatedTarget)) cast(m);
    });
    document.addEventListener('mouseout', e => {
        const m = e.target.closest('.mag');
        if (m && !m.contains(e.relatedTarget)) clear();
    });
    document.addEventListener('focusin', e => { const m = e.target.closest('.mag'); if (m && !leaving) cast(m); });
    document.addEventListener('focusout', clear);
    document.addEventListener('click', e => {
        const m = e.target.closest('.mag');
        if (m) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || leaving) return;
            if (still && !m.dataset.sim) return;
            e.preventDefault();
            pickUp(m);
            return;
        }
        if (e.target.closest('.basket')) { browse(); return; }
        if (browsing && e.target === browsing) closeBrowse();
    });
    addEventListener('keydown', e => { if (e.key === 'Escape') closeBrowse(); });

    // ---- taking one out ----
    function pickUp(mag) {
        leaving = true;
        const book = mag.querySelector('.book');
        const box = book.getBoundingClientRect();
        const W = book.offsetWidth, H = book.offsetHeight;
        const page = mag.dataset.page;

        const lift = el('div', 'lift');
        lift.style.cssText = `width:${W}px;height:${H}px;left:${box.left}px;top:${box.top}px;--page:${page};--w:${W}px`;
        const front = el('div', 'front');
        front.append(book.querySelector('.cover').cloneNode(true));
        lift.append(el('div', 'inside'), front);
        lift.style.transform = 'translate(0px, 0px) scale(1)';
        document.body.append(lift);
        mag.style.visibility = 'hidden';
        room.classList.add('leaving');
        clear();

        const flood = el('div', 'flood');
        flood.style.setProperty('--page', page);
        document.body.append(flood);

        const s = Math.min(innerHeight * 0.8 / H, innerWidth * 0.62 / W);
        const dx = innerWidth / 2 - (box.left + W / 2), dy = innerHeight / 2 - (box.top + H / 2);
        requestAnimationFrame(() => requestAnimationFrame(() => {
            lift.style.transform = `translate(${dx}px, ${dy}px) scale(${s})`;
        }));
        setTimeout(() => { front.style.transform = 'perspective(2400px) rotateY(-178deg)'; }, 560);
        setTimeout(() => flood.classList.add('on'), 980);
        // a made-up issue has nowhere to go: put it back
        setTimeout(() => { if (mag.dataset.sim) reset(); else location.href = mag.href; }, mag.dataset.sim ? 1500 : 1230);
    }
    function reset() {
        leaving = false;
        document.querySelectorAll('.lift, .flood').forEach(n => n.remove());
        document.querySelectorAll('.mag').forEach(m => { m.style.visibility = ''; });
        room.classList.remove('leaving');
        closeBrowse();
    }
    addEventListener('pageshow', e => { if (e.persisted) reset(); });

    render();

    if (sim) {
        const bar = el('div', 'sim');
        const next = el('button', '', 'PUBLISH NEXT ISSUE'), back = el('button', '', 'RESET');
        next.type = back.type = 'button';
        next.onclick = publish;
        back.onclick = () => { count = VOLS.length; render(); };
        bar.append(next, back);
        document.body.append(bar);
    }
})();
