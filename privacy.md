# Privacy Policy for Newtab Lite

_Last updated: 2 December 2026 (version 0.5.3)_

**Newtab Lite** does not run analytics, tracking, or advertising, has no accounts, and does not operate any developer-owned backend servers. Nothing is ever sent to the developer, and no data is sold or shared for advertising.

## Local Storage

All extension settings, widget layouts, quick links, cached weather data, and uploaded background images are stored locally on your device using Firefox's `browser.storage.local` API. None of this data is transmitted to the developer, and it is removed if you uninstall the extension or clear extension storage.

## External Requests

Your browser makes direct requests to the third-party services below. They are operated by those third parties, not by the developer, and their own privacy policies apply to what they receive.

1. **Weather ([Open-Meteo](https://open-meteo.com/))** — only while **Show weather** is on:

   * If you configure a city name, that city name and your selected weather language are sent to `geocoding-api.open-meteo.com` to look up coordinates. The resulting coordinates are then sent to `api.open-meteo.com` to retrieve the forecast.

   * If you choose **My current location**, your device's coordinates are obtained through Firefox's geolocation feature (which may itself use a network location provider, as it does for any website you allow) and sent to `api.open-meteo.com` to retrieve the forecast. No city name is sent in this mode.

   * Weather responses are cached locally for 30 minutes to minimize requests.

   * You can disable weather requests at any time in **Settings → Weather → Show weather**.

2. **Link favicons** — requested for every quick link, including the sample links that come with a fresh install:

   * **Bonjourr icon service (default):** the origin and path of each link (for example `https://example.com/page`, without query string or fragment) are requested from `services.bonjourr.fr`, sent with `no-referrer`, to display site icons.

   * **DuckDuckGo:** only the hostname of each link is requested from `icons.duckduckgo.com`.

   * **Website only (private):** `/favicon.ico` is requested directly from each linked site, with no third-party service involved.

   * With the Bonjourr and DuckDuckGo options, if the service has no icon, the extension falls back to requesting `/favicon.ico` directly from the linked site, which reveals your browser's IP address to that site, as visiting it would.

   * You can change **Icon source** in **Settings → Quick links**.

3. **Wallpaper link** — only if you set **Background → Image link** and enter an address: your browser requests that image directly from the address you entered, which reveals your IP address to that host as visiting it would. Uploaded wallpaper images stay on your device and are never sent anywhere.

No other external requests are made. Newtab Lite does not read your browsing history, open tabs, or bookmarks.

## Data collection declaration

In line with Firefox's data collection permissions, Newtab Lite declares **location information** (city name or coordinates sent to Open-Meteo for weather) and **browsing activity** (link addresses sent to the favicon service chosen above) as data that can leave your device. Both are limited to the requests described in this policy.

## Contact

If you have questions about this privacy policy, please open an issue on the project's GitHub repository: <https://github.com/veracruze/newtab-lite/issues>.
