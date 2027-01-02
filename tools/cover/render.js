// Renders a cover SVG to a 2000 × 2600 PNG with the site's own fonts (each volume's).
//   node tools/cover/render.js tools/cover/vol01.svg out.png
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const [src, out] = process.argv.slice(2);
const fonts = path.join(__dirname, '../../public/fonts');
const face = (family, file, weight) =>
    `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${
        fs.readFileSync(path.join(fonts, file)).toString('base64')}) format('woff2');}`;
const css = face('Space Grotesk', 'space-grotesk-latin.woff2', '300 700') +
    face('IBM Plex Mono', 'ibm-plex-mono-latin-400.woff2', 400) +
    face('IBM Plex Mono', 'ibm-plex-mono-latin-600.woff2', 600) +
    face('Chakra Petch', 'chakra-petch-latin-600.woff2', 600) +
    face('Chakra Petch', 'chakra-petch-latin-700.woff2', 700);

(async () => {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 2 });
    await page.setContent(`<!DOCTYPE html><style>${css}html,body{margin:0}svg{display:block}</style>${
        fs.readFileSync(src, 'utf8')}`);
    await page.evaluate(() => document.fonts.ready);
    const w = await page.evaluate(() => {
        const b = document.getElementById('mast').getBBox();
        return [Math.round(b.x), Math.round(b.width)];
    });
    console.log('masthead x, width:', w);
    await page.screenshot({ path: out });
    await browser.close();
})();
