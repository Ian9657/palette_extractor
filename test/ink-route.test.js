const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {noise} = require('../tools/ink-route');

test('jelly landings retain sampled contours and their original approach centres', () => {
    const window = {};
    vm.runInNewContext(fs.readFileSync(require.resolve('../public/signal/jelly/route.js'), 'utf8'), {window});
    const route = window.jellyRoute;
    assert.deepEqual(Array.from(route, ([,l,r]) => (l+r)/2), [142,232,324,410,490,570,676,798]);
    for (const [,l,r,a,b,points] of route) {
        assert.equal(points.find(([x]) => x === l)[1], a);
        assert.equal(points.find(([x]) => x === r)[1], b);
        assert.ok(points.some(([x,y]) => x > l && x < r && y !== a+(b-a)*(x-l)/(r-l)));
        assert.ok(points.every(([x],i) => !i || x > points[i-1][0]));
    }
});

test('noise needs a cluster of small disconnected ink islands in the chosen plate', () => {
    const masks = {primary:Buffer.alloc(1280*720), text:Buffer.alloc(1280*720)};
    const dot = (x,y) => masks.primary.fill(255,y*1280+x,y*1280+x+4);
    dot(387,248);
    assert.deepEqual(noise(masks), []);
    dot(390,255);
    dot(382,241);
    const [hazard] = noise(masks);
    assert.equal(hazard.z, 2);
    assert.equal(hazard.dots.length, 3);
    for(let y=240;y<260;y++)masks.primary.fill(255,y*1280+380,y*1280+400);
    assert.deepEqual(noise(masks), []);
});
