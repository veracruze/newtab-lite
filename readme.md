# Newtab Lite

A lightweight, Bonjourr-inspired new tab page for Firefox. Features an auto-fitting 1–3 column, 1–8 row widget grid with resizable widget cells, world clocks, weather forecasts, a localized month calendar, greeting overlays, and quick-link folders.

## Features

- **Resizable Grid Layout:** Arrange widgets across 1–3 columns and 1–8 rows, resize any widget cell directly in the Position grid, and adjust page width, spacing, row height, and interface scale.
- **Clocks & World Clocks:** 12/24-hour clocks with optional seconds, custom date formats, and per-widget time zones.
- **Greeting & Overlays:** Time-of-day greetings in 25+ languages or custom templates, either standalone or embedded inside another widget's cell.
- **Weather:** Current conditions, feels-like/high/low, and a 3-day forecast powered by [Open-Meteo](https://open-meteo.com/), using either a typed city or browser geolocation.
- **Calendar:** Compact month view with navigation, optional week numbers, and configurable week start.
- **Quick Links & Folders:** Bare favicon tiles and translucent blurred menu groups with drag-and-drop reordering, undoable removal, and JSON export/import.
- **Appearance:** Automatic light/dark theme detection, custom background color or image (with blur and dim controls), custom accent color, font selection, per-widget size sliders, and custom CSS.

## Installation

Install **Newtab Lite** from [Firefox Add-ons (AMO)](https://addons.mozilla.org/).

## Permissions

- `storage` & `unlimitedStorage`: Saves your layout, links, weather cache, and optional background image locally in Firefox.
- `geolocation`: Used only if you set Weather location to **My current location**.
- `api.open-meteo.com` & `geocoding-api.open-meteo.com`: Fetches weather forecasts and city coordinates.

## Privacy

All settings, links, and custom background images are stored locally on your device. See [PRIVACY.md](PRIVACY.md) for details on external requests (Open-Meteo and optional favicon services).

## Credits & License

Layout and feature design inspired by [Bonjourr](https://bonjourr.fr/) (GPL-3.0). Weather icons adapted from [Feather Icons](https://feathericons.com/) (MIT).
