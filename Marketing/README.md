# Marketing assets

- `listing.md`: everything to paste into App Store Connect (name, subtitle, description, keywords, screenshot order).
- `screenshots/6.9/` (1320 × 2868) and `screenshots/6.1/` (1179 × 2556): upload-ready PNGs, no transparency.
- `banners/`: product page header, search results and universal banners. Rebuild with `Marketing/make-banners.sh` (uses `banner.swift`).
- `raw/`: plain simulator captures the screenshots are built from.
- `mock/feed.html`: sample feed with made-up friends, used for the feed capture. Unscroll's real filter runs on it, which is why it has no Reels tab.
- `compose.swift`, `make-screenshots.sh`: add the background and captions. Run `Marketing/make-screenshots.sh`.

## Recapturing the raw screens

Debug build on an iPhone 17 Pro Max simulator (6.9"), dark appearance, status bar set with
`xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100`.
Launch arguments (all Debug-only or standard UserDefaults overrides):

| Capture | Arguments |
| --- | --- |
| 1-feed | `-didShowWelcome YES -session.todayTotal 252 -session.elapsed 120 -mockPage <path>/Marketing/mock/feed.html -mockURL https://www.instagram.com/` |
| 2-welcome | `-didShowWelcome NO -mockPage …` |
| 3-settings | `-didShowWelcome YES -showSettings -session.todayTotal 1834 -session.elapsed 420 -mockPage …` |
| 4-locked | `-didShowWelcome YES -limitSeconds 3 -session.todayTotal 600 -session.elapsed 0 -mockPage …`, then capture after about 8 seconds |

Then `xcrun simctl io booted screenshot Marketing/raw/<name>.png`.
