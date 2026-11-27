# Privacy Policy for Newtab Lite

**Newtab Lite** does not run analytics, tracking, or advertising, and does not operate any developer-owned backend servers.

## Local Storage

All extension settings, widget layouts, quick links, cached weather data, and uploaded background images are stored locally on your device using Firefox's `browser.storage.local` API. None of this data is transmitted to the developer, and it is removed if you uninstall the extension or clear extension storage.

## External Requests

When specific features are enabled, your browser makes direct requests to third-party services:

1. **Weather ([Open-Meteo](https://open-meteo.com/)):**

   * If you configure a city name, that city name and your selected weather language are sent to `geocoding-api.open-meteo.com` to look up coordinates.

   * If you choose **My current location**, your browser's geolocation coordinates are sent to `api.open-meteo.com` to retrieve the forecast.

   * Weather responses are cached locally for 30 minutes to minimize requests.

   * You can disable weather requests at any time in **Settings → Weather → Show weather**.

2. **Link Favicons (`services.bonjourr.fr`):**

   * By default, quick-link URLs (origin and path) are requested from Bonjourr's favicon service (`https://services.bonjourr.fr/favicon/blob/`) with `no-referrer` to display site icons.

   * You can switch **Icon source** in **Settings → Quick links** to **DuckDuckGo** (`icons.duckduckgo.com`) or **Website only (private)** (which fetches `/favicon.ico` directly from each site without a third-party proxy).

## Contact

If you have questions about this privacy policy, please open an issue on the project's GitHub repository.