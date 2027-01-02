// Runs in the head, before anything is drawn. Opened from the shelf, the
// copy's first page is already this page, fully printed (the shelf dives
// into a picture of it): so it is here at once, with no develop.
try {
    const out = JSON.parse(sessionStorage.getItem('shelf.out'));
    if (out && out.vol === 0 && Date.now() - out.t < 5000) {
        const root = document.documentElement;
        root.classList.add('from-shelf');
        addEventListener('load', () => setTimeout(() => root.classList.remove('from-shelf'), 2000));
    }
} catch {}
