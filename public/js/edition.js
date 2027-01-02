// Magazine layer over main.js + register.js: writes the feature opener
// (headline, standfirst, caption) from the catalogued data, and runs the lens
// in Fig. 1 — the original photo, with its extracted twin visible inside it.
const mag = id => document.getElementById(id);
const dropZoneEl = mag('drop-zone');
const originalEl = mag('fig-original');
const canvasEl = mag('preview-canvas');
const lensEl = mag('fig-lens');
const lensReadoutEl = mag('fig-lens-readout');
const lensChipEl = mag('fig-lens-chip');

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const dateLine = d => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
mag('mast-date').textContent = dateLine(new Date());

// ---- Feature opener ----
const colourName = hex => ntc.name(hex)[1];

function writeFeature(p, fromStorage) {
    const { theme } = p;
    const k = Object.keys(theme).length;
    mag('feature-headline').textContent = colourName(theme.primary);
    mag('feature-headline').classList.remove('is-waiting');
    mag('headline-rule').style.setProperty('--headline-colour', theme.primary);
    mag('feature-kicker').textContent = `SCAN — ${mag('acc-no').textContent}`;

    if (p.shared && !currentImgEl) {
        mag('feature-standfirst').textContent = `${k} colours from a shared link. No image came with them.`;
        return;
    }
    if (fromStorage || !currentImgEl) {
        mag('feature-standfirst').textContent = `${k} colours, retrieved from storage. The source image was not kept.`;
        return;
    }
    // an archived palette laid over the photo on the page: its numbers belong
    // to another image, so none are given for this one
    if (p.archived) {
        mag('feature-standfirst').textContent = `Archived palette applied. These ${k} colours come from an earlier image, not from this photo.`;
        return;
    }
    // Count, size and date each have one place (slider, record, masthead), so the
    // opener only says what the numbers don't: which colour holds the surface.
    // (A share of the source photo; the proof below gives shares of the proof)
    mag('feature-standfirst').textContent = p.coverage != null
        ? `${colourName(theme.bg)} holds ${100 - p.coverage}% of the source photo.`
        : 'Drawn from the image as received.';
    mag('fig1-cap').textContent = 'Inside the lens, the same image in its extracted colours.';
}

// ---- Errors and copies: said in place, never in a browser dialog ----
// A copy reports what the clipboard actually did (main.js's default always says COPIED)
copyText = text => Promise.resolve().then(() => navigator.clipboard.writeText(text));
// A button says how its action went for a moment, in --danger if it failed;
// a failure comes in as a lost signal: the words decode in under a channel split
function flagButton(btn, text, label) {
    // the resting label is kept on the button: a click during the flag would
    // otherwise take COPIED for the label
    if (!btn.dataset.label) btn.dataset.label = label;
    label = btn.dataset.label;
    clearTimeout(btn._restore);
    const failed = / FAILED$/.test(text);
    btn.classList.toggle('failed', failed);
    if (failed) { FX.decode(btn, text, 260); FX.split(btn, 300); }
    else btn.textContent = text;
    btn._restore = setTimeout(() => { btn.textContent = label; btn.classList.remove('failed'); }, 1500);
}
// An image that can't be deposited is reported in Fig. 1's caption; the next
// deposit writes the caption afresh
function figError(text) {
    const cap = mag('fig1-cap');
    const err = document.createElement('span');
    err.className = 'fig-error';
    cap.replaceChildren(err, ' Drop, paste or click to deposit another image.');
    FX.decode(err, text, 300);   // the same lost signal as a failed button
    FX.split(cap, 300);
}
reportError = () => figError('IMAGE COULD NOT BE READ.');
reportNothingToRead = () => figError('NOTHING TO READ: THE IMAGE IS FULLY TRANSPARENT.');
dropZoneEl.addEventListener('drop', e => {
    const file = e.dataTransfer.files[0];
    if (file && !file.type.startsWith('image/')) figError('NOT AN IMAGE.');   // main.js ignores it silently
});

// ---- Following the image ----
on('deposit', (file, queued) => {
    if (queued) return;
    dropZoneEl.classList.remove('lensed');
    originalEl.src = URL.createObjectURL(file);
});

on('extract-start', () => dropZoneEl.classList.remove('lensed'));   // let the clustering play out full-frame
on('extract-running', () => startScan());

// On a worker failure main.js ends the extraction; clear the scan here
worker.addEventListener('error', () => {
    endScan();
    dropZoneEl.classList.toggle('lensed', !!currentImgEl);
});

// ---- Scan development ----
// While k-means runs, a signal line sweeps down the photo: above it the image
// is already in its clustered colours (the frames main.js paints), below it
// still the original. Timed to main.js's playback: MAX_ITER frames at FRAME_MS.
const scanEl = mag('fig-scan');
const scanLabelEl = mag('fig-scan-label');
let scanStart = 0, scanRaf = null;

function startScan() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    cancelAnimationFrame(scanRaf);
    scanStart = performance.now();
    dropZoneEl.classList.add('scanning');
    scanRaf = requestAnimationFrame(scanFrame);
}

function scanFrame(t) {
    const duration = (MAX_ITER + 1) * FRAME_MS;
    const p = Math.min(1, (t - scanStart) / duration);
    const r = imageRect();
    const y = r.y + p * r.h;
    const st = dropZoneEl.style;
    st.setProperty('--scan-y', y + 'px');
    st.setProperty('--scan-x', r.x + 'px');
    st.setProperty('--scan-w', r.w + 'px');
    st.setProperty('--scan-rest', (r.H - y) + 'px');
    const iter = Math.min(MAX_ITER, Math.floor(p * MAX_ITER) + 1);
    scanLabelEl.textContent = `ITER ${String(iter).padStart(2, '0')} / ${MAX_ITER}`;
    if (p < 1 && isExtracting) scanRaf = requestAnimationFrame(scanFrame);
    else endScan();
}

function endScan() {
    cancelAnimationFrame(scanRaf);
    dropZoneEl.classList.remove('scanning');
}

// ---- Press marks: specimen strip + OKLCH under each swatch ----
function renderStrip(theme) {
    const colors = Object.values(theme);
    mag('specimen-strip-chips').innerHTML = colors.map(c => `<span style="background:${c}"></span>`).join('');
    mag('specimen-strip-label').textContent = `${colors.length} COLOURS · ${mag('acc-no').textContent}`;
    mag('specimen-strip').hidden = false;
}

function oklchLine(hex) {
    const { L, C, H } = toLch(hexToRgb(hex));
    const hue = C < 0.002 ? '—' : `${Math.round(((H * 180 / Math.PI) + 360) % 360)}°`;
    return `L ${L.toFixed(2)}  C ${C.toFixed(2)}  H ${hue}`;
}

// renderSwatches is also called on its own (swap mode), so decorate there, not in setPalette
on('swatches', () => {
    const keys = ROLE_KEYS[Object.keys(palette.theme).length];
    paletteContainer.querySelectorAll('.swatch').forEach((swatch, i) => {
        const line = document.createElement('div');
        line.className = 'swatch-oklch';
        line.textContent = oklchLine(palette.theme[keys[i]]);
        line.title = 'Lightness · chroma (how vivid) · hue, in OKLCH';
        line.title = oklchString(palette.theme[keys[i]]);
        swatch.querySelector('.swatch-footer').appendChild(line);
    });
});

on('palette', (next, saveToHistory) => {
    if (next.isDefault) return;
    renderStrip(next.theme);
    writeFeature(next, !saveToHistory && !currentImgEl);
    if (saveToHistory && currentImgEl) startLens();
});

// ---- Fig. 1 lens ----
const reduceMotionMag = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let lensCX = 0.5, lensCY = 0.5;           // lens centre, as a fraction of the image
let aimCX = 0.5, aimCY = 0.5;
let lensPointerAt = -Infinity, lensRunning = false, lensReadAt = 0;
const DECODE_GAP = 620;   // decode (220 ms) + at least 400 ms of legible reading
let lastDecodeAt = -Infinity;

// Where the contained image actually sits inside the drop zone
function imageRect() {
    const W = dropZoneEl.clientWidth, H = dropZoneEl.clientHeight;
    const s = Math.min(W / canvasEl.width, H / canvasEl.height);
    const w = canvasEl.width * s, h = canvasEl.height * s;
    return { x: (W - w) / 2, y: (H - h) / 2, w, h, W, H };
}

dropZoneEl.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || !dropZoneEl.classList.contains('lensed')) return;
    const r = imageRect(), b = dropZoneEl.getBoundingClientRect();
    aimCX = (e.clientX - b.left - r.x) / r.w;
    aimCY = (e.clientY - b.top - r.y) / r.h;
    lensPointerAt = performance.now();
});

function nearestRole(hex) {
    const c = hexToRgb(hex), keys = Object.keys(palette.theme);
    const names = ROLE_NAMES[keys.length];
    let best = 0, bestD = Infinity;
    keys.forEach((key, i) => {
        const t = hexToRgb(palette.theme[key]);
        const d = (t.r - c.r) ** 2 + (t.g - c.g) ** 2 + (t.b - c.b) ** 2;
        if (d < bestD) { bestD = d; best = i; }
    });
    return names[best];
}

function lensFrame(t) {
    if (!dropZoneEl.classList.contains('lensed')) { lensRunning = false; return; }
    if (t - lensPointerAt > 2500 && !reduceMotionMag) {
        const s = t / 1000;
        aimCX = 0.5 + 0.3 * Math.sin(s * 0.21);
        aimCY = 0.5 + 0.28 * Math.sin(s * 0.29 + 1.1);
    }
    const ease = reduceMotionMag ? 1 : t - lensPointerAt > 2500 ? 0.03 : 1 / Follow.DELAY.mid;   // same feel as the floating previews; none with reduced motion
    lensCX += (aimCX - lensCX) * ease;
    lensCY += (aimCY - lensCY) * ease;

    const r = imageRect();
    const lw = Math.max(90, r.w * 0.36), lh = lw * 2 / 3;
    const cx = r.x + Math.min(1, Math.max(0, lensCX)) * r.w;
    const cy = r.y + Math.min(1, Math.max(0, lensCY)) * r.h;
    const lx = Math.min(r.x + r.w - lw, Math.max(r.x, cx - lw / 2));
    const ly = Math.min(r.y + r.h - lh, Math.max(r.y, cy - lh / 2));

    const st = dropZoneEl.style;
    st.setProperty('--lw', lw + 'px'); st.setProperty('--lh', lh + 'px');
    st.setProperty('--lx', lx + 'px'); st.setProperty('--ly', ly + 'px');
    st.setProperty('--lt', ly + 'px'); st.setProperty('--ll', lx + 'px');
    st.setProperty('--lr', (r.W - lx - lw) + 'px'); st.setProperty('--lb', (r.H - ly - lh) + 'px');
    lensEl.classList.toggle('flip', ly + lh > r.H - 28);

    if (t - lensReadAt > 150) {
        lensReadAt = t;
        const px = Math.floor((lx + lw / 2 - r.x) / r.w * canvasEl.width);
        const py = Math.floor((ly + lh / 2 - r.y) / r.h * canvasEl.height);
        const [R, G, B] = canvasEl.getContext('2d', { willReadFrequently: true }).getImageData(px, py, 1, 1).data;
        const hex = rgbToHex({ r: R, g: G, b: B });
        const role = nearestRole(hex);
        // Coordinates in the source image's own pixels, not the 400px working canvas
        const sx = Math.round(px * currentImgEl.naturalWidth / canvasEl.width);
        const sy = Math.round(py * currentImgEl.naturalHeight / canvasEl.height);
        const reading = `${role} · ${hex} · X${String(sx).padStart(4, '0')} Y${String(sy).padStart(4, '0')}`;
        lensChipEl.style.background = hex;   // the true colour; the glass above shows its virtual negative
        // New role under the lens: lock on and decode it in — but at most once
        // per DECODE_GAP, so a busy image can't keep the readout scrambled.
        // Between decodes the readout is plain text, updated in place.
        if (role !== lensReadoutEl.dataset.role && t - lastDecodeAt > DECODE_GAP) {
            lastDecodeAt = t;
            FX.decode(lensReadoutEl, reading, 220);
            lensEl.classList.remove('lock');
            void lensEl.offsetWidth;
            lensEl.classList.add('lock');
            lensReadoutEl.dataset.role = role;
            lensReadoutEl.dataset.reading = reading;
        } else if (reading !== lensReadoutEl.dataset.reading && t - lastDecodeAt > 240) {
            lensReadoutEl.textContent = reading;
            lensReadoutEl.dataset.role = role;
            lensReadoutEl.dataset.reading = reading;
        }
    }
    requestAnimationFrame(lensFrame);
}

function startLens() {
    const wasScanning = dropZoneEl.classList.contains('scanning');
    endScan();
    if (wasScanning) FX.split(dropZoneEl, 320);   // registration shift: the plates land, slip, settle
    dropZoneEl.classList.add('lensed');
    if (!lensRunning) { lensRunning = true; requestAnimationFrame(lensFrame); }
}

// main.js and register.js rendered once before these wrappers existed
renderSwatches();
if (!palette.isDefault) { renderStrip(palette.theme); writeFeature(palette, true); }

// The default palette is a real palette too: show it in the plates. The specimen
// strip waits for an object: it labels what is filed, and nothing is yet
if (palette.isDefault) {
    renderPlates(palette.theme);
    mag('headline-rule').style.setProperty('--headline-colour', palette.theme.primary);
}

// ---- Compact empty states ----
// The accession record stays folded until there is something to record, and
// FAVOURITES shrinks to one line while it is empty.
const recordCard = document.querySelector('.accession-card');
recordCard.classList.toggle('collapsed', palette.isDefault);
on('palette', next => { if (!next.isDefault) recordCard.classList.remove('collapsed'); });
// The record fills in before the palette lands; open it then too
on('deposit', () => recordCard.classList.remove('collapsed'));
const recordMore = mag('record-more');
recordMore.addEventListener('click', () => {
    const full = recordCard.classList.toggle('full');
    recordMore.setAttribute('aria-expanded', String(full));
    recordMore.textContent = full ? 'FOLD RECORD ▴' : 'FULL RECORD ▾';
});

const favoritesBlock = mag('favorites-block');
on('favorites', () => favoritesBlock.classList.toggle('is-empty', starred.length === 0));
renderFavorites();

// EXPORT menu: close after a choice, on Escape and on any click outside
const exportMenu = mag('export-menu');
exportMenu.querySelectorAll('.export-menu-list button').forEach(btn =>
    btn.addEventListener('click', () => setTimeout(() => { exportMenu.open = false; }, 900)));
document.addEventListener('click', e => { if (!exportMenu.contains(e.target)) exportMenu.open = false; });
document.addEventListener('keydown', e => { if (e.key === 'Escape') exportMenu.open = false; });

// ---- Address bar ----
// main.js mirrors the palette into #p=… so a link can be shared, but that made
// a reload reopen the last palette instead of a fresh page. Here the address
// stays clean: an incoming #p= link is opened once, then cleared, and the
// shareable link is built only when COPY LINK is pressed.
function shareLink(p) {
    const hexes = ROLE_KEYS[Object.keys(p.theme).length].map(k => p.theme[k].slice(1));
    return `${location.origin}${location.pathname}#p=${hexes.join('-')}`;
}
const clearHash = () => { if (location.hash) window.history.replaceState(null, '', location.pathname + location.search); };
updateHash = clearHash;
clearHash();

document.addEventListener('click', e => {
    const btn = e.target.closest && e.target.closest('#btn-copy-link');
    if (!btn) return;
    e.stopPropagation();   // replaces main.js's copy of location.href
    const label = btn.textContent;
    const done = text => { flagButton(btn, text, label); };
    if (!palette || palette.isDefault) { done('NOTHING TO SHARE YET'); return; }
    copyText(shareLink(palette)).then(() => done('COPIED'), () => done('COPY FAILED'));
}, true);
