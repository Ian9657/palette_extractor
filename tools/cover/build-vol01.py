# Builds vol01.svg, the VOL. 01 cover, on VOL. 01's own design rules
# (public/vol/01/style.css), at 1 CSS px = 1.5 cover units:
#   ink #1A1A1A on paper #F5F0E8; the default palette's red #EF4444 and blue
#   #3B82F6; the contrast matrix's yellow #E8C840; the icon's own colours on
#   the figure's head. Lines 1px / 2px / 3px -> 1.5 / 3 / 4.5. Hard shadow
#   4px -> 6. Nameplate: Space Grotesk 700, -0.05em, caps on the top margin.
#   Grid headers as the matrix's th (Space Grotesk 700, 0.7rem, +0.02em);
#   readings as matrix cells (value 0.85rem, badge 0.6rem +0.05em, 1px rule);
#   the picked seat framed as the drop zone (2px dotted, 20px 3px crop marks),
#   its row and column hatched like the matrix's own diagonal.
# One grid: 56 margins, twelve 64 columns on 20 gutters; a seat spans two
# columns, seats sit three columns apart across and down (252).
#   python3 tools/cover/build-vol01.py && node tools/cover/render.js tools/cover/vol01.svg out.png
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
FIG = open(os.path.join(HERE, 'figure.path')).read().strip()
FS = float(sys.argv[1]) if len(sys.argv) > 1 else 270.1   # its ink, optically spaced, spans the measure (measured: 3.658 x size)

S = 1.5                      # cover units per CSS px
INK, PAPER, RED, BLUE, YEL = '#1A1A1A', '#F5F0E8', '#EF4444', '#3B82F6', '#E8C840'
L1, L2, L3 = 1*S, 2*S, 3*S   # the site's 1px / 2px / 3px
# Three weights, so structure, content and information read apart:
FRAME = 3*S                  # seat frames: structure (3px)
CURVE = 3.6                  # the drawing inside them: content
TAGLINE = 2*S                # reading cells' borders (2px, the site's border)
GUIDE_DOT, GUIDE_MARK = 1*S, 2*S   # the picked seat's guides: information (1px, 2px)
SH = 14                      # the figure's hard shadow, as the owner set it
GAP = 4                      # paper left between the figure (and its shadow) and what it passes over
TAG_SH = 3*S                 # readings: VOL. 01's 3px offset (history chips)
REM = 16*S

W, H, M, G = 1100, 1430, 56, 20
CW = (W - 2*M - 11*G) / 12
U = CW + G
k = (2*CW + G) / 164
STEP = 3*U
seat_w, seat_h = 2*CW + G, 145*k
rect_top, rect_h = 43*k, 102*k
TAG_H = 0.5*REM + 0.85*REM + 2*S + 0.6*REM + 0.5*REM
TAG_GAP = 12
top = H - M - (3*STEP + seat_h + TAG_GAP + TAG_H + TAG_SH)   # the last reading ends on the bottom margin
cols = [M + i*STEP for i in range(3)]
rows = [top + j*STEP for j in range(4)]
base = M + 0.70*FS                           # caps on the top margin
FX = 450
FY = 107 - (487.1 - top)          # the hand stays in the picked seat as the grid moves
PICK = (2, 3)

def reading(x, y, value, badge, fill):
    """a matrix cell hung from the seat's bottom edge"""
    h = 0.5*REM + 0.85*REM + 2*S + 0.6*REM + 0.5*REM
    return f'''  <g transform="translate({x:.1f} {y:.1f})">
    <rect x="{TAG_SH}" y="{TAG_SH}" width="{seat_w:.1f}" height="{h:.1f}" fill="{INK}"/>
    <rect width="{seat_w:.1f}" height="{h:.1f}" fill="{fill}" stroke="{INK}" stroke-width="{TAGLINE}"/>
    <text x="{seat_w/2:.1f}" y="{0.5*REM + 0.85*REM*0.78:.1f}" text-anchor="middle" font-family="IBM Plex Mono" font-weight="600" font-size="{0.85*REM:.1f}" fill="{INK}">{value}</text>
    <text x="{seat_w/2:.1f}" y="{0.5*REM + 0.85*REM + 2*S + 0.6*REM*0.78:.1f}" text-anchor="middle" font-family="IBM Plex Mono" font-weight="600" font-size="{0.6*REM:.1f}" letter-spacing="{0.05*0.6*REM:.2f}" fill="{INK}" opacity="0.8">{badge}</text>
  </g>
'''

seats = ''.join(
    f'  <use href="#seat" transform="translate({x:.1f} {y:.1f}) scale({k:.4f})"/>\n'
    for j, y in enumerate(rows) for i, x in enumerate(cols) if (j+1, i+1) != PICK)

TH = dict(font_family='Space Grotesk', size=0.7*REM, ls=0.02*0.7*REM)
def th(x, y, t, anchor='start', rot=False, mark=False):
    sw = 12*S
    tr = f'translate({x:.1f} {y:.1f})' + (' rotate(-90)' if rot else '')
    box = f'<rect x="{-sw/2 if anchor=="middle" else 0:.1f}" y="{-0.7*REM*0.7 - sw - 6:.1f}" width="{sw}" height="{sw}" fill="{RED}" stroke="{INK}" stroke-width="{L1}"/>' if mark else ''
    return (f'  <g transform="{tr}">{box}<text text-anchor="{anchor}" font-family="Space Grotesk" font-weight="700" '
            f'font-size="{TH["size"]:.1f}" letter-spacing="{TH["ls"]:.2f}" fill="{INK}">{t}</text></g>\n')
heads = ''.join(th(x + seat_w/2, top - 18, f'C{i+1:02d}', 'middle', mark=(i+1 == PICK[1])) for i, x in enumerate(cols))
heads += ''.join(th(M - 14, y + rect_top + rect_h/2, f'R{j+1:02d}', 'middle', rot=True) for j, y in enumerate(rows))
_sw = 12*S; _yc = rows[PICK[0]-1] + rect_top + rect_h/2
heads += f'  <rect x="{M - 14 - 0.7*REM*0.35 - _sw/2:.1f}" y="{_yc - 18 - 6 - _sw:.1f}" width="{_sw}" height="{_sw}" fill="{RED}" stroke="{INK}" stroke-width="{L1}"/>\n'

hy = top - 18 - 0.7*REM*0.7 - 12*S - 12        # the hatch starts above the headers
px, py = cols[PICK[1]-1], rows[PICK[0]-1]
hatch = (f'  <rect x="{px:.1f}" y="{hy:.1f}" width="{seat_w:.1f}" height="{rows[-1] + seat_h - hy:.1f}" fill="url(#self)"/>\n'
         f'  <rect x="{M - 32:.1f}" y="{py + rect_top:.1f}" width="{px - M + 32:.1f}" height="{rect_h:.1f}" fill="url(#self)"/>\n')

tags = ''.join(reading(cols[c-1], rows[r-1] + seat_h + TAG_GAP, '#1A1A1A', f'R{r:02d} C{c:02d}', YEL)
               for r, c in [(1, 2), (3, 1), (4, 3)])
tags += reading(px, py + seat_h + TAG_GAP, '#EF4444', f'R{PICK[0]:02d} C{PICK[1]:02d}', RED)

ry0 = py + rect_top
cm = 20*S
marks = (f'  <rect x="{px:.1f}" y="{ry0:.1f}" width="{seat_w:.1f}" height="{rect_h:.1f}" fill="none" stroke="{INK}" stroke-width="{GUIDE_DOT}" stroke-dasharray="0 5" stroke-linecap="round"/>\n'
         f'  <path fill="none" stroke="{INK}" stroke-width="{GUIDE_MARK}" d="'
         f'M{px-L3/2:.1f} {ry0-L3/2+cm:.1f}V{ry0-L3/2:.1f}H{px-L3/2+cm:.1f} '
         f'M{px+seat_w+L3/2-cm:.1f} {ry0-L3/2:.1f}H{px+seat_w+L3/2:.1f}V{ry0-L3/2+cm:.1f} '
         f'M{px-L3/2:.1f} {ry0+rect_h+L3/2-cm:.1f}V{ry0+rect_h+L3/2:.1f}H{px-L3/2+cm:.1f} '
         f'M{px+seat_w+L3/2-cm:.1f} {ry0+rect_h+L3/2:.1f}H{px+seat_w+L3/2:.1f}V{ry0+rect_h+L3/2-cm:.1f}"/>\n')

figm = f'matrix(.72 0 .069 .7 {FX} {FY})'
svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="1000" height="1300">
<!-- VOL. 01 cover. Generated by build-vol01.py: change that, not this. -->
<defs>
  <path id="head" d="M67 54C53 42 46 19 62 6C76 -5 103 0 103 17C103 32 84 49 67 54Z"/>
  <g id="seat">
    <rect y="43" width="164" height="102" fill="none" stroke="{INK}" stroke-width="{FRAME/k:.3f}"/>
    <path d="M0 128C7 83 35 69 67 53C84 68 114 65 127 92S143 119 164 119" stroke="{INK}" stroke-width="{CURVE/k:.3f}" fill="none"/>
    <use href="#head" fill="{INK}"/>
  </g>
  <clipPath id="card"><rect y="43" width="164" height="102"/></clipPath>
  <path id="shirt" d="M2 143V116C4 79 31 67 67 54C79 65 105 66 124 87L116 65Q111 56 115 42Q116 32 98 26L98 19Q126 29 122 45Q119 53 126 60L150 94C165 121 150 143 125 143Z"/>
  <path id="fig" transform="{figm}" d="{FIG}"/>
  <pattern id="self" patternUnits="userSpaceOnUse" width="{6*S}" height="{6*S}" patternTransform="rotate(45)">
    <rect x="{3*S}" width="{3*S}" height="{6*S}" fill="#000" fill-opacity="0.035"/>
  </pattern>
  <mask id="notfig" maskUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}">
    <rect width="{W}" height="{H}" fill="#fff"/>
    <g fill="#000" stroke="#000" stroke-width="9" stroke-linejoin="round"><use href="#fig"/></g>
  </mask>
  <mask id="under" maskUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}">
    <rect width="{W}" height="{H}" fill="#fff"/>
    <g fill="#000" stroke="#000" stroke-width="9" stroke-linejoin="round"><use href="#fig"/></g>
    <g transform="translate({SH} {SH})" fill="#000" stroke="#000" stroke-width="9" stroke-linejoin="round"><use href="#fig"/></g>
  </mask>
  <mask id="clear" maskUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}">
    <rect width="{W}" height="{H}" fill="#fff"/>
    <g fill="#000" stroke="#000" stroke-width="{9 + 2*GAP}" stroke-linejoin="round"><use href="#fig"/></g>
    <g transform="translate({SH} {SH})" fill="#000" stroke="#000" stroke-width="{9 + 2*GAP}" stroke-linejoin="round"><use href="#fig"/></g>
  </mask>
</defs>

<rect width="{W}" height="{H}" fill="{PAPER}"/>

<text id="mast" mask="url(#clear)" x="{M - 0.0653*FS:.1f}" y="{base:.1f}" font-family="Space Grotesk" font-weight="700" font-size="{FS:.1f}" letter-spacing="{-0.05*FS:.2f}" fill="{INK}">P<tspan dx="0">A</tspan><tspan dx="-3">L</tspan><tspan dx="-4">E</tspan><tspan dx="3">T</tspan><tspan dx="6">T</tspan><tspan dx="-4">E</tspan></text>

<!-- the picked seat's row and column, hatched like the matrix's own diagonal -->
<g mask="url(#under)">
{hatch}</g>
<!-- grid headers, as the matrix's -->
<g mask="url(#under)">
{heads}</g>
<!-- the class -->
<g mask="url(#under)">
{seats}</g>
<!-- readings, as matrix cells -->
<g mask="url(#under)">
{tags}</g>

<!-- R{PICK[0]:02d} C{PICK[1]:02d}: the picked seat -->
<g mask="url(#under)">
<g transform="translate({px:.1f} {py:.1f}) scale({k:.4f})">
  <use href="#shirt" fill="{RED}" clip-path="url(#card)"/>
</g>
  <g transform="translate({px:.1f} {py:.1f}) scale({k:.4f})"><use href="#head" fill="{INK}"/></g>
{marks}</g>

<!-- the figure, overprinted; its shadow cut away beneath it -->
<g mask="url(#notfig)"><g transform="translate({SH} {SH})" fill="{INK}" stroke="{INK}" stroke-width="9" stroke-linejoin="round"><use href="#fig"/></g></g>
<g fill="{BLUE}" stroke="{BLUE}" stroke-width="9" stroke-linejoin="round"><use href="#fig"/></g>
<!-- the icon's dots, laid out as on the icon: its palette (x 4-60, y 5-58.5)
     mapped onto the head (x 585-778, y 92-290); one ink line, the site's 2px -->
<g transform="{figm}" stroke="{INK}" stroke-width="{L2/0.71:.2f}">
  <circle cx="630" cy="166" r="18" fill="#EF4444"/>
  <circle cx="675" cy="131" r="18" fill="#EAB308"/>
  <circle cx="726" cy="140" r="18" fill="{PAPER}"/>
  <circle cx="744" cy="188" r="13.5" fill="#10B981"/>
  <ellipse cx="640" cy="233" rx="17" ry="14.5" fill="{PAPER}"/>
</g>

<!-- the date, as VOL. 01's small heads (1.15rem), on the measure and the bottom margin -->
<g fill="{INK}" font-family="Space Grotesk" font-weight="700" font-size="{1.5*REM:.1f}" letter-spacing="{-0.02*1.5*REM:.2f}" text-anchor="end">
  <text x="{W-M+0.06*1.5*REM:.1f}" y="{H-M-1.5*REM*1.0:.1f}">VOL. 01</text>
  <text x="{W-M+0.06*1.5*REM:.1f}" y="{H-M:.1f}">APR 2026</text>
</g>
</svg>
'''
open(os.path.join(HERE, 'vol01.svg'), 'w').write(svg)
