# PoE Trade Search Saver

A Tampermonkey userscript that adds a sidebar to the official Path of Exile trade sites (`pathofexile.com/trade`, `/trade2`, and `pathofexile2.com/trade`) for saving and managing your searches.

## Install

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. **[Click here to install the script](https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js)**
3. Tampermonkey opens an install page. Press **Install**.

Install link (copy and share this):

```
https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js
```

The script updates itself from this repository through Tampermonkey's normal update check. Older versions and release notes are on the [Releases](https://github.com/nearbyechidna/poe-trade-search-saver/releases) page.

## Features

- Save, rename and delete searches. Saved searches stay in your browser only.
- Folders: group searches, collapse or expand them, share a folder as a code and import a folder someone shared with you.
- Live drag and drop: press and drag any empty part of a card or folder header; it moves with your pointer and the list shows the result before you let go.
- Each card shows its filters with **MIN** / **MAX** badges, a buyout price block with the currency, and a heading bar that collapses or expands the filters. Click a badge to change a value, or hover a row and click the red x to remove that filter.
- Ctrl+click a card to update it with the current search.
- **Quick insert filters** adds common stat filters (unticked) for armour, rings, amulets, attack weapons and spell weapons.
- Cheapest price on every card, logged when you save a search and refreshed gently in the background (the search you're viewing first; the footer shows what's being checked and how long is left). Click a price to refresh it.
- **PoE2 Buy action**: a Buy button appears beside the cheapest price only when a price check finds an actionable offer at that price. It prefers Travel to Hideout, otherwise whispers an online seller. Clicking Buy sends that action; progress and results appear as sidebar toasts, without confirmation dialogs.
- **Notifications**: open a saved search's bell panel to independently enable or disable price-drop alerts (with a percentage threshold) and, for PoE2 searches, Buy-availability alerts. The bell shows a separate indicator for each enabled type and appears dim when both are off. Buy alerts notify when a later price check first finds an actionable offer at the cheapest price, and those searches are checked about once a minute while a trade tab is open (other searches keep the slower schedule). The notification opens that saved search; click Buy to act. Browser notification permission is required.
- Price history: the chart button on a card opens a small popover with a graph of the last 20 recorded prices.
- **Copy item for Path of Building**: every PoE2 trade result has a "Copy for PoB" button that copies the item's details in Path of Building's import format.
- Optional price-drop alerts: press the bell on a card and choose the percentage.
- English and Portuguese (Brazil) interface, switchable with the flags in the header. Game terms such as filter names stay in English.
- Footer buttons: export (down arrow) and import (up arrow) all your saved searches as a JSON file, and **Clear all** to remove every saved search and folder after a confirmation.

## Notes

- Price checks and alerts only run while a pathofexile.com or pathofexile2.com trade tab is open.
- Desktop notifications need notification permission for your browser and your operating system.
- Unofficial fan tool, not affiliated with Grinding Gear Games. Use at your own risk; heavy use of the trade API can get you rate-limited.
