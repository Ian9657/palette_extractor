// Volumes, background: builds the two walls of the corner, each with its
// upright and its ledges. Positions are in vh along each wall, measured
// from the corner; ledge heights from the middle of the screen.
(() => {
    const LEDGES = [-46, 0, 46, 92];           // vh from the middle of the frame
    const WALL_H = 200, WALL_W = 135;
    const UPRIGHT_FROM_CORNER = { left: 36, right: 40 };
    const CORNER_GAP = 11;                     // ledges stop short of the corner, as separate units do

    const el = (cls, parent) => { const e = document.createElement('div'); e.className = cls; parent.append(e); return e; };
    const corner = document.querySelector('.corner');

    for (const side of ['left', 'right']) {
        const wall = el(`wall ${side}`, corner);
        const up = el('upright', wall);
        const x = UPRIGHT_FROM_CORNER[side];
        up.style.left = `${side === 'left' ? WALL_W - x : x}vh`;
        for (const y of LEDGES) {
            const shelf = el('shelf', wall);
            shelf.style.top = `${WALL_H / 2 + y}vh`;
            shelf.style[side === 'left' ? 'right' : 'left'] = `${CORNER_GAP}vh`;
            for (const part of ['cast', 'top', 'under', 'lip']) el(part, shelf);
        }
    }
})();
