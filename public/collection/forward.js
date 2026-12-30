// Runs in the shelf's head, before anything is drawn.
// A palette link from before the shelf was the home page (palette.etarc.net/#p=...)
// belongs to VOL. 02 now.
if (/^#p=/.test(location.hash)) location.replace('/vol/02/' + location.hash);
// Back from a volume: start under a veil, so the shelf is not seen
// for a frame before the copy is put in your hands (collection.js).
// The veil is the colour of the volume's own ground, as the way in ended.
try {
    const out = JSON.parse(sessionStorage.getItem('shelf.out'));
    if (out) {
        document.documentElement.classList.add('returning');
        document.documentElement.style.setProperty('--tone', ['#F5F0E8', '#080D18'][out.vol] || '#F6F4EF');
    }
} catch {}
