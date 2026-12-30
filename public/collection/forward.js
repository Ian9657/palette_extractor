// A palette link from before the shelf was the home page (palette.etarc.net/#p=...):
// it belongs to VOL. 02 now. Runs in the head, before anything is drawn.
if (/^#p=/.test(location.hash)) location.replace('/vol/02/' + location.hash);
