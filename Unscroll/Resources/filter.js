// Applies the routing rules to instagram.com and strips reels, suggestions and ads from the page.
// Runs at document start in the page's own JS world. The config placeholder below is filled in natively.
(function () {
  'use strict';
  if (window.__unscrollInstalled || !window.__unscrollRules) return;
  window.__unscrollInstalled = true;

  var CFG = __UNSCROLL_CONFIG__;
  var R = window.__unscrollRules;

  var post = function (msg) {
    try { window.webkit.messageHandlers.unscroll.postMessage(msg); } catch (e) {}
  };
  var store = {
    get: function (k) { try { return sessionStorage.getItem('unscroll.' + k); } catch (e) { return null; } },
    set: function (k, v) {
      try { v == null ? sessionStorage.removeItem('unscroll.' + k) : sessionStorage.setItem('unscroll.' + k, v); } catch (e) {}
    }
  };

  // ---------------------------------------------------------------- styles

  var css = [
    '.unscroll-hidden { display: none !important; }',
    'html.unscroll-hold body { visibility: hidden !important; }',
    '#unscroll-ad-cover { position: fixed; inset: 0; z-index: 2147483647; background: #000; color: rgba(255,255,255,0.55);' +
      ' display: flex; align-items: center; justify-content: center; font: 600 15px -apple-system, system-ui; pointer-events: none; }',
    // Bottom tabs, evenly spaced once the Reels tab is gone.
    '.unscroll-navrow { display: flex !important; justify-content: space-around !important; }',
    '.unscroll-navrow > :not(.unscroll-hidden) { flex: 1 1 0 !important; min-width: 0 !important; display: flex !important;' +
      ' justify-content: center !important; align-items: center !important; }',
    // Explore grid tiles, when the grid can't be hidden as a whole.
    'html.unscroll-explore main a[href^="/p/"], html.unscroll-explore main a[href*="/reel/"] { display: none !important; }',
    // Shown on Home when every post there was hidden.
    '#unscroll-empty { padding: 48px 32px; text-align: center; font: 15px/1.45 -apple-system, system-ui; }',
    '#unscroll-empty b { display: block; font-size: 17px; margin-bottom: 6px; }',
    '#unscroll-empty span { opacity: 0.6; }',
    // A swipe-to-next-reel viewer, frozen on the reel you opened.
    '.unscroll-reel-lock { overflow: hidden !important; overscroll-behavior: none !important; scroll-snap-type: none !important; }',
    // The Reels tab, wherever Instagram puts it.
    'a[href="/reels/"], a[href^="/reels/?"] { display: none !important; }'
  ];
  // Your username, so your own profile's Reels tab and reels stay open. Read from the page (see findMe).
  try { CFG.me = localStorage.getItem('unscroll.me') || null; } catch (e) { CFG.me = null; }
  var style = document.createElement('style');
  style.id = 'unscroll-style';
  function cssText() {
    var rules = css.slice();
    if (CFG.hideFeedReels) {
      // The Reels tab on other people's profiles (/username/reels/). Yours stays.
      var own = CFG.me ? ':not([href="/' + CFG.me + '/reels/"])' : '';
      rules.push('a[href$="/reels/"]:not([href="/reels/"])' + own + ' { display: none !important; }');
    }
    return rules.join('\n');
  }
  style.textContent = cssText();

  /**
   * Your username: the profile tab in Instagram's tab bar links to your profile and shows your
   * photo, and only your own profile has an "Edit profile" link.
   */
  function findMe() {
    var found = null;
    if (R.isProfile(location.pathname) && document.querySelector('a[href="/accounts/edit/"]')) {
      found = location.pathname.split('/')[1];
    }
    if (!found) {
      var links = document.querySelectorAll('nav a[href], [role="navigation"] a[href], .unscroll-navrow a[href]');
      for (var i = 0; i < links.length; i++) {
        var href = links[i].getAttribute('href') || '';
        if (R.isProfile(href) && links[i].querySelector('img')) { found = href.split('/')[1]; break; }
      }
    }
    if (!found || found === CFG.me) return;
    CFG.me = found;
    try { localStorage.setItem('unscroll.me', found); } catch (e) {}
    style.textContent = cssText();
  }
  function attachStyle() {
    if (!style.isConnected) (document.head || document.documentElement).appendChild(style);
  }
  attachStyle();

  // ---------------------------------------------------------------- routing

  var allowedReel = store.get('allowedReel');
  var lastPath = store.get('lastPath') || '';
  var lastKey = null;
  var redirecting = false;
  // How the next address change started. Instagram's swipe viewers change the address on their own;
  // a tap on a link or Back/Forward is the user choosing where to go.
  var lastTap = { path: null, at: 0 };
  var lockContext = null; // the post (or page) the frozen reel viewers belong to
  var locked = [];        // frozen viewers: [{ el, top }]
  var lastPop = 0;

  function navIntent(path) {
    var now = Date.now();
    return { tapped: lastTap.path === path && now - lastTap.at < 2500, popped: now - lastPop < 1500 };
  }

  function go(target) {
    if (redirecting) return;
    if (target === location.pathname + location.search) return;
    redirecting = true;
    document.documentElement.classList.add('unscroll-hold');
    location.replace(target);
    // Never leave the page blank if the redirect is somehow swallowed.
    setTimeout(function () {
      redirecting = false;
      document.documentElement.classList.remove('unscroll-hold');
    }, 4000);
  }

  function reloadHere() {
    if (redirecting) return;
    redirecting = true;
    document.documentElement.classList.add('unscroll-hold');
    location.reload();
    setTimeout(function () {
      redirecting = false;
      document.documentElement.classList.remove('unscroll-hold');
    }, 4000);
  }

  function evaluate() {
    if (redirecting) return;
    var path = location.pathname;
    var key = path + location.search;
    if (key === lastKey) return;
    lastKey = key;

    var d = R.decide(lastPath, path, location.search, allowedReel, CFG, navIntent(path));
    if (d.allowReel) { allowedReel = d.allowReel; store.set('allowedReel', allowedReel); }
    if (d.clearReel) { allowedReel = null; store.set('allowedReel', null); }

    if (d.action === 'allow') {
      arrived(path);
      return;
    }
    if (d.following) {
      // Only bail out if Instagram strips the parameter right back off (a redirect loop).
      var at = Number(store.get('followingAt') || 0);
      if (Date.now() - at < 3000) {
        arrived(path);
        return;
      }
      store.set('followingAt', String(Date.now()));
    }
    if (d.action === 'block') post({ type: 'blocked', reason: d.reason });
    go(d.target);
  }

  function arrived(path) {
    var context = R.postId(path) || path;
    if (context !== lockContext) {
      lockContext = context;
      locked.forEach(function (l) { l.el.classList.remove('unscroll-reel-lock'); });
      locked = [];
    }
    lastPath = path;
    store.set('lastPath', path);
    document.documentElement.classList.toggle('unscroll-explore', !!CFG.blockExplore && R.isExploreGrid(path));
    post({ type: 'route', path: path, tabBar: R.hasTabBar(path) });
    requestFullPass();
  }

  ['pushState', 'replaceState'].forEach(function (name) {
    var original = history[name];
    history[name] = function () {
      var result = original.apply(this, arguments);
      setTimeout(evaluate, 0);
      return result;
    };
  });
  window.addEventListener('popstate', function () { lastPop = Date.now(); setTimeout(evaluate, 0); });
  setInterval(evaluate, 400);
  evaluate();

  // Stop taps on blocked links before Instagram's router even sees them.
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var url;
    try { url = new URL(a.getAttribute('href'), location.href); } catch (err) { return; }
    if (url.host !== location.host) return;
    var d = R.decide(location.pathname, url.pathname, url.search, allowedReel, CFG, { tapped: true });
    if (d.action !== 'block') lastTap = { path: url.pathname, at: Date.now() };
    if (d.action === 'block') {
      e.preventDefault();
      e.stopImmediatePropagation();
      post({ type: 'blocked', reason: d.reason });
    }
  }, true);

  // ---------------------------------------------------------------- page cleanup

  var SUGGESTED = ['Suggested for you', 'Suggested for You', 'Suggested posts', 'Suggested Posts', 'Suggestions for you'];
  var ADS = ['Sponsored', 'Ad'];
  // Text that starts an "use the app" prompt (compared lowercase).
  var APP_PHRASES = ['get the app', 'open app', 'open the app', 'use the app', 'switch to the app', 'open instagram',
    'get instagram', 'download the app', 'open in app', 'continue in app', 'see this post in the app',
    'get the full experience', 'instagram app', 'see more in the app', 'watch in the app'];
  var DISMISS = ['not now', 'continue on web', 'continue in browser', 'cancel', 'close', 'dismiss', 'no thanks', 'maybe later'];

  function textNodes(root, limit, visit, maxLength) {
    var max = maxLength || 32;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var node, count = 0;
    while ((node = walker.nextNode()) && count++ < limit) {
      var t = node.nodeValue.trim();
      if (t && t.length <= max && visit(t, node.parentElement) === false) return;
    }
  }

  function isAppPrompt(text) {
    var lower = text.toLowerCase();
    for (var i = 0; i < APP_PHRASES.length; i++) {
      if (lower.indexOf(APP_PHRASES[i]) === 0) return true;
    }
    return false;
  }

  function isOnScreen(el) {
    var r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.left < window.innerWidth && r.top < window.innerHeight;
  }

  /** Why a feed post should go, or null if it's from someone you follow. */
  function unwantedReason(article) {
    var reason = null;
    textNodes(article, 500, function (t) {
      // "Follow" only appears in a post header when you don't follow the account.
      if (CFG.hideSuggested && (t === 'Follow' || SUGGESTED.indexOf(t) >= 0)) { reason = 'suggested'; return false; }
      if (CFG.hideAds && ADS.indexOf(t) >= 0) { reason = 'ad'; return false; }
    });
    if (!reason && CFG.hideFeedReels && article.querySelector('a[href*="/reel/"]')) reason = 'reel';
    return reason;
  }

  // ---------------------------------------------------------------- home feed

  // Instagram's feed unmounts posts that scroll far off screen and mounts fresh copies when you
  // scroll back. Remembering each post's verdict lets the copy be hidden before it is ever painted,
  // instead of appearing and then collapsing (which made the feed jump while scrolling).
  var verdicts = Object.create(null);
  var verdictCount = 0;

  function postKey(article) {
    var a = article.querySelector('a[href^="/p/"], a[href*="/reel/"], a[href^="/tv/"]');
    var id = a && R.postId(a.getAttribute('href'));
    return id || null;
  }

  function remember(key, verdict) {
    if (!key) return;
    if (verdictCount > 3000) { verdicts = Object.create(null); verdictCount = 0; }
    if (!(key in verdicts)) verdictCount++;
    verdicts[key] = verdict;
  }

  // Where the browser keeps your place by itself (CSS scroll anchoring), it must not be done twice.
  var browserAnchors = !!(window.CSS && CSS.supports && CSS.supports('overflow-anchor', 'auto'));

  /**
   * Hide an element without moving what you're looking at. Removing something above the viewport
   * would pull everything below it up by its height, so scroll up by the same amount.
   * `fresh` means it was inserted in this same frame and never painted: nothing moves, so no scroll.
   */
  function hideSteady(el, fresh) {
    feedChanged = true;
    if (fresh || browserAnchors) { el.classList.add('unscroll-hidden'); return; }
    var r = el.getBoundingClientRect();
    if (r.height <= 0 || r.top >= 0) { el.classList.add('unscroll-hidden'); return; } // nothing above you moves
    // Moving the page while it's still gliding cuts the glide short and makes it jump, skipping
    // posts. Leave it be (you've already scrolled past it) and tidy up once scrolling stops.
    if (isScrolling()) { deferred.add(el); scheduleSettle(); return; }
    el.classList.add('unscroll-hidden');
    var shift = r.bottom <= 0 ? r.height : -r.top;
    if (shift > 0) window.scrollBy(0, -shift);
  }

  // ---- scroll state, shared by the feed and the reel viewer guard

  var lastScroll = 0, touching = false, deferred = new Set(), settleTimer = null;
  var SETTLE_MS = 350;

  function isScrolling() { return touching || Date.now() - lastScroll < SETTLE_MS; }

  function scheduleSettle() {
    if (settleTimer) return;
    settleTimer = setTimeout(function settle() {
      settleTimer = null;
      if (isScrolling()) { settleTimer = setTimeout(settle, SETTLE_MS); return; }
      // Measure everything first, then hide all of it and move the page once.
      var shift = 0, items = [];
      deferred.forEach(function (el) {
        if (!el.isConnected || el.classList.contains('unscroll-hidden')) return;
        var r = el.getBoundingClientRect();
        items.push(el);
        if (r.height > 0 && r.top < 0) shift += r.bottom <= 0 ? r.height : -r.top;
      });
      deferred.clear();
      items.forEach(function (el) { el.classList.add('unscroll-hidden'); });
      if (shift > 0) window.scrollBy(0, -shift);
    }, SETTLE_MS);
  }

  function checkArticle(a, fresh) {
    if (a.classList.contains('unscroll-hidden') || a.hasAttribute('data-unscroll-ok')) return;
    var key = postKey(a);
    if (key && verdicts[key] === 'hide') { hideSteady(a, fresh); return; }
    if (unwantedReason(a)) {
      hideSteady(a, fresh);
      remember(key, 'hide');
    } else if (a.querySelector('a[href]') && a.querySelector('img, video')) {
      // Header and media are in: the verdict won't change, so skip this post from now on.
      a.setAttribute('data-unscroll-ok', '');
      remember(key, 'ok');
    }
  }

  /**
   * Feed posts in or around a freshly added node, mapped to whether the post itself is new
   * (true) or was already on the page and just got more content (false).
   */
  function articlesIn(node, into, added) {
    if (node.nodeType !== 1) node = node.parentElement;
    if (!node) return;
    var own = node.closest('article');
    if (own) {
      if (!into.has(own)) into.set(own, !!added && own === node);
    } else if (node.querySelectorAll) {
      node.querySelectorAll('article').forEach(function (a) { into.set(a, !!added); });
    }
  }

  /**
   * Home with every post hidden (an account that follows no one only gets suggestions) would just
   * be blank. Say why instead.
   */
  function updateEmptyFeed(path) {
    var note = document.getElementById('unscroll-empty');
    var articles = path === '/' ? document.querySelectorAll('main article, [role="main"] article') : [];
    var hidden = null, visible = 0;
    for (var i = 0; i < articles.length; i++) {
      if (articles[i].closest('.unscroll-hidden')) { if (!hidden) hidden = articles[i]; }
      else visible++;
    }
    if (visible > 0 || !hidden) { if (note) note.remove(); return; }
    var anchor = hidden.closest('.unscroll-hidden');
    if (note && note.nextElementSibling === anchor) return;
    if (!note) {
      note = document.createElement('div');
      note.id = 'unscroll-empty';
      note.innerHTML = '<b>You\u2019re all caught up</b><span>Unscroll only shows posts from accounts you follow. ' +
        'Follow people to see their posts here.</span>';
    }
    anchor.parentNode.insertBefore(note, anchor);
  }

  // Parts of a page that a "Suggested for you" block never contains.
  var PAGE_PARTS = 'header, nav, [role="navigation"], [role="tablist"], h1, h2, input, textarea, form,' +
    ' a[href^="/stories/"], a[href="/accounts/edit/"], a[href$="/followers/"], a[href$="/following/"],' +
    ' a[href$="/tagged/"], a[href$="/saved/"], a[href$="/reels/"], a[href^="/direct/"]';

  function hasPagePart(el, leaf) {
    var parts = el.querySelectorAll(PAGE_PARTS);
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i].contains(leaf)) return true; // the block's own heading doesn't count
    }
    return false;
  }

  /** Hide the self-contained block around a heading (e.g. the "Suggested for you" carousel). */
  function hideBlock(leaf, maxHeight) {
    if (!leaf || leaf.closest('.unscroll-hidden') || leaf.closest('article')) return;
    var el = leaf;
    for (var i = 0; i < 16; i++) {
      var parent = el.parentElement;
      if (!parent || parent === document.body || parent.tagName === 'MAIN' || parent.getAttribute('role') === 'main') break;
      if (parent.querySelector('article')) break; // reached the feed list itself
      // Never climb into the page around the block: a short profile or an empty feed is under
      // maxHeight as a whole, and used to disappear along with its suggestions.
      if (hasPagePart(parent, leaf)) break;
      if (parent.getBoundingClientRect().height > maxHeight) break;
      el = parent;
    }
    hideSteady(el);
  }

  function hideNavReels(scope) {
    scope.querySelectorAll('a[href="/reels/"]:not(.unscroll-hidden)').forEach(function (a) {
      a.classList.add('unscroll-hidden');
      var wrapper = a.parentElement;
      if (wrapper && wrapper.children.length === 1 && wrapper.getBoundingClientRect().width < 120) {
        wrapper.classList.add('unscroll-hidden');
      }
    });
    centerTabBar();
  }

  var navRow = null, lastNavSearch = 0;

  /**
   * The tab bar is the smallest element holding both the Home and Explore tabs. Drop the slot the
   * Reels tab lived in and let the remaining tabs share the width equally.
   */
  function centerTabBar() {
    if (!navRow || !navRow.isConnected) {
      navRow = null;
      var now = Date.now();
      if (now - lastNavSearch < 1000) return; // measuring is costly; don't search on every pass
      lastNavSearch = now;
      navRow = findTabBar();
      if (!navRow) return;
      navRow.classList.add('unscroll-navrow');
    }
    Array.prototype.forEach.call(navRow.children, function (slot) {
      if (!slot.classList.contains('unscroll-hidden') && (slot.matches('a[href="/reels/"]') || slot.querySelector('a[href="/reels/"]'))) {
        slot.classList.add('unscroll-hidden');
      }
    });
  }

  function findTabBar() {
    var explores = document.querySelectorAll('a[href="/explore/"]');
    for (var i = 0; i < explores.length; i++) {
      var row = explores[i].parentElement;
      for (var depth = 0; row && depth < 8; depth++, row = row.parentElement) {
        if (row === document.body || row.tagName === 'MAIN') { row = null; break; }
        if (row.querySelector('a[href="/"]')) break;
      }
      if (!row || !row.querySelector('a[href="/"]')) continue;
      if (row.querySelector('main, article, [role="main"]') || row.getBoundingClientRect().height >= 160) continue;
      while (row.children.length === 1) row = row.children[0]; // down to the element whose children are the tabs
      return row;
    }
    return null;
  }

  /** Explore: keep the search box, hide the grid of suggested posts. */
  function hideExploreGrid() {
    var links = document.querySelectorAll('main a[href^="/p/"], main a[href*="/reel/"]');
    if (links.length < 3) return;
    var container = links[0].parentElement;
    while (container && !container.contains(links[links.length - 1])) container = container.parentElement;
    if (!container || container.tagName === 'MAIN' || container.getAttribute('role') === 'main') return;
    if (container.querySelector('input, form, [role="search"]')) return; // shares a parent with search: the CSS fallback covers it
    container.classList.add('unscroll-hidden');
  }

  // ---------------------------------------------------------------- "get the app" prompts

  var DIALOGS = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';

  /** Popups: press their "Not now", then make sure they and their backdrop are gone. */
  function dismissDialog(dialog) {
    if (dialog.closest('.unscroll-hidden')) return;
    var buttons = dialog.querySelectorAll('button, [role="button"], a, [aria-label]');
    for (var i = 0; i < buttons.length; i++) {
      var label = ((buttons[i].getAttribute('aria-label') || buttons[i].textContent) || '').trim().toLowerCase();
      if (DISMISS.indexOf(label) >= 0) { buttons[i].click(); break; }
    }
    var layer = dialog;
    while (layer.parentElement && layer.parentElement !== document.body) layer = layer.parentElement;
    var isOverlay = layer.parentElement === document.body &&
      !layer.querySelector('main, [role="main"], nav, [role="navigation"], article');
    (isOverlay ? layer : dialog).classList.add('unscroll-hidden');
    document.body.style.overflow = '';
    document.documentElement.style.overflow = '';
  }

  /** Banners: hide the banner around the text, but never climb into the page header or nav. */
  function hidePromptBanner(leaf) {
    if (!leaf || leaf.closest('.unscroll-hidden') || leaf.closest('article')) return;
    var el = leaf.closest('a, button, [role="button"]') || leaf;
    for (var i = 0; i < 8; i++) {
      var parent = el.parentElement;
      if (!parent || parent === document.body || parent.tagName === 'MAIN' || parent.getAttribute('role') === 'main') break;
      if (parent.querySelector('a[href="/"], a[href^="/direct/"], nav, [role="navigation"], article, input, textarea')) break;
      if (parent.getBoundingClientRect().height > 260) break;
      el = parent;
    }
    el.classList.add('unscroll-hidden');
  }

  // ---------------------------------------------------------------- story ads

  var adCover = null, lastSkip = 0, skipTries = 0;

  function setAdCover(on) {
    if (on && !adCover) {
      adCover = document.createElement('div');
      adCover.id = 'unscroll-ad-cover';
      adCover.textContent = 'Ad hidden · tap to skip';
      document.documentElement.appendChild(adCover);
    } else if (!on && adCover) {
      adCover.remove();
      adCover = null;
    }
  }

  function storyAdOnScreen() {
    var found = false;
    textNodes(document.body, 4000, function (t, el) {
      if (ADS.indexOf(t) >= 0 && el && isOnScreen(el)) { found = true; return false; }
    });
    return found;
  }

  function tap(x, y) {
    var target = document.elementFromPoint(x, y);
    if (!target) return;
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(function (type) {
      var Ctor = type.indexOf('pointer') === 0 && window.PointerEvent ? window.PointerEvent : window.MouseEvent;
      target.dispatchEvent(new Ctor(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: 'touch', isPrimary: true, view: window }));
    });
  }

  /** Black out sponsored stories and move on to the next one. */
  function skipStoryAds() {
    var ad = CFG.hideAds && /^\/stories\//.test(location.pathname) && storyAdOnScreen();
    setAdCover(ad);
    if (!ad) { skipTries = 0; return; }
    var now = Date.now();
    if (now - lastSkip < 700) return;
    lastSkip = now;
    skipTries += 1;
    if (skipTries === 1) post({ type: 'storyAd' });

    // One method per attempt, so a method that works never double-skips a real story.
    var next = document.querySelector('[aria-label="Next"]');
    if (skipTries === 1 && next) {
      (next.closest('button, [role="button"]') || next).click();
    } else if (skipTries <= 2) {
      ['keydown', 'keyup'].forEach(function (type) {
        document.dispatchEvent(new KeyboardEvent(type, { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39, bubbles: true }));
      });
    } else {
      tap(Math.round(window.innerWidth * 0.88), Math.round(window.innerHeight * 0.5));
    }
  }

  // ---------------------------------------------------------------- swipe-to-next-reel viewers

  // Instagram can show a sent post or reel in a viewer you swipe up through, and after some
  // interactions (opening and closing comments, for one) it moves along without changing the
  // address, so the routing rules never see it. Two guards that only look at the page:
  //  1. Any vertical snap-scrolling area with video in it is a reels viewer: freeze it in place.
  //  2. On a single post page, once one video fills the screen, no other video may take its place.

  var DIALOG_SEL = '[role="dialog"], [role="alertdialog"], [aria-modal="true"]';
  var mainVideo = null, mainVideoSig = null, mainVideoPost = null, lastViolation = 0;

  /** What a video shows, independent of the element: its poster or file, without query strings. */
  function videoSig(v) {
    var src = v.getAttribute('poster') || v.currentSrc || v.getAttribute('src') || '';
    if (!src || /^blob:/.test(src)) return null;
    return src.split('?')[0];
  }

  function snapsVertically(el) {
    var t = getComputedStyle(el).scrollSnapType || '';
    return /\b(y|block|both)\b/.test(t);
  }

  function scrollsVertically(el) {
    if (el === document.documentElement || el === document.body) return el.scrollHeight > window.innerHeight + 40;
    var o = getComputedStyle(el).overflowY;
    return (o === 'auto' || o === 'scroll') && el.scrollHeight > el.clientHeight + 40;
  }

  function isTall(video) {
    var r = video.getBoundingClientRect();
    return r.height >= window.innerHeight * 0.45 && r.width >= window.innerWidth * 0.6;
  }

  function lockViewer(el) {
    for (var i = 0; i < locked.length; i++) if (locked[i].el === el) return;
    el.classList.add('unscroll-reel-lock');
    locked.push({ el: el, top: el.scrollTop });
  }

  function findReelViewers(onPost) {
    var videos = document.querySelectorAll('video');
    for (var i = 0; i < videos.length; i++) {
      var v = videos[i];
      if (v.closest('.unscroll-hidden')) continue;
      var tall = isTall(v);
      for (var el = v.parentElement, depth = 0; el && depth < 20; el = el.parentElement, depth++) {
        if (el.classList.contains('unscroll-reel-lock')) break;
        if (!scrollsVertically(el)) continue;
        var page = el === document.documentElement || el === document.body;
        if (snapsVertically(el)) { if (tall) lockViewer(el); break; }
        // Without scroll snapping, only an inner column of full-screen videos on a post page counts.
        if (onPost && !page && tall) {
          var count = 0;
          el.querySelectorAll('video').forEach(function (w) { if (isTall(w)) count++; });
          if (count >= 2) { lockViewer(el); break; }
        }
      }
    }
  }

  /** The video filling most of the screen, outside popups (comments, share sheets). */
  function dominantVideo() {
    var best = null, bestArea = window.innerWidth * window.innerHeight * 0.35;
    document.querySelectorAll('video').forEach(function (v) {
      if (v.closest(DIALOG_SEL) || v.closest('.unscroll-hidden')) return;
      var r = v.getBoundingClientRect();
      var w = Math.min(r.right, window.innerWidth) - Math.max(r.left, 0);
      var h = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
      var area = w > 0 && h > 0 ? w * h : 0;
      if (area > bestArea) { best = v; bestArea = area; }
    });
    return best;
  }

  function guardReelViewers() {
    if (redirecting || !document.body) return;
    // Release locks whose viewer is gone.
    locked = locked.filter(function (l) { return l.el.isConnected && l.el.classList.contains('unscroll-reel-lock'); });
    var here = R.postId(location.pathname);
    // Home has no swipe viewer (its reels are removed), and measuring there would only slow scrolling.
    if (location.pathname !== '/') findReelViewers(!!here);
    // Instagram may scroll a locked viewer itself (e.g. after comments close). Put it back.
    locked.forEach(function (l) { if (Math.abs(l.el.scrollTop - l.top) > 2) l.el.scrollTop = l.top; });

    if (!here) { mainVideo = null; mainVideoPost = null; return; }
    if (here !== mainVideoPost) { mainVideo = null; mainVideoSig = null; mainVideoPost = here; }
    var v = dominantVideo();
    if (!v) return;
    if (!mainVideo) { mainVideo = v; mainVideoSig = videoSig(v); return; }
    if (v === mainVideo) return;
    if (!mainVideo.isConnected) {
      // Instagram re-rendered the viewer (closing comments does this). Same video, or a new one?
      var sig = videoSig(v);
      if (!sig || !mainVideoSig || sig === mainVideoSig) { mainVideo = v; mainVideoSig = sig || mainVideoSig; return; }
      try { v.pause(); v.muted = true; } catch (e) {}
      post({ type: 'blocked', reason: 'reel' });
      reloadHere();
      return;
    }
    // A different video took over the screen while the one you opened is still there: a swipe.
    try { v.pause(); v.muted = true; } catch (e) {}
    try { mainVideo.scrollIntoView({ block: 'center' }); } catch (e) {}
    var now = Date.now();
    if (now - lastViolation > 1500) post({ type: 'blocked', reason: 'reel' });
    // Still on the wrong video after snapping back: reload the post you opened, on its own.
    if (now - lastViolation < 1500 && dominantVideo() !== mainVideo) reloadHere();
    lastViolation = now;
  }

  // ---------------------------------------------------------------- pinch to zoom

  // Instagram's site turns off pinch zoom. Pinching a post photo or a profile photo lifts a copy of
  // it above the page that follows your fingers, and springs back when you let go.

  var zoom = null;

  function dist(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY); }
  function mid(t) { return { x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 }; }

  /** The photo under a point: a post's photo, or anyone's profile photo. */
  function zoomTarget(x, y) {
    if (!document.elementsFromPoint) return null;
    var stack = document.elementsFromPoint(x, y);
    for (var i = 0; i < stack.length; i++) {
      var el = stack[i];
      if (el.id === 'unscroll-zoom') return null;
      if (el.tagName !== 'IMG' || !(el.currentSrc || el.src)) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 24 || r.height < 24) continue;
      var profilePhoto = /profile (picture|photo)/i.test(el.getAttribute('alt') || '');
      if (profilePhoto || r.width >= 120) return el;
    }
    return null;
  }

  function startZoom(e) {
    var m = mid(e.touches);
    var img = zoomTarget(m.x, m.y);
    if (!img) return false;
    var r = img.getBoundingClientRect();
    var cs = getComputedStyle(img);
    var layer = document.createElement('div');
    layer.id = 'unscroll-zoom';
    layer.style.cssText = 'position:fixed;inset:0;z-index:2147483646;pointer-events:none;background:rgba(0,0,0,0);' +
      'transition:background-color .2s';
    var copy = document.createElement('img');
    copy.src = img.currentSrc || img.src;
    copy.alt = '';
    copy.style.cssText = 'position:fixed;margin:0;max-width:none;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width +
      'px;height:' + r.height + 'px;object-fit:' + (cs.objectFit || 'cover') + ';border-radius:' + (cs.borderRadius || '0') +
      ';transform-origin:' + (m.x - r.left) + 'px ' + (m.y - r.top) + 'px;will-change:transform;';
    layer.appendChild(copy);
    document.documentElement.appendChild(layer);
    img.style.visibility = 'hidden';
    zoom = { img: img, layer: layer, copy: copy, d0: Math.max(1, dist(e.touches)), m0: m };
    return true;
  }

  function moveZoom(e) {
    var s = Math.min(6, Math.max(1, dist(e.touches) / zoom.d0));
    var m = mid(e.touches);
    zoom.copy.style.transform = 'translate(' + (m.x - zoom.m0.x) + 'px,' + (m.y - zoom.m0.y) + 'px) scale(' + s + ')';
    zoom.layer.style.backgroundColor = 'rgba(0,0,0,' + Math.min(0.85, (s - 1) * 0.6).toFixed(3) + ')';
  }

  function endZoom() {
    var z = zoom;
    zoom = null;
    z.copy.style.transition = 'transform .25s cubic-bezier(.2,.8,.2,1)';
    z.copy.style.transform = 'none';
    z.layer.style.backgroundColor = 'rgba(0,0,0,0)';
    setTimeout(function () { z.layer.remove(); z.img.style.visibility = ''; }, 260);
  }

  function onZoomTouch(e) {
    if (e.type === 'touchstart') {
      if (zoom || !e.touches || e.touches.length !== 2 || !startZoom(e)) return;
    } else if (!zoom) {
      return;
    } else if (e.type === 'touchmove' && e.touches.length >= 2) {
      moveZoom(e);
    } else if (e.type !== 'touchmove' && e.touches.length < 2) {
      endZoom();
      return;
    }
    // While pinching, the page (carousels, swipes, scrolling) doesn't see the fingers.
    e.preventDefault();
    e.stopPropagation();
  }

  // ---------------------------------------------------------------- page color

  var lastTheme = null;
  /** Tell the app the page's background so the areas around it match exactly. */
  function reportTheme() {
    var color = null;
    [document.body, document.documentElement].forEach(function (el) {
      if (color || !el) return;
      var c = getComputedStyle(el).backgroundColor;
      if (c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c)) color = c;
    });
    if (!color) {
      var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
      color = dark ? 'rgb(0, 0, 0)' : 'rgb(255, 255, 255)';
    }
    if (color !== lastTheme) {
      lastTheme = color;
      post({ type: 'theme', color: color });
    }
  }

  // ---------------------------------------------------------------- incremental cleanup

  /** Clean one subtree that just appeared. Cost is proportional to what changed, not to the page. */
  function clean(root, path) {
    if (path === '/') {
      var articles = new Map();
      articlesIn(root, articles, false); // already painted by now
      articles.forEach(function (fresh, a) { checkArticle(a, fresh); });
    }
    var inDirect = R.isDirect(path);
    textNodes(root, 20000, function (t, el) {
      if (!el) return;
      if (CFG.hideSuggested && SUGGESTED.indexOf(t) >= 0) {
        hideBlock(el, 720);
      } else if (CFG.hideAppBanners && isAppPrompt(t)) {
        // Prompts often live in portals outside <main>. Messages are left alone: a friend may type these words.
        var dialog = el.closest(DIALOGS);
        if (dialog) dismissDialog(dialog);
        else if (!inDirect) hidePromptBanner(el);
      }
    }, 60);
  }

  var dirty = [];
  var feedChanged = false; // a Home post was hidden since the last pass
  var fullPassDue = true;
  var pending = false;

  function requestFullPass() {
    fullPassDue = true;
    schedule();
  }

  function schedule() {
    if (pending) return;
    pending = true;
    setTimeout(pass, 120);
  }

  function pass() {
    pending = false;
    attachStyle();
    // Looking for your username scans the page, so only on new pages and until it's found.
    if (fullPassDue && (!CFG.me || R.isProfile(location.pathname))) findMe();
    evaluate();
    if (redirecting || !document.body) return;
    var path = location.pathname;
    var roots;
    var fullPassWas = fullPassDue;
    if (fullPassDue) {
      fullPassDue = false;
      dirty = [];
      roots = [document.body];
      reportTheme();
    } else {
      roots = dirty;
      dirty = [];
    }
    var navTouched = roots.length === 1 && roots[0] === document.body;
    for (var i = 0; i < roots.length; i++) {
      var root = roots[i];
      if (!root.isConnected || (root.closest && root.closest('.unscroll-hidden'))) continue;
      clean(root, path);
      if (!navTouched && root.querySelector && root.querySelector('a[href="/reels/"], a[href="/explore/"]')) navTouched = true;
    }
    // Tabs are only re-checked when tab links were (re)rendered, not on every like-count update.
    if (navTouched) hideNavReels(document);
    if (CFG.blockExplore && R.isExploreGrid(path)) hideExploreGrid();
    if (feedChanged || fullPassWas || document.getElementById('unscroll-empty')) updateEmptyFeed(path);
    feedChanged = false;
  }

  function onMutations(records) {
    // Feed posts are judged right here, before the browser paints them, so an unwanted post never
    // flashes on screen and then collapses under your finger.
    var feed = location.pathname === '/' && !redirecting ? new Map() : null;
    for (var i = 0; i < records.length; i++) {
      var added = records[i].addedNodes;
      for (var j = 0; j < added.length; j++) {
        var node = added[j];
        if (node.nodeType === 1) dirty.push(node);
        else if (node.nodeType === 3 && node.parentElement) dirty.push(node.parentElement);
        else continue;
        if (feed) articlesIn(node, feed, true);
      }
    }
    if (feed && feed.size) feed.forEach(function (fresh, a) { checkArticle(a, fresh); });
    // A huge batch (a whole new page) is cheaper to handle as one full pass.
    if (dirty.length > 300) { dirty = []; fullPassDue = true; }
    if (dirty.length || fullPassDue) schedule();
  }

  // ---------------------------------------------------------------- start

  function start() {
    new MutationObserver(onMutations).observe(document.documentElement, { childList: true, subtree: true });
    if (window.matchMedia) {
      var media = window.matchMedia('(prefers-color-scheme: dark)');
      if (media.addEventListener) media.addEventListener('change', requestFullPass);
    }
    // Reel viewers: checked often, and right away whenever anything scrolls.
    setInterval(guardReelViewers, 400);
    var guardQueued = false;
    document.addEventListener('touchstart', function () { touching = true; }, { capture: true, passive: true });
    ['touchstart', 'touchmove', 'touchend', 'touchcancel'].forEach(function (type) {
      window.addEventListener(type, onZoomTouch, { capture: true, passive: false });
    });
    var untouch = function (e) { if (!e.touches || e.touches.length === 0) { touching = false; lastScroll = Date.now(); } };
    document.addEventListener('touchend', untouch, { capture: true, passive: true });
    document.addEventListener('touchcancel', untouch, { capture: true, passive: true });
    document.addEventListener('scroll', function (e) {
      lastScroll = Date.now();
      var t = e.target === document ? document.documentElement : e.target;
      for (var i = 0; i < locked.length; i++) {
        if (locked[i].el === t && Math.abs(t.scrollTop - locked[i].top) > 2) t.scrollTop = locked[i].top;
      }
      if (guardQueued) return;
      guardQueued = true;
      setTimeout(function () { guardQueued = false; guardReelViewers(); }, 150);
    }, { capture: true, passive: true });
    // Stories advance on a timer without always changing the DOM much.
    setInterval(function () { if (/^\/stories\//.test(location.pathname)) skipStoryAds(); }, 500);
    // Safety net for in-place text changes, which the observer doesn't watch.
    // Skipped mid-scroll: a whole-page pass then would stutter the feed under your finger.
    setInterval(function () {
      if (!document.hidden && Date.now() - lastScroll > 1000) requestFullPass();
    }, 5000);
    pass();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
