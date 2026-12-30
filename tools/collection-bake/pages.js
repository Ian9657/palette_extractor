// The pages printed inside each volume's cover on the shelf: how the volume's
// page looks as it opens (what the shelf's camera arrives at, so the real page
// carries on from it) and once it is up (what the camera pulls back from on the
// way out). For a desktop and a phone, at the cover's proportions (20 × 26):
// the camera fills the screen's width with the page, its top at the top.
//   node tools/collection-bake/pages.js   → public/collection/page-{0,1}-{open,full}-{d,m}.webp
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');
const { start } = require('../serve.js');
const { execFileSync } = require('node:child_process');

const OUT = path.join(__dirname, '../../public/collection');
const SIZES = { d: { width: 1440, height: Math.round(1440 * 26 / 20), deviceScaleFactor: 1 },
                m: { width: 390, height: Math.round(390 * 26 / 20), deviceScaleFactor: 2, isMobile: true, hasTouch: true } };

(async () => {
    const server = await start();
    const browser = await chromium.launch();
    for (const [size, ctx] of Object.entries(SIZES)) {
        for (const [vol, url] of [[0, 'vol/01/'], [1, 'vol/02/']]) {
            for (const state of ['open', 'full']) {
                const { width, height, ...rest } = ctx;
                const page = await (await browser.newContext({ viewport: { width, height }, ...rest })).newPage();
                await page.goto(server.url + url, { waitUntil: 'networkidle' });
                await page.waitForTimeout(3000);   // past VOL. 02's press run and VOL. 01's develop
                if (state === 'open') {
                    if (vol === 1) await page.evaluate(() => { document.documentElement.className = 'booting boot-marks'; });
                    else await page.addStyleTag({ content: '.header-section, .main-section { animation: none !important; opacity: 0 !important; }' });
                    await page.waitForTimeout(500);
                }
                const png = path.join(OUT, `.page-${vol}-${state}-${size}.png`), webp = png.replace('/.', '/').replace('.png', '.webp');
                await page.screenshot({ path: png });
                execFileSync('python3', ['-c', `from PIL import Image; Image.open('${png}').convert('RGB').save('${webp}', quality=84, method=6)`]);
                fs.unlinkSync(png);
                console.log(path.basename(webp), Math.round(fs.statSync(webp).size / 1024) + ' KB');
                await page.close();
            }
        }
    }
    await browser.close(); server.close();
})();
