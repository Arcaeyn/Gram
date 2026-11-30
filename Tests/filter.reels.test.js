// The reels bypass: open a post a friend sent, open and close its comments, then try to swipe on.
// Needs jsdom: npm install jsdom, then: node Tests/filter.reels.test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const read = (name) => fs.readFileSync(path.join(__dirname, '../Unscroll/Resources', name), 'utf8');
const config = { followingFeed: false, hideSuggested: true, hideAds: true, hideFeedReels: true, allowDMReels: true, blockExplore: true, hideAppBanners: true };

function load(url, body = '<main></main>') {
  const messages = [];
  const dom = new JSDOM(`<!doctype html><html><head></head><body>${body}</body></html>`, {
    url, runScripts: 'outside-only', virtualConsole: new VirtualConsole(), pretendToBeVisual: true
  });
  const { window } = dom;
  window.webkit = { messageHandlers: { unscroll: { postMessage: (m) => messages.push(m) } } };
  window.eval(read('rules.js'));
  window.eval(read('filter.js').replace('__UNSCROLL_CONFIG__', JSON.stringify(config)));
  return { window, messages, blocked: () => messages.filter((m) => m.type === 'blocked').length,
    held: () => window.document.documentElement.classList.contains('unscroll-hold') };
}

const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const tap = (window, href) => {
  const a = window.document.createElement('a');
  a.href = href;
  window.document.body.appendChild(a);
  a.addEventListener('click', (e) => { e.preventDefault(); window.history.pushState({}, '', href); });
  a.click();
  a.remove();
};
const back = (window, href) => {
  // jsdom's history.back() is async and fires popstate; simulate an SPA back explicitly.
  window.history.replaceState({}, '', href);
  window.dispatchEvent(new window.PopStateEvent('popstate'));
};

let passed = 0;
const ok = (name) => { passed++; console.log('✓', name); };

(async () => {
  // --- Sent as a /p/ post, comments open and close, then the viewer moves on by itself.
  {
    const p = load('https://www.instagram.com/direct/t/1/');
    await wait();
    tap(p.window, '/p/FRIEND/');
    await wait();
    assert.equal(p.held(), false);
    tap(p.window, '/p/FRIEND/comments/');
    await wait();
    back(p.window, '/p/FRIEND/');
    await wait();
    assert.equal(p.held(), false, 'closing comments must not bounce');
    assert.equal(p.blocked(), 0);
    ok('a sent post opens, and its comments open and close');
    await wait(1600); // past the Back window
    p.window.history.replaceState({}, '', '/p/STRANGER/');
    await wait();
    assert.equal(p.held(), true, 'swiping to another post must bounce back');
    assert.ok(p.blocked() >= 1);
    ok('after comments, swiping to a /p/ post is blocked');
  }

  // --- Sent as a reel, comments under /p/ID/comments/, then swipe via /reels/ID.
  {
    const p = load('https://www.instagram.com/direct/t/1/');
    await wait();
    tap(p.window, '/reel/FRIEND/');
    await wait();
    tap(p.window, '/p/FRIEND/comments/');
    await wait();
    assert.equal(p.window.sessionStorage.getItem('unscroll.allowedReel'), 'FRIEND', 'comments keep the reel allowed');
    back(p.window, '/reel/FRIEND/');
    await wait();
    assert.equal(p.held(), false);
    ok('a sent reel survives opening and closing comments');
    await wait(1600);
    p.window.history.replaceState({}, '', '/reels/STRANGER/');
    await wait();
    assert.equal(p.held(), true);
    ok('after comments, swiping to the next reel is blocked');
  }

  // --- The viewer moves on without changing the address at all.
  {
    const p = load('https://www.instagram.com/direct/t/1/',
      '<main><div id="col"><video id="v1"></video><video id="v2"></video></div></main>');
    const { window } = p;
    const doc = window.document;
    await wait();
    tap(window, '/reel/FRIEND/');
    const W = window.innerWidth, H = window.innerHeight;
    let showing = 'v1';
    const rect = (top) => ({ top, bottom: top + H, left: 0, right: W, width: W, height: H, x: 0, y: top });
    doc.getElementById('v1').getBoundingClientRect = () => rect(showing === 'v1' ? 0 : -H);
    doc.getElementById('v2').getBoundingClientRect = () => rect(showing === 'v1' ? H : 0);
    let paused = false;
    doc.getElementById('v2').pause = () => { paused = true; };
    doc.getElementById('v1').scrollIntoView = () => { showing = 'v1'; };
    await wait(500);
    assert.equal(p.blocked(), 0, 'the reel you opened plays');
    showing = 'v2';
    await wait(500);
    assert.ok(p.blocked() >= 1, 'the next video taking over is caught');
    assert.equal(paused, true, 'and paused');
    assert.equal(showing, 'v1', 'and you are put back on the reel you opened');
    ok('swiping with no address change snaps back to the sent reel');
  }

  // --- Closing comments re-renders the viewer, and it comes back on a different reel.
  {
    const p = load('https://www.instagram.com/direct/t/1/',
      '<main><div id="col"><video id="v1" poster="https://cdn.example/friend.jpg?x=1"></video></div></main>');
    const { window } = p;
    const doc = window.document;
    const W = window.innerWidth, H = window.innerHeight;
    const full = () => ({ top: 0, bottom: H, left: 0, right: W, width: W, height: H, x: 0, y: 0 });
    doc.getElementById('v1').getBoundingClientRect = full;
    await wait();
    tap(window, '/reel/FRIEND/');
    await wait(500);
    // Same reel, new element: fine.
    const col = doc.getElementById('col');
    col.innerHTML = '<video id="v1b" poster="https://cdn.example/friend.jpg?x=2"></video>';
    doc.getElementById('v1b').getBoundingClientRect = full;
    await wait(500);
    assert.equal(p.blocked(), 0, 'the same reel re-rendered is not a swipe');
    col.innerHTML = '<video id="v2" poster="https://cdn.example/stranger.jpg"></video>';
    doc.getElementById('v2').getBoundingClientRect = full;
    await wait(500);
    assert.ok(p.blocked() >= 1);
    assert.equal(p.held(), true, 'the sent reel is reloaded on its own');
    ok('a re-rendered viewer that comes back on a different reel is caught');
  }

  console.log(`\n${passed} passed`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
