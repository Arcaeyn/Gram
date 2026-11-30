# App Store listing: Unscroll

Paste these into App Store Connect. Character counts are in brackets; Apple's limits are in the headings.

## Name (30)
Unscroll [8]

If "Unscroll" is taken when you reserve it, use: Unscroll: Friends Only [22]

## Subtitle (30)
Just your friends. Then stop. [29]

## Promotional text (170)
Your friends' posts, stories and messages, with the endless scroll taken out. Set a time limit and Unscroll locks when it's up. [127]

## Description (4,000)
Unscroll shows what you actually open the app for: posts and stories from people you follow, and your messages. The parts built to keep you scrolling are gone.

JUST YOUR PEOPLE
• Your feed shows posts from accounts you follow
• Suggested posts and suggested accounts are hidden
• Sponsored posts and sponsored stories are skipped

NO ENDLESS SCROLL
• The Reels tab is removed for good
• A reel a friend sends you still opens, but only that one. Swiping to the next is blocked
• Optional: hide reels in your feed and on profiles, and hide the Explore grid while keeping search

A LIMIT THAT HOLDS
• Today's screen time shows at the top
• Pick a limit per session or per day, from 5 minutes to 2 hours
• When time's up, playback stops and Unscroll locks for the break you chose, or until midnight

PRIVATE BY DESIGN
• You sign in on the service's own login page. Your password never touches Unscroll
• No account, no servers, no analytics, no ads, no tracking
• Settings and screen time stay on your iPhone

Unscroll works with your existing Instagram account. It's an independent app and isn't affiliated with, endorsed by or sponsored by Instagram or Meta.

## Keywords (100 bytes, comma-separated, no space after commas)
screen time,focus,digital detox,friends,feed,limit,no reels,distraction,mindful,social,timer,habit [98]

## What's New (4,000)
First release. Your friends' feed, stories and messages without the Reels tab, suggested posts or ads, and a time limit that locks when it's up.

## Screenshots (in this order)
Upload the files in `Marketing/screenshots/6.9/` to the 6.9" iPhone slot. Upload `Marketing/screenshots/6.1/` too if App Store Connect asks for the 6.1" size separately.

| # | Headline | Shows |
| --- | --- | --- |
| 1 | Just your people. | Feed with stories, a friend's post, and no Reels tab |
| 2 | No endless scroll. | The welcome screen's feature list |
| 3 | You set the limit. | Screen-time settings |
| 4 | Then it’s time to go. | The lock screen after the limit |

## Icon
`Unscroll/Resources/Assets.xcassets/AppIcon.appiconset/AppIcon.png`: 1024 × 1024, no transparency. App Store Connect takes the icon from the build, so there's nothing to upload separately.

## Banner (product page header and search results)
In App Store Connect, upload these under your app's creative assets (new in iOS 27):

| File | Use | Size | Safe area |
| --- | --- | --- | --- |
| `banners/product-page-header-3840x1646.png` | Product page header (21:9) | 3840 × 1646 | 1646 × 661 at (1097, 493) |
| `banners/search-results-3840x2560.png` | Search results (3:2) | 3840 × 2560 | 2168 × 1030 at (836, 765) |
| `banners/universal-5244x2950.png` | One file for both (16:9) | 5244 × 2950 | 1402 × 962 at (1921, 660) |

Upload either the universal file or the two separate ones. All are PNG with no transparency, and the mark and phrase sit inside the safe area so nothing is cropped on any device.
These sizes come from Apple's creative assets spec page, which couldn't be read in full when they were made. If App Store Connect rejects a size, change the numbers in `make-banners.sh` and re-run it.

## Not included
- **App preview video** (optional, 15–30 s, 886 × 1920): skip it for version 1.0. It's the most work for the least gain.
