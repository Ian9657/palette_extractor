const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const source = readFileSync(require.resolve('../public/signal/trace.js'),'utf8');
const tracer = import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));

// Known boundaries, deliberately displaced from the search window centre.
function fixture(height, noise, hair) {
  const pixels = new Uint8ClampedArray(1280*720*4);
  let seed=33;
  for(let x=540;x<=740;x++) for(let y=300;y<=420;y++) {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    const value=(seed/2**32-.5)*noise;
    const below=y>=height(x);
    const base=below?[26,28,38]:[68,65,78];
    const stray=hair && y===Math.round(360+4*Math.sin(x*.19));
    for(let c=0;c<3;c++) pixels[4*(1280*y+x)+c]=stray?200:base[c]+value;
  }
  return pixels;
}

for(const [name,height,noise,hair] of [
  ['sloping branch',x=>355+.31*(x-640),0,false],
  ['dark fur',x=>347+.004*(x-640)**2,24,true],
  ['head silhouette',x=>354+.006*(x-640)**2,18,false]
]) {
  test('trace '+name,async t=>{
    const {tracePixels}=await tracer;
    const [[,,,,,points]]=tracePixels(fixture(height,noise,hair),0,[[0,320,180,60]]);
    const errors=points.map(([x,y])=>Math.abs(y-height(x)));
    const mean=errors.reduce((a,b)=>a+b,0)/errors.length;
    t.diagnostic('Mean absolute error '+mean.toFixed(2)+' px');
    assert(mean<2);
    assert(Math.max(...errors)<6);
  });
}
