// Home feed while scrolling: posts that load in are judged before they paint, Instagram's
// re-rendered copies are hidden from memory, and hiding a post above you doesn't move the page.
// Needs jsdom: npm install jsdom, then: node Tests/filter.feed.test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const read = (name) => fs.readFileSync(path.join(__dirname, '../Unscroll/Resources', name), 'utf8');
const config = { followingFeed: false, hideSuggested: true, hideAds: true, hideFeedReels: true, allowDMReels: true, blockExplore: true, hideAppBanners: true };

const dom = new JSDOM('<!doctype html><html><head></head><body><main role="main"><div id="feed"></div></main></body></html>', {
  url: 'https://www.instagram.com/', runScripts: 'outside-only', virtualConsole: new VirtualConsole()
});
const { window } = dom;
const doc = window.document;
window.webkit = { messageHandlers: { unscroll: { postMessage: () => {} } } };
const scrolls = [];
window.scrollBy = (x, y) => scrolls.push(y);
window.eval(read('rules.js'));
window.eval(read('filter.js').replace('__UNSCROLL_CONFIG__', JSON.stringify(config)));

const feed = doc.getElementById('feed');
const article = (id, user, post, extra = '') => {
  const a = doc.createElement('article');
  a.id = id;
  a.innerHTML = `<header><a href="/${user}/">${user}</a>${extra}</header><a href="/p/${post}/"><img></a>`;
  return a;
};
const microtask = () => new Promise((r) => setTimeout(r, 0));
let passed = 0;
const ok = (name) => { passed++; console.log('✓', name); };

(async () => {
  await new Promise((r) => setTimeout(r, 200));

  // An account that follows no one: every post is a suggestion.
  feed.appendChild(article('only1', 'stranger9', 'Z1', '<div role="button">Follow</div>'));
  feed.appendChild(article('only2', 'stranger8', 'Z2', '<div role="button">Follow</div>'));
  await new Promise((r) => setTimeout(r, 300));
  assert.ok(doc.getElementById('unscroll-empty'), 'an empty Home says why');
  ok('Home with only suggestions explains itself instead of going blank');

  feed.appendChild(article('friend', 'friend', 'F1'));
  feed.appendChild(article('stranger', 'stranger', 'S1', '<div role="button">Follow</div>'));
  await microtask(); // the observer has run; the 120 ms cleanup pass has not
  assert.equal(doc.getElementById('stranger').classList.contains('unscroll-hidden'), true);
  assert.equal(doc.getElementById('friend').classList.contains('unscroll-hidden'), false);
  ok('a suggested post that loads in is hidden before it can paint');
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(doc.getElementById('unscroll-empty'), null, 'the note goes once a friend posts');

  // Instagram unmounts it while it's far away and mounts a fresh copy, header not rendered yet.
  doc.getElementById('stranger').remove();
  const copy = doc.createElement('article');
  copy.id = 'copy';
  copy.innerHTML = '<a href="/p/S1/"><div></div></a>';
  feed.appendChild(copy);
  await microtask();
  assert.equal(copy.classList.contains('unscroll-hidden'), true);
  ok('a re-rendered copy of a hidden post never shows');

  // A post above the viewport turns out to be an ad once its label renders.
  const above = doc.createElement('article');
  above.innerHTML = '<a href="/p/A1/"></a>';
  above.getBoundingClientRect = () => ({ top: -900, bottom: -300, height: 600, left: 0, right: 390, width: 390 });
  feed.insertBefore(above, feed.firstChild);
  await microtask();
  assert.equal(above.classList.contains('unscroll-hidden'), false);
  scrolls.length = 0;
  above.insertAdjacentHTML('afterbegin', '<header><a href="/brand/">brand</a><span>Sponsored</span></header><img>');
  await microtask();
  assert.equal(above.classList.contains('unscroll-hidden'), true);
  assert.deepEqual(scrolls, [-600], 'scroll position is kept so what you are reading does not jump');
  ok('hiding a post above you does not move the page');

  // Instagram re-mounting a hidden post above you: it was never painted, so nothing may scroll.
  scrolls.length = 0;
  const remount = article('remount', 'brand', 'A1');
  remount.getBoundingClientRect = () => ({ top: -900, bottom: -300, height: 600, left: 0, right: 390, width: 390 });
  feed.insertBefore(remount, feed.firstChild);
  await microtask();
  assert.equal(remount.classList.contains('unscroll-hidden'), true);
  assert.deepEqual(scrolls, []);
  ok('a post hidden the moment it mounts above you does not scroll the page');

  // Posts below the viewport don't move anything.
  scrolls.length = 0;
  const below = article('below', 'stranger2', 'S2', '<div role="button">Follow</div>');
  below.getBoundingClientRect = () => ({ top: 1200, bottom: 1800, height: 600, left: 0, right: 390, width: 390 });
  feed.appendChild(below);
  await microtask();
  assert.deepEqual(scrolls, []);
  ok('hiding a post below you leaves scrolling alone');

  // Mid-scroll: an ad above you is found while the page is still moving. Nothing moves until it stops.
  const mid = doc.createElement('article');
  mid.innerHTML = '<a href="/p/A2/"></a>';
  mid.getBoundingClientRect = () => ({ top: -1500, bottom: -900, height: 600, left: 0, right: 390, width: 390 });
  feed.insertBefore(mid, feed.firstChild);
  await microtask();
  scrolls.length = 0;
  doc.dispatchEvent(new window.Event('touchstart'));
  doc.dispatchEvent(new window.Event('scroll'));
  mid.insertAdjacentHTML('afterbegin', '<header><a href="/brand2/">brand2</a><span>Sponsored</span></header><img>');
  await microtask();
  assert.equal(mid.classList.contains('unscroll-hidden'), false, 'left alone while your finger is down');
  assert.deepEqual(scrolls, []);
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(mid.classList.contains('unscroll-hidden'), false, 'still left alone while touching');
  const end = new window.Event('touchend');
  doc.dispatchEvent(end);
  await new Promise((r) => setTimeout(r, 900));
  assert.equal(mid.classList.contains('unscroll-hidden'), true, 'hidden once scrolling settles');
  assert.deepEqual(scrolls, [-600], 'with one page adjustment');
  ok('a post above you is hidden after the scroll stops, not during it');

  console.log(`\n${passed} passed`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
