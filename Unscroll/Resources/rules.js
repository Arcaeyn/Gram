// Routing rules for the Instagram filter. Pure functions only, so they can be unit tested
// (see Tests/rules.test.js). Injected before filter.js, which applies them to the live page.
(function (root) {
  'use strict';

  var R = {
    /** Shortcode of a single reel URL: /reel/ID, /reels/ID, /username/reel/ID. */
    reelId: function (path) {
      if (R.isReelsFeed(path)) return null;
      var m = /^\/(?:[\w.]+\/)?reels?\/([\w-]+)\/?/.exec(path || '');
      return m ? m[1] : null;
    },

    /**
     * Id of any single post page: /p/ID, /reel/ID, /reels/ID, /tv/ID, /username/p/ID, and their
     * sub-pages (/p/ID/comments/, /reel/ID/liked_by/). Instagram uses /p/ and /reel/ for the same video.
     */
    postId: function (path) {
      if (R.isReelsFeed(path)) return null;
      var m = /^\/(?:[\w.]+\/)?(?:p|reels?|tv)\/([\w-]+)(?:\/|$)/.exec(path || '');
      return m ? m[1] : null;
    },

    /** The endless Reels tab, and audio pages that are just more reels. */
    isReelsFeed: function (path) {
      return /^\/reels\/?$/.test(path) || /^\/reels\/audio\//.test(path);
    },

    /** The Reels tab on someone's profile: /username/reels/ */
    isProfileReels: function (path) {
      return /^\/[\w.]+\/reels\/?$/.test(path) && !/^\/reels\//.test(path);
    },

    isExploreGrid: function (path) { return /^\/explore\/?$/.test(path); },

    isDirect: function (path) { return /^\/direct\//.test(path || ''); },

    /** A profile URL like /some.user/ (not one of Instagram's own sections). */
    isProfile: function (path) {
      var m = /^\/([\w.]+)\/$/.exec(path || '');
      return !!m && ['explore', 'direct', 'reels', 'reel', 'accounts', 'stories', 'p', 'tv', 'about', 'legal', 'emails'].indexOf(m[1]) < 0;
    },

    /** Pages that show Instagram's bottom tab bar (Home, Search, profiles). */
    hasTabBar: function (path) {
      return path === '/' || /^\/explore(\/|$)/.test(path || '') || R.isProfile(path);
    },

    /** Your own profile and its pages: /you/, /you/reels/, /you/tagged/. `me` is your username. */
    isOwnProfile: function (path, me) {
      return !!me && (path || '').toLowerCase().indexOf('/' + String(me).toLowerCase() + '/') === 0;
    },

    /** Where a single reel may be opened from. Never from another reel, so you can't swipe along. */
    reelAllowedFrom: function (from, cfg) {
      if (!from) return false;
      if (cfg.allowDMReels && R.isDirect(from)) return true;
      // Your own reels, from your profile grid or its Reels tab.
      if (R.isOwnProfile(from, cfg.me) && !R.reelId(from)) return true;
      if (!cfg.hideFeedReels && !R.reelId(from) && !R.isReelsFeed(from) && !/^\/explore/.test(from)) return true;
      return false;
    },

    /**
     * Decide what to do when the page moves from `from` to `to`.
     * `nav` says how the move started: { tapped: true } for a tap on a link to `to`,
     * { popped: true } for Back/Forward. Anything else (no `nav`) is the page moving on its own,
     * which is how Instagram's swipe-to-next-post viewers change the address.
     * Returns { action: 'allow' | 'redirect' | 'block', target?, reason?, allowReel?, clearReel?, following? }
     */
    decide: function (from, to, search, allowedReel, cfg, nav) {
      nav = nav || {};
      var safeBack = function () {
        if (!from || from === to || R.reelId(from) || R.isReelsFeed(from)) return '/';
        return from;
      };

      if (R.isReelsFeed(to)) return { action: 'block', target: safeBack(), reason: 'reels' };

      var toPost = R.postId(to);
      var fromPost = R.postId(from);
      // Same post, different view of it (/p/ID <-> /reel/ID, its comments, its likes): keep what was allowed.
      var samePost = !!toPost && (toPost === allowedReel || toPost === fromPost);

      var id = R.reelId(to);
      if (id) {
        if (id === allowedReel || R.reelAllowedFrom(from, cfg)) {
          // /reels/ID is the swipeable viewer; /reel/ID is the single post page.
          if (/^\/reels\//.test(to)) return { action: 'redirect', target: '/reel/' + id + '/', allowReel: id };
          return { action: 'allow', allowReel: id };
        }
        var back = allowedReel ? '/reel/' + allowedReel + '/' : safeBack();
        return { action: 'block', target: back, reason: 'reel' };
      }

      if (toPost) {
        // Post to a different post without a tap or Back: a swipe viewer moving along. Stay put.
        if (fromPost && !samePost && !nav.tapped && !nav.popped) {
          return { action: 'block', target: from, reason: 'reel' };
        }
        // A post a friend sent may really be a video; Instagram can move it to /reel/ID. Let that through.
        if (cfg.allowDMReels && R.isDirect(from)) return { action: 'allow', allowReel: toPost };
        if (samePost && toPost === allowedReel) return { action: 'allow' };
        return { action: 'allow', clearReel: true };
      }

      if (cfg.hideFeedReels && R.isProfileReels(to) && !R.isOwnProfile(to, cfg.me)) {
        return { action: 'block', target: to.replace(/reels\/?$/, ''), reason: 'reels', clearReel: true };
      }
      if (cfg.followingFeed && to === '/' && !/(^|[?&])variant=following(&|$)/.test((search || '').replace(/^\?/, ''))) {
        return { action: 'redirect', target: '/?variant=following', clearReel: true, following: true };
      }
      return { action: 'allow', clearReel: true };
    }
  };

  root.__unscrollRules = R;
})(typeof window !== 'undefined' ? window : globalThis);
