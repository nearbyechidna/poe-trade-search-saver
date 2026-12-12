# PoE Trade Search Saver

A Tampermonkey userscript that adds a sidebar to the official Path of Exile trade sites (`pathofexile.com/trade` and `/trade2`) for saving and managing your searches.

## Install

1. Install the [Tampermonkey](https://www.tampermonkey.net/) browser extension.
2. **[Click here to install the script](https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js)**
3. Tampermonkey opens an install page. Press **Install**.

Install link (copy and share this):

```
https://raw.githubusercontent.com/nearbyechidna/poe-trade-search-saver/main/poe-trade-search-saver.user.js
```

The script updates itself from this repository through Tampermonkey's normal update check.

## Features

- Save, rename, reorder (drag) and delete searches. Saved searches stay in your browser only.
- Each card lists its filters as rows with **MIN** / **MAX** badges. Click a badge to change a value (click outside or press Enter to save), use the small x in the badge to clear it, or hover a row and click the red x to remove that filter.
- The last search you opened is marked **ACTIVE**.
- **Quick insert filters** adds common stat filters (unticked) for armour, rings, amulets, attack weapons and spell weapons. The lists are in the `QUICK_SETS` block at the top of the quick insert code.
- Cheapest price on every card, logged as soon as you save a search and refreshed gently in the background (2 requests per search, paced, and it stops when the site rate-limits). Click a price to refresh it and watch a live timer.
- Optional price-drop alerts: press the bell on a card, choose the percentage, and get a desktop notification when the cheapest price drops by that much since the last check (watched searches are checked every 15 minutes).
- The filters panel opens by itself when the page loads.
- Export and import your saved searches as a JSON file.

## Notes

- Price checks and alerts only run while a pathofexile.com trade tab is open.
- Desktop notifications need notification permission for your browser and your operating system.
- Unofficial fan tool, not affiliated with Grinding Gear Games. Use at your own risk; heavy use of the trade API can get you rate-limited.
