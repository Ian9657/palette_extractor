// Runs in the shelf's head, before anything is drawn.
// A palette link from before the shelf was the home page (palette.etarc.net/#p=...)
// belongs to VOL. 02 now.
if (/^#p=/.test(location.hash)) location.replace('/vol/02/' + location.hash);
// Back from a volume: start under the white veil, so the shelf is not seen
// for a frame before the copy is put in your hands (collection.js).
try { if (sessionStorage.getItem('shelf.out')) document.documentElement.classList.add('returning'); } catch {}
