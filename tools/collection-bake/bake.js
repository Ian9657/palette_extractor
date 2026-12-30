// Renders the collection's backdrop with bake.html on this machine's GPU and
// writes it as a PNG (convert it to public/collection/corner.webp).
// node tools/collection-bake/bake.js [out.png] [height px] [frames] [exposure] [aspect] [scene.json]
// Width is 2.4 × height: the page shows it at full height, centred, so any
// window up to 2.4:1 is covered. Each frame adds 4 samples per pixel.
const path = require('node:path'), fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
    const [out = 'corner.png', h = '1200', frames = '100', exposure = '1.0', aspect = '2.4', sceneFile] = process.argv.slice(2);
    const H = +h, W = Math.round(H * +aspect);
    const over = sceneFile ? JSON.parse(fs.readFileSync(sceneFile, 'utf8')) : null;
    const browser = await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
    const page = await browser.newPage();
    page.on('console', m => console.log('page:', m.text()));
    await page.goto('file://' + path.join(__dirname, 'bake.html'));
    const t0 = Date.now();
    const url = await page.evaluate(([W, H, f, e, o]) => window.bake(W, H, f, e, o), [W, H, +frames, +exposure, over]);
    fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
    console.log(`${W}×${H}, ${frames * 4} spp, ${((Date.now() - t0) / 1000).toFixed(1)} s → ${out}`);
    await browser.close();
})();
