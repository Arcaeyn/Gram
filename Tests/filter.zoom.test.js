// Pinch to zoom on post photos and profile photos.
// Needs jsdom: npm install jsdom, then: node Tests/filter.zoom.test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const read = (name) => fs.readFileSync(path.join(__dirname, '../Unscroll/Resources', name), 'utf8');
const config = { followingFeed: false, hideSuggested: true, hideAds: true, hideFeedReels: true, allowDMReels: true, blockExplore: true, hideAppBanners: true };

const dom = new JSDOM(`<!doctype html><html><head></head><body><main role="main">
  <article><header><a href="/friend/"><img id="avatar" alt="friend's profile picture" src="https://cdn.example/a.jpg"></a></header>
  <div id="media"><img id="photo" alt="" src="https://cdn.example/p.jpg"><div id="tapcatcher"></div></div></article>
  <img id="icon" src="https://cdn.example/i.png">
</main></body></html>`, { url: 'https://www.instagram.com/', runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
const { window } = dom;
const doc = window.document;
window.webkit = { messageHandlers: { unscroll: { postMessage: () => {} } } };
const rects = { avatar: [12, 60, 32, 32], photo: [0, 100, 390, 488], icon: [300, 20, 16, 16], tapcatcher: [0, 100, 390, 488] };
for (const [id, [x, y, w, h]] of Object.entries(rects)) {
  doc.getElementById(id).getBoundingClientRect = () => ({ left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, x, y });
}
let under = [];
doc.elementsFromPoint = () => under;
window.eval(read('rules.js'));
window.eval(read('filter.js').replace('__UNSCROLL_CONFIG__', JSON.stringify(config)));

const touch = (type, points) => {
  const e = new window.Event(type, { bubbles: true, cancelable: true });
  const list = points.map(([clientX, clientY]) => ({ clientX, clientY }));
  Object.defineProperty(e, 'touches', { value: list });
  doc.getElementById('tapcatcher').dispatchEvent(e);
  return e;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const ok = (name) => { passed++; console.log('✓', name); };

(async () => {
  await wait(150);
  // A post photo, under Instagram's tap-catching layer.
  under = [doc.getElementById('tapcatcher'), doc.getElementById('photo'), doc.getElementById('media')];
  const start = touch('touchstart', [[150, 300], [240, 300]]);
  assert.equal(start.defaultPrevented, true, 'the page does not get the pinch');
  const layer = doc.getElementById('unscroll-zoom');
  assert.ok(layer, 'a zoom layer appears');
  assert.equal(layer.querySelector('img').src, 'https://cdn.example/p.jpg');
  touch('touchmove', [[105, 300], [285, 300]]); // fingers twice as far apart
  assert.match(layer.querySelector('img').style.transform, /scale\(2\)/);
  touch('touchend', [[105, 300]]);
  await wait(300);
  assert.equal(doc.getElementById('unscroll-zoom'), null, 'it springs back and goes away');
  assert.equal(doc.getElementById('photo').style.visibility, '');
  ok('pinching a post photo zooms it and springs back');

  under = [doc.getElementById('avatar')];
  touch('touchstart', [[20, 70], [30, 80]]);
  assert.ok(doc.getElementById('unscroll-zoom'), 'profile photos zoom too, even small ones');
  touch('touchend', []);
  await wait(300);
  ok('pinching a profile photo zooms it');

  under = [doc.getElementById('icon')];
  const e = touch('touchstart', [[305, 25], [310, 30]]);
  assert.equal(doc.getElementById('unscroll-zoom'), null, 'icons are left alone');
  assert.equal(e.defaultPrevented, false);
  const one = touch('touchstart', [[150, 300]]);
  assert.equal(one.defaultPrevented, false, 'one finger (scrolling, taps) is never touched');
  ok('icons and one-finger touches are left alone');

  console.log(`\n${passed} passed`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
