#!/bin/zsh
# Rebuilds the App Store screenshots from the raw simulator captures in Marketing/raw.
# Recapture raw screens with the steps in Marketing/README.md first if the UI changed.
set -e
cd "$(dirname "$0")/.."
R=Marketing/raw; O=Marketing/screenshots
mkdir -p $O/6.9 $O/6.1
make() {
  swift Marketing/compose.swift $R/$1.png $O/6.9/$1.png 1320 2868 "$2" "$3" ${4:-1}
  swift Marketing/compose.swift $R/$1.png $O/6.1/$1.png 1179 2556 "$2" "$3" ${4:-1}
}
make 1-feed     "Just your people."        "Posts and stories from friends. No suggestions, no ads."
make 2-welcome  "No endless scroll."       "The Reels tab is gone. Reels a friend sends still open, one at a time." 0.70
make 3-settings "You set the limit."       "Per session or per day, from 5 minutes to 2 hours." 0.87
make 4-locked   "Then it’s time to go."    "When time’s up, Unscroll locks until your break is over."
echo "Wrote $O/6.9 and $O/6.1"
