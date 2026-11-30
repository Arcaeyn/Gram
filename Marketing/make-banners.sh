#!/bin/zsh
# Rebuilds the App Store creative assets. Arguments after the size: Apple's art safe area (x, y, width, height).
set -e
cd "$(dirname "$0")/.."
O=Marketing/banners; mkdir -p $O
swift Marketing/banner.swift $O/product-page-header-3840x1646.png 3840 1646 1097 493 1646 661
swift Marketing/banner.swift $O/search-results-3840x2560.png      3840 2560 836 765 2168 1030
swift Marketing/banner.swift $O/universal-5244x2950.png           5244 2950 1921 660 1402 962
echo "Wrote $O"
