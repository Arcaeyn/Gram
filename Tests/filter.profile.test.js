// Profiles: a short profile with suggestions stays visible, and your own reels open.
// Needs jsdom: npm install jsdom, then: node Tests/filter.profile.test.js
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM, VirtualConsole } = require('jsdom');

const read = (name) => fs.readFileSync(path.join(__dirname, '../Unscroll/Resources', name), 'utf8');
const config = { followingFeed: false, hideSuggested: true, hideAds: true, hideFeedReels: true, allowDMReels: true, blockExplore: true, hideAppBanners: true };

const tabBar = `<div role="navigation"><div><div>
  <div><a href="/">Home</a></div><div><a href="/explore/">Search</a></div><div><a href="/reels/">Reels</a></div>
  <div><a href="/direct/inbox/">DM</a></div><div><a id="me-tab" href="/me.test/"><img alt="me.test's profile picture"></a></div>
</div></div></div>`;

function load(url, main) {
  const messages = [];
  const dom = new JSDOM(`<!doctype html><html><head></head><body><main role="main">${main}</main>${tabBar}</body></html>`, {
    url, runScripts: 'outside-only', virtualConsole: new VirtualConsole()
  });
  const { window } = dom;
  // Everything is "short": every element measures 300 px tall, well under the 720 px limit.
  window.Element.prototype.getBoundingClientRect = function () {
    return { top: 0, bottom: 300, left: 0, right: 390, width: 390, height: 300, x: 0, y: 0 };
  };
  window.webkit = { messageHandlers: { unscroll: { postMessage: (m) => messages.push(m) } } };
  window.eval(read('rules.js'));
  window.eval(read('filter.js').replace('__UNSCROLL_CONFIG__', JSON.stringify(config)));
  return { window, messages, held: () => window.document.documentElement.classList.contains('unscroll-hold') };
}

const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const tap = (window, href) => {
  const a = window.document.createElement('a');
  a.href = href;
  window.document.body.appendChild(a);
  a.addEventListener('click', (e) => { if (!e.defaultPrevented) { e.preventDefault(); window.history.pushState({}, '', href); } });
  a.click();
  a.remove();
};
let passed = 0;
const ok = (name) => { passed++; console.log('✓', name); };

const profile = `<div id="page">
  <header id="head"><img alt="new.user's profile picture"><h2>new.user</h2><a href="/new.user/followers/">0 followers</a></header>
  <div id="suggest"><div><span>Suggested for you</span></div><div><a href="/u1/">u1</a><div role="button">Follow</div></div></div>
  <div role="tablist" id="tabs"><a href="/new.user/">Posts</a><a href="/new.user/tagged/">Tagged</a></div>
  <div id="empty"><span>No posts yet</span></div>
</div>`;

(async () => {
  {
    const p = load('https://www.instagram.com/new.user/', profile);
    await wait();
    const $ = (id) => p.window.document.getElementById(id);
    const hidden = (id) => !!$(id).closest('.unscroll-hidden');
    assert.equal(hidden('suggest'), true, 'suggestions are hidden');
    assert.equal(hidden('head'), false, 'the profile header stays');
    assert.equal(hidden('tabs'), false);
    assert.equal(hidden('empty'), false);
    assert.equal(hidden('page'), false);
    ok('a short profile with suggestions stays visible');
  }

  {
    const p = load('https://www.instagram.com/', `<div id="feed"><h2 id="h"><span>Suggested for you</span></h2><div id="cards"><a href="/u1/">u1</a></div></div>`);
    await wait();
    const doc = p.window.document;
    assert.equal(!!doc.getElementById('cards').closest('.unscroll-hidden'), true, 'a heading-style block is hidden as a whole');
    ok('a suggestions block whose title is a heading is still hidden whole');
  }

  {
    const p = load('https://www.instagram.com/me.test/', '<div><a href="/me.test/reels/">Reels</a><a href="/reel/MINE/">my reel</a></div>');
    await wait();
    assert.equal(p.window.localStorage.getItem('unscroll.me'), 'me.test', 'your username is read from the tab bar');
    const css = p.window.document.getElementById('unscroll-style').textContent;
    assert.ok(css.includes(':not([href="/me.test/reels/"])'), 'your Reels tab is not hidden');
    tap(p.window, '/me.test/reels/');
    await wait();
    assert.equal(p.window.location.pathname, '/me.test/reels/');
    assert.equal(p.held(), false);
    tap(p.window, '/reel/MINE/');
    await wait();
    assert.equal(p.window.location.pathname, '/reel/MINE/');
    assert.equal(p.held(), false, 'your reel opens');
    assert.ok(!p.messages.some((m) => m.type === 'blocked'));
    ok('your own Reels tab and reels open');
  }

  {
    const p = load('https://www.instagram.com/friend/', '<div><a href="/reel/THEIRS/">their reel</a></div>');
    await wait();
    tap(p.window, '/reel/THEIRS/');
    await wait();
    assert.equal(p.window.location.pathname, '/friend/', "someone else's reel is still blocked");
    ok("other people's reels stay blocked");
  }

  console.log(`\n${passed} passed`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
