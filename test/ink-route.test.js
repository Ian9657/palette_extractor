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

test('jelly junctions have a same-plane path and a reachable depth change', () => {
    const window = {};
    vm.runInNewContext(fs.readFileSync(require.resolve('../public/signal/jelly/route.js'), 'utf8'), {window});
    for (const i of [3, 5]) {
        const base = window.jellyRoute[i];
        const alternate = window.jellyAlternates[i];
        const prev = window.jellyRoute[i-1], next = window.jellyRoute[i+1];
        assert.equal(alternate[0], prev[0]);
        assert.equal(alternate[0], next[0]);
        assert.equal(Math.abs(base[0]-alternate[0]), 1);
        for (const path of [base, alternate]) {
            for (const [a,b] of [[prev,path],[path,next]]) {
                const rise = (a[3]+a[4]-b[3]-b[4])/2;
                const reach = 286*((785+Math.sqrt(785**2-2*1540*rise))/1540-.17);
                assert.ok((b[1]+b[2]-a[1]-a[2])/2 < reach);
            }
        }
    }
});

test('the near-plane shortcut connects landing three to both versions of landing six', () => {
    const window = {};
    vm.runInNewContext(fs.readFileSync(require.resolve('../public/signal/jelly/route.js'), 'utf8'), {window});
    const gold = window.jellyShortcut;
    const from = window.jellyRoute[2];
    assert.equal(gold[0], 0);
    assert.equal(gold[5][0][0], gold[1]);
    assert.equal(gold[5].at(-1)[0], gold[2]);
    for (const [a,b] of [[from,gold],[gold,window.jellyRoute[5]],[gold,window.jellyAlternates[5]]]) {
        assert.ok(Math.abs(a[0]-b[0]) <= 1);
        const rise = (a[3]+a[4]-b[3]-b[4])/2;
        const flight = (785+Math.sqrt(785**2-2*1540*rise))/1540;
        assert.ok((b[1]+b[2]-a[1]-a[2])/2 < 286*(flight-.17));
    }
});
