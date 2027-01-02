// The scan's colours beside the image, in role order, one click to copy a HEX.
// Shown once an image has been scanned (not for the default palette, a
// shared link or a saved one: those have no image beside them).
(() => {
    const box = document.getElementById('quick-inks');
    const row = document.getElementById('quick-inks-row');
    const note = document.getElementById('quick-inks-note');
    if (!box) return;
    let timer;
    function refresh() {
        const theme = palette.theme;
        const keys = ROLE_KEYS[Object.keys(theme).length] || Object.keys(theme);
        row.replaceChildren(...keys.map(key => {
            const hex = theme[key].toUpperCase();
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'quick-ink';
            chip.style.setProperty('--ink', hex);
            chip.title = 'Copy ' + hex;
            chip.innerHTML = `<i></i><span>${hex}</span>`;
            chip.addEventListener('click', () => {
                clearTimeout(timer);
                copyText(hex).then(() => { note.textContent = hex + ' COPIED'; }, () => { note.textContent = 'COPY FAILED'; });
                timer = setTimeout(() => { note.textContent = ''; }, 1400);
            });
            return chip;
        }));
        box.hidden = !currentImgEl || !!palette.isDefault;
    }
    on('swatches', refresh);
    refresh();
})();
