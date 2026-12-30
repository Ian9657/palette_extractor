# DESIGN.md

The design rules for Palette Extractor. **Read this before changing anything visual.** When a request conflicts with this file, say so instead of silently picking one; when the owner decides, update this file in the same change.

Owner: Ian9657. Design lead: Claude. Implementation may be done by Claude or Codex. The owner relays between them.

---

## 1. What this is

A photo goes in; it is **catalogued like an object in a magazine's register**: five-ish colours chosen by saliency, coverage and diversity, given roles, measured against each other, proofed and filed.

The page should let people *feel* harmony and opposition between colours — **without telling them what to feel**. No headings like "Harmony" or "Opposition"; only factual records, numbers and specimens. Meaning is discovered, never labelled.

Identity in one line: **a strictly typeset register, viewed through a night-city instrument.** The structure is a magazine; the screen-side objects carry the cyberpunk.

## 2. One edition

| Edition | Files | Status |
| --- | --- | --- |
| **New** (homepage) | `index.html`, `main.js`, `style.css`, `edition.css/js`, `proof.js`, `proof-worker.js`, `register.css/js`, `previews.js`, `cover.js`, `icon.svg`, `apple-touch-icon.png`, `follow.js`, `fx.js`, `pagefx.js`, `samples.js`, `color.js`, `decode.js` | The one living design. |

- The new edition has **one appearance**: the dark night-city register below. **No day/night switch, no second theme.** Remove theme branches rather than leaving dead ones (`[data-theme="day"]` rules, `editionCopy.day`, `setEdition`, the pre-paint theme script).

## 3. Principles (in priority order)

1. **The extracted colours are the protagonist.** Interface colour must never compete with data colour. If a screenshot makes you wonder "is that swatch data or decoration?", the interface is too loud.
2. **Structure is strict.** One 12-column grid; everything aligns to it. Tidy magazine typesetting — never collage, tape, stamps, tilted elements or scattered labels.
3. **Paper is calm, screens carry signal.** At rest the sheet has no glow, no grid pattern, no animated texture. Digital texture (scanlines, RGB split, decoding text, glow) lives on screen-side objects: the Fig. 1 lens, the scan line, floating previews. The only exception is an **event**: a section's first scroll-in, a new palette, a pressed control may mark the paper for ≤ 350 ms (§7, `pagefx.js`), then it is calm again.
4. **Motion is sharp, not soft.** Effects the owner rated 9+/10 are frame-skipped and short: decoding text, RGB split, stepped openings, a single registration shift. Slow drifting, floating parallax and soft halos were rated as redundant (3/10). Prefer `steps()` timing and ≤ 350 ms.
5. **Facts, not slogans.** Every word on the page is a record: numbers, names, dates, states. No mood copy ("KEEP MOVING"), no fake system chatter.
6. **Less, then less again.** Before adding an element, find one to remove. Each new element must answer: what record does it carry?

## 4. Grid and spacing

- Sheet max width 1200 px. Shared 12-column grid (`--cols`, `--gutter: 1.5rem`).
- Every row (masthead line, entries, colophon): **columns 1–3 = margin** (numeral, label, caption), **4–12 = body**.
- Intake body is a 9-column subgrid: figure 5, record 4.
- Spacing scale only: `--s1 .5rem · --s2 1rem · --s3 1.5rem · --s4 2rem · --s6 3rem · --s8 4rem`. No ad-hoc margins.
- Below 760 px the grid collapses to one column with the same rules. No horizontal page scroll at 390 px.

## 5. Type

- **Three families, three jobs:**
  - **Chakra Petch** (`--font-display`) — nameplate, headings, section numerals, panel titles, role names. Its chamfered corners are the page's cyberpunk voice in type.
  - **Space Grotesk** (`--font-text`) — body copy: standfirst, specimen sentences.
  - **IBM Plex Mono** — labels, numbers, captions, data readouts.
- No serif, no italic, no fourth font, no pixel/Japanese decorative type.
- Self-hosted in `public/fonts/` (Latin + Latin Extended; Chakra Petch 500/600/700, Space Grotesk variable, Plex Mono 400/600); the new edition sends no request to Google. The gallery still loads Google Fonts. A new weight means adding its file to `fonts/` and `fonts/fonts.css`.
- Scale tokens only: `--fs-display` (nameplate only), `--fs-title` (opener headline, entry numerals), `--fs-heading` (panel h2), `--fs-body`, `--fs-label` (12 px), `--fs-micro` (10 px, the floor).
- Mono labels: uppercase, letter-spacing 0.08–0.14em. Numbers: `font-variant-numeric: tabular-nums`.

## 6. Colour

### 6.1 Interface tokens (the only interface colours)

| Token | Value | Job | Rules |
| --- | --- | --- | --- |
| `--desk` | `#080D18` | space around the sheet | — |
| `--bg-color` | `#111927` | the sheet (blue-black) | — |
| `--surface` | `#1A2333` | quiet secondary fills | — |
| `--text-color` / `--border-color` | `#F5F0E8` | ink: text and structure lines | — |
| `--hairline` | `rgba(245,240,232,.18)` | 1 px dividers | — |
| `--signal` / `--signal-ink` | `#00E5FF` | **the system at work**: entry numerals, FIG. labels, off-register nameplate plate, registration marks, lens brackets, scan line | the only accent used for marks and small text |
| `--alert` + `--alert-ink` | `#F0EF00` on `#191C23` | **look here**: small state tags (FILED, AWAITING DEPOSIT), the lens readout and crosshair | always a tag with ink text; never text colour; never a large area |
| `--danger` | `#FF4655` | errors only: Fig. 1's caption when an image can't be deposited (IMAGE COULD NOT BE READ. / NOT AN IMAGE. / NOTHING TO READ: THE IMAGE IS FULLY TRANSPARENT.), a button whose action failed (COPY FAILED, EXPORT FAILED) for 1.5 s | never decorative; never a browser dialog |

- **Three accents, three jobs. Nothing else.** No pink/magenta, no second signal ("counter-signal"), no amber, no gradients as decoration.
- Glow (`drop-shadow` of `--signal`) only on screen-side objects (§3.3), max 4–5 px, never on the sheet or its frame.
- Contrast: small text ≥ 4.5:1 on the sheet; large marks ≥ 3:1.

### 6.2 Data colours

- Extracted colours appear **exactly as extracted** wherever they are data: COLOUR BAR, matrix, CVD strips, specimen strip, plate stack, proof, archive, cover. Themes never recolour, filter or blend them (no `mix-blend-mode` on data on the dark sheet).
- The opener's headline rule shows `theme.primary` — that is data, and the only data colour allowed in the masthead/opener chrome.

## 7. Motion and effects catalogue

All effects respect `prefers-reduced-motion: reduce` (off or instant) and are desktop-pointer only where they follow the cursor. Scripted effects check it themselves; a catch-all in `edition.css` makes every CSS transition and animation land at once, so a new effect is covered by default. The k-means playback in Fig. 1 (`main.js`) shows only the converged frame.

| Effect | Where | Spec |
| --- | --- | --- |
| Scan development | Fig. 1 while k-means runs | signal line sweeps down over MAX_ITER × FRAME_MS; above it the clustered twin |
| Registration shift | Fig. 1, once when an object is filed | `FX.split`, ~320 ms |
| Lens | Fig. 1 after filing | negative-glass `backdrop-filter`, signal brackets that snap (lock) on role change, yellow crosshair + readout `ROLE · #HEX · X0000 Y0000` showing the **true** colour; follows pointer (delay `mid`), drifts when idle |
| Decoded text | lens readout, preview captions | `FX.decode`, 220–320 ms, only when the value changes meaningfully |
| Floating previews | archive (source thumbnail), matrix (type specimen) | `follow.js` delays `slow 12 / mid 7`; stepped opening `steps(6)`; scanlines inside |
| Press run | the sheet, once per page load | marks (cyan layer snaps to register in 3 steps) → sheet surfaces (320 ms fade of its fill and frame, the run's one soft move — owner's call) while the plates are laid front to back with a kick (before this only the desk and marks show; never an empty frame) → nameplate (signal plate hits 0.22em off, steps back to register, `FX.split`) + EXTRACTOR decodes → mast line decodes, mast rule wipes `steps(6)` → body; each stage ≤ 320 ms, ~0.9 s in all; sheet contents hidden by a pre-paint `booting` class (failsafe reveal at 2.5 s); title cards wait for it |
| Title card | each entry, the first time it scrolls in | numeral decodes + `FX.split`; the panel h2 is cut in on an `--alert` card with `--alert-ink` text: wipe 3 steps, hold, wipe off 3 steps, 340 ms, once per page load |
| Sandevistan | COLOUR BAR, when a new palette lands (deposit, COLOURS, reroll, archive, hand edit) | the bar steps in from the left 18 px per 40 ms frame, leaving one solid afterimage per frame in the palette's own colours (most vivid first, max 4); then they drop out farthest first. Data colours exact, no filter on the swatches |
| Fringe | the control that was pressed (`.btn-export`, COLOURS label) | `FX.split`, 200 ms. Never on data colours |
| Tear | 04 Proof: the test card every 2–6 s while on screen; the plate stack once when taken apart and once when seated | 2–4 horizontal bands of every plate shift sideways together for three 70 ms frames, with `FX.split`; never per drag step |
| Error | Fig. 1's caption when an image can't be deposited; a button whose action failed (COPY FAILED, EXPORT FAILED) | the `--danger` words decode in (260–300 ms) under one `FX.split` — a lost signal; never on a data colour (a swatch's COPY FAILED stays plain) |
| Signal locked | 04 Proof, when the last plate seats | OSD plate SIGNAL LOCKED, flickers on, holds, gone in 0.6 s |
| Plate stack | under the sheet | one plate per extracted colour, exposed right/bottom; each plate eases on its own, front 0.585 → back 0.39; always z-below the sheet; opens to 1.95 × depth leaning away from the pointer. On a new palette the plates re-ink front to back, one per 40 ms frame, in a hard cut, each kicking out 6 px for two frames (`pagefx.js`) |

Adding a new effect requires: which screen-side object it belongs to, its duration, and what record it reveals. Effects without a record are cut.

**Touch previews.** With no hover, the archive and matrix previews open on one small screen fixed to the bottom of the viewport (`previews.js`, `.tap-screen`). It is a screen object, so it carries the full treatment: lens brackets, scanlines, a stepped cut-in of offset slices with channel split (0.34 s), decoded caption; while open, switching archive items slides the thumbnail strip and drops the signal instead of cutting in again. The matrix is for comparing many pairs in a row, so its specimen is quieter: a 0.16 s cut-in, then colours change at once with a 120 ms decoded caption. A tap only looks: RETRIEVE restores a palette, which keeps looking and choosing separate, as hover and click do on desktop.

**Icon.** `icon.svg` is a painter's palette on the sheet colour, with the nameplate's off-register cyan, the lens brackets and one torn band; under 24 px the brackets and tear drop out.

## 8. Page anatomy (new edition)

1. **Masthead** — mono line (VOL. 02 — edition name · ISSUE nnn · date), nameplate PALETTE with one off-register `--signal` plate, EXTRACTOR + "A REGISTER OF COLOUR", the page's **only** heavy double rule. The edition name appears once.
2. **01 Intake** — Fig. 1 (4:3 drop zone; controls COLOURS/REROLL directly under it; then SAMPLES: six Unsplash photographs, 1920 × 1440 in `public/samples/` with 256 px thumbnails in `public/samples/thumbs/` (the row shows them at most ~82 px wide, so 3× screens stay sharp); one click deposits one, `samples.js`) + opener: kicker, primary-colour rule, headline = primary colour's name, factual standfirst, accession record (folded until an object exists; once filed it shows FILE NO., SOURCE and CORRECTIONS, and FULL RECORD unfolds the rest).
3. **02 Specimen** — COLOUR BAR; actions: STAR, SAVE COVER, EXPORT ▾ (link, CSS, Tailwind, Figma). OKLCH line under each swatch.
4. **03 Relations** — contrast matrix (WCAG/APCA) with type-specimen hover; CVD strips in two columns.
5. **04 Proof** — the photo re-rendered as one anime cel in the palette's inks, separated into plates (§8.1). Archive and favourites follow, folded.
6. **Colophon** — fonts, method, sample credits.

Section names must be consistent: a label used in the margin is not repeated as the panel's h2.

### 8.1 04 Proof (`proof.js` on the page, `proof-worker.js` for the pixels)

- Apart, the K plate sits on a pale film (`--text-color`, up to 80 % as the stack opens): its ink is the palette's darkest and would vanish on the sheet. Its pixels don't change; seated, the film is gone.

**Framing**
- A photo: the 16:9 cut slides halfway from the centre toward its saliency; no zoom.
- A small source (longest side < 480 px: an icon, a logo) is an object, not a scene: shown whole at 80 % of the frame, centred on its own ground (the mean of its border). A transparent ground stays cut out — nothing is printed there and the sheet shows.

**The cel**
- Cels are decided on a guided-filter smooth (edge-preserving: straight edges stay straight). Patches under 0.04 % of the frame merge into their cel.
- The analysis runs at the source's own detail (480–1024 px wide), never on a blown-up small image. Soft-edge rings of in-between inks are cleared there by a mode filter (radius 1.5 source px); then each ink's coverage is enlarged smoothly and the strongest wins, so edges come out as clean curves.
- One hard shadow step in the next darker ink; screen tone where a gradient would have been; mid-tones with no ink of their own (a dim poster on a dark façade) print as a halftone of the lighter ink they lean towards, dot area = how far of the way there, capped at half the cell.
- Lines: outlines on cel boundaries only between inks ≥ 0.08 apart in OKLab (2 px on silhouettes); detail strokes ≥ 30 px from a difference of Gaussians on lightness (the line half of XDoG), never right beside an outline.
- Composite: chromatic fringe on the brightest cel, tone glow around the most vivid one, Sandevistan echoes of the one main subject toward the open side — not when the subject spans > 45 % of the frame, never on an object.
- Drawn near the frame's device pixels (960–1920 wide), every size scaled from the 960 baseline.

**Separation**
- Film EJECT (2026-12-30; the previous version is `?eject=classic`, `proof-classic.js`): one plate per extracted ink; the line work rides on the darkest ink's plate (no K plate of the same colour). Every pixel is on exactly one plate. Shadow, tone and light-tone inks keep to the pixel's hue family (≈ 50°, greys free); no echoes, fringe or glow in the pixels. Every plate is cut from the photo and the extracted palette; the shown theme only inks it, so INVERT ⇄ REVERT re-inks the same films (line work stays with the extracted darkest ink; order and screen angles unchanged). The classic cut still re-cuts by the shown inks.
- Apart: each plate is a slab of clear film (flat smoked base, 1 px ink edge, flat sides, two registration punches, a hard floor shadow), its film a halftone of how much of that ink the photo holds, printed only on its own shapes and within one screen pitch of them (likeness alone spread an ink over regions printed in another), own screen angle, faint flat and crisp contour. Tag = a chip of its ink. Stacked by area, most at the back; fitted inside the frame. Under the frame, one ink chip per plate, and one plain line: `N FILMS · ONE PER COLOUR · MOST · LEAST · OUTLINES` (the classic REV · SEED · COVER · LINE stays for `?eject=classic`): hover lifts that plate and the hint reads `#HEX · X% OF THE PHOTO`; click pulls it out.
- Motion is hard, like the COLOUR BAR: 40 ms frames on one timeline in two beats. TURN: the proof turns as one block (films 6 % of a gap apart) and steps back to the last plate's place. DEAL: the colours come off its top one at a time and move forward to their slots (the last plate never moves), fast out, two-frame 6 px kick on landing; back, they restack (short knock), the block turns face on, the inks close into register (1.6 % hit, `FX.split`). Drag scrubs the timeline, a fling keeps its speed. Each moving frame leaves a solid silhouette of the ink (max 4), dropped farthest first once it stops. SIGNAL LOCKED is the corner OSD plate (top-left), never over the centre.
- Click a chip (or 1–9) to pull a plate out as a poster: the rest are cut away; the film settles into the poster in a 0.28 s fade; ground = paper for an ink under 1.9:1 on the sheet, else the desk; ink grain; caption = one top-left OSD line (chip, hex, share). Poster → poster (chip, ← →): a scan head crosses the frame in 0.52 s (eased; → left to right, ← back): a 2 px line of the new ink with 24 px ticks, a slit of the new colour's silhouette ahead of it jittering in 40 ms steps, and an OSD tag decoding its hex; behind it the new poster whole, ahead the old one in place, which leaves once covered. PHOTO: the ground thins over 0.6 s and the photo rises behind the dots. Motion is hard, appearing is soft. Click/Esc returns.
- Hover a separated plate or its tag to see the clean ink over the same faint photographic crop. The face-on view ignores pointer events so it never intercepts a drag. A short scan follows the direction of travel, disabled under reduced motion.
- `◐ INVERT PROOF ⇄ REVERT PROOF` (above the frame) shows the palette's derived opposite-lightness mode in the proof; it names its action, never a page theme (there is no day/night).
- Static. One EJECT ⇄ REASSEMBLE button (or drag) separates the plates in steps; the frame is also a keyboard slider (Enter/Space = EJECT ⇄ REASSEMBLE, ←/→ one step, Home seated, End fully apart; `aria-valuenow` = step); the stack always stays inside the frame. Tags are OSD plates (Chakra Petch on `--alert-ink`, 1 px `--signal` border).

**No cut yet: the test card** (owner's call, 2026-10-23)
- SMPTE colour bars laid out in the palette's own inks, falling in lightness left to right as SMPTE bars do, each with its hex; reverse castellations, bottom blocks and a PLUGE strip in SMPTE proportions.
- An OSD plate NO SIGNAL DETECTED (Chakra Petch) with the state as a small yellow tag: AWAITING DEPOSIT / SOURCE NOT KEPT / DEVELOPING (the card stays up until the worker's cut arrives).
- It counts as a screen (§3.3): static scanlines. EJECT is disabled; dragging and keys do nothing.

**Performance**
- All pixel work runs in `proof-worker.js`, so the page never freezes; the page only frames the photo, sends it once, and lays the plates that come back.
- A worker may run on a slow core (≈ 5× slower on Apple Silicon): keep the working size ≤ 1024 wide, saliency at quarter size, and fast paths where neighbours agree. A new cut takes ~2–3 s there.

## 8.2 Versions

There are no releases: the site has one address and every push is the current version, so nobody installs or upgrades anything. What can change for a visitor is the record: the same file giving a different palette. So the nameplate's `VOL.` counts the rules a record is filed under.

- Move to the next `VOL.` only when the same file would get a different record: a change to `js/decode.js` or the extraction in `js/color.js`, which is also what makes `test/records.json` need `UPDATE_RECORDS=1`.
- Styles, effects, tools and bug fixes that leave the records alone don't count.

## 9. Rejected — do not reintroduce

- Day/night switch and any second theme for the new edition.
- Pink/magenta (any role), acid green, amber accents, "counter-signal".
- Whole-sheet grid pattern, whole-sheet glow, soft halos on the frame.
- Outer-frame experiments: chamfered corners with bezels, trim marks, slug rails, holographic parallax layers, depth rails, extruded/faceted slabs (all rejected; the experiments were deleted).
- Decorative text outside the content: vertical rails, mood phrases, fake HUD chatter, Japanese decorative type.
- Serif or italic type ("花体"); a fourth typeface.
- Hand-made collage props: tape, staples, rubber stamps, scissor cuts, tilted cards.
- Labelling meaning ("Harmony", "Opposition" rooms).
- Glitching the whole page or glitching continuously.

## 10. Working agreement (for every agent)

1. **Read this file first.** Quote the section you rely on when you make a judgement call.
2. Small changes may go straight to `main`. Bigger ones (algorithms, refactors) go on a branch; tell the owner the branch name and push only after the owner says so ("推"). Push several commits **one at a time**, waiting for each Cloudflare build to finish (`git push origin <sha>:main`).
3. Commit messages: imperative subject ≤ 60 chars, a short body on *why*. **No `Co-Authored-By` or other attribution trailers** — the owner is the sole contributor.
4. One agent edits at a time. Don't touch files outside the task.
5. Before handing back: `npm test` passes (colour logic and the proof worker) and, after a change to extraction or the proof, `npm run edge`; for a visual change, `npm run shots` before and after and `npm run compare` (README › Tests); the page loads with no console errors at 1400 px and 390 px; no horizontal scroll at 390 px; real pointer clicks hit their targets (check `elementFromPoint`, not just DOM state).
6. Hand-back note: what changed, which files, how it was verified, anything left open.
7. Changing the algorithm in `color.js`: run the 15-image comparison in `regression/gallery.html` against the saved baseline (salient recall, max chroma, mean error) and report it. Don't make any image clearly worse.

## 11. Review checklist (used to accept a change)

- [ ] Data colours are the most saturated thing on screen; interface uses only §6.1 tokens in their jobs.
- [ ] Nothing glows, moves or textures on the paper at rest; event effects follow §7.
- [ ] Everything sits on the grid; spacing uses tokens; type uses scale tokens.
- [ ] No new words that aren't records.
- [ ] Motion is short, stepped, and tied to an event or a screen object.
- [ ] No dead code left from removed options.
- [ ] §10.5 checks pass.

**Copy.** Plain words with a light scan/signal voice (SCAN RECORD, FILE NO., SCANNING, SIGNAL LOCKED). No museum or programmer terms in the UI (accession, condition, seed, localStorage, protan); a technical value keeps a tooltip saying what it is (the OKLCH line, the PROTAN/DEUTAN/TRITAN rows). Shares say what they are of: the source photo (top) or the proof (04).
