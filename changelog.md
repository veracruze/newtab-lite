# Changelog

## [0.7.1] — 2026-12-14

- Sanitized the theme and orientation changes. It won't get confused anymore, if you switch around dark and light mode with orientation changes involved. It can handle both at the same time.

## [0.7.0] — 2026-12-13

Settings reorganised; light and dark can now have their own layout and sizing.
No manifest or permission changes.

### Added
- **Settings search**: a field under the panel header filters sections and controls as you type; Esc clears it.
- **Shortcuts**: `,` toggles Settings, `e` toggles link editing, `/` opens Settings with search focused (click the page first; Firefox keeps focus in the URL bar on a fresh tab).
- **Right-click menu** on empty page: Add link, Add group, Edit links, Settings, Layout, Sizing, Weather settings. Shift+right-click still shows Firefox's menu.
- **Light and dark profiles**: Appearance → "Separate layout and sizing for light and dark". When on, the grid, widget positions, spans, alignment and all Sizing sliders are stored per theme and swapped when the theme changes, including "Follow the browser". Turning it on copies the current setup into both; turning it off keeps the current one.
- Double-click any slider to reset it to its default.
- "Set one in Settings" in the weather widget and the Save preset button now jump to the right section.

### Changed
- **All menus start collapsed.**
- **Menu split**: Layout holds columns, rows and the widget placement cards; Sizing holds page width, grid height, spacing, UI size and the clock, greeting, weather, calendar and links sizes; Appearance is cosmetic only (corners became "Tile corner radius" here).
- Presets now sits directly above Data.
- The pinned top bar no longer carries sliders, only quick actions (Reset, Randomise, Save preset, Export, Self-test).
- The bottom-right toolbar is faintly visible (25%) instead of invisible until hover.
- "No room" messages now point to the Layout menu.

### Data / migration
- New saved fields: `settings.look.splitTheme` (default off) and `themes` (`light`, `dark`, `active`). Both are included in export and import, with widget IDs remapped on import.
- Older exports and saved state load unchanged. Presets and orientation assignments are unaffected; with the split on, presets apply to whichever theme is active.

## [0.6.0 - 0.6.1] — 2026-12-08

Layout engine rebuilt around a fixed-size stage, presets added, and the placement
and alignment models corrected. Both `newtab.css` and `newtab.js` were replaced
wholesale; no manifest or permission changes are required.

---

### Added

#### Orientation presets
- New **Presets** section in the settings panel. A preset snapshots the grid
  (columns, rows, width, height, spacing), every widget's position, span,
  alignment, greeting-overlay flag and on/off state, the six size sliders, and
  the five `Show` switches.
- Save, load, update-from-page, rename (inline) and delete, up to 12 presets.
- Per-orientation assignment chips (**Landscape** / **Portrait**) both on each
  preset card and as two dedicated chip rows. Rotating the display writes your
  edits back into the active preset, then loads the one assigned to the new
  orientation.
- Live status card: current window orientation, preset count, both orientation
  mappings, the active preset, and an "unsaved edits" dot.
- Per-preset contents list showing each widget's span and cell, or `off` /
  `not in preset`.
- Every write is read back from `browser.storage.local` and compared against
  memory; a mismatch raises a banner instead of failing silently.
- `presets` and `orient` are included in JSON export/import automatically.

#### Placement
- Click any cell to **move** a widget there; occupied targets **swap**.
- Directional pad (↑ ← ↓ →) and **Rows** / **Cols** span steppers per widget.
- **Fill row**, **Fill column**, **Single cell** shortcuts.
- Drag a widget's page overlay onto any cell to move or swap, with a live drop
  indicator. Original edge grow/shrink semantics preserved.
- Displacing another widget raises an Undo toast.

#### Widget visibility
- Per-widget **Enabled** switch, stored in presets. Off retains position and span.
- **All on** / **All off** bulk actions.
- Off widgets are dimmed in the panel, tagged `Off`, and hidden on the page.

#### Layout control rail
- Pinned, always-visible rail at the top of the panel with eight live controls:
  Columns, Rows, Width, Height, Spacing, UI size, Clock, Corners.
- Actions: Reset, Randomise, Save preset, Export, Self-test.
- Replaces the old collapsible Layout section; stays in view while scrolling.

#### Import
- Import now opens a dialog instead of replacing state outright.
- File summary (widgets, links, presets in file, presets you have) and three modes:
  - **Merge presets** (default) — keep yours, refresh matches by name, add the rest.
  - **Keep my presets only** — ignore the file's presets entirely.
  - **Replace with the file's presets** — explicit, with a named discard warning.
- Live result preview (kept / refreshed / added / skipped, resulting orientation
  mappings) that updates as you switch modes.
- "Export a backup first" button, and Undo after import.
- Preset placements are re-pointed at the imported widgets by ID, then by
  type-and-order, so renamed or regenerated widget IDs no longer orphan them.

#### Diagnostics
- `__newtabTest()` — console-table self-test covering stylesheet load, theme
  tokens, track counts, flex shells, disabled-widget hiding and cell freedom,
  picker-vs-grid agreement, preset round-trip fidelity, grid-growth on load,
  `Show`-switch restoration, absent-widget handling, sanitize stability,
  nine-cell alignment distinctness, horizontal overflow, and preview placement.
- `__newtabPresetTest()` — writes, reads back, and reports the stored `orient`
  and per-preset enabled counts.
- `#diag` banner surfaces stylesheet-load failure, startup exceptions, failed
  self-test checks and persistence mismatches on the page itself.
- Also reachable via **Run self-test** in the rail.

---

### Changed

- **Stage geometry.** `#stage` is now exactly the viewport size
  (`width: calc(var(--page-w) * 1%)`, `height: calc(100dvh * var(--page-h) / 100)`)
  with `align-content: stretch`. Previously it was content-sized with
  `min-height: 100dvh` and `align-content: center`.
- **Row tracks.** `repeat(N, 1fr)` instead of per-row
  `minmax(calc(6em * var(--row-h)), auto)`. Empty rows are now equal-share
  spacers rather than fixed `4em`.
- **Widget shells.** `.widget` is `display: flex; flex-direction: column` with
  `max-width: 100%` on children. Children shrink-wrap, so horizontal alignment
  has something to move.
- **Alignment mapping.** `align.v → justifyContent`, `align.h → alignItems`,
  `align.t → textAlign` and `--jc`.
- **Spacing** is a minimum gap; rows stretch to fill the remainder.
- **Preview trigger.** Layout-edit preview activates whenever the settings panel
  is open, not only when the Layout or Widgets section is expanded.
- **Preview framing.** `fitZoom()` frames the whole viewport rather than the
  stage, with `x0 * (1 - s)` compensation so the scaled page lands exactly in the
  space beside the panel.
- **Fit measurement.** `fitRows()` measures child content heights plus margins
  instead of the shell's `offsetHeight`, re-reads `rowGap` each pass, and caps
  the factor by width as well as height.
- **Clock size** range raised from 50–200 % to **50–500 %**.
- **Panel rebuild.** `buildSettings()` appends each section before rendering its
  custom block, reads open/closed state from the `<details>` elements, preserves
  scroll position, and opens Widgets and Presets on first paint.
- **Preset assignment UI** uses buttons/chips instead of native `<select>`, which
  was being destroyed mid-`change` by the panel rebuild.
- **Write-back** is guarded by a dirty flag, so loading a preset no longer
  overwrites the previously active one with already-packed geometry.
- **Preset load** clamps spans and positions against the preset's own grid and
  runs with `grow: false`, so loading never adds rows.
- **Scrollbars** themed consistently across the panel, popups, context menu,
  dialog bodies and preset contents lists.
- Version bumped to **0.6.0** because `layout.width` and `layout.rowHeight`
  changed meaning.
- **Self-test** runs on demand only (rail button or `newtab.html#selftest`)
  instead of on every new tab, and no longer clears the "unsaved edits" flag.
- Console prefixes and the export filename use `newtab-lite`.

---

### Fixed

- **Horizontal align-box had no effect.** `justifyContent` / `alignItems` were
  being written to a block-level shell, where they are inert; once the shell
  became flex, its children still stretched to full width, leaving nothing to
  align. Both causes removed.
- **Alignment axes were swapped** relative to the picker's rows and columns.
- **Position picker threw `ReferenceError`.** `clickCell()` referenced an
  undeclared `L`; every click failed and no repositioning was possible.
- **Grid-area names could desync from the DOM.** `packWidgets()` now restores
  original array order after claiming positioned widgets first, so `a0…aN`
  always match shell insertion order.
- **Fit never converged.** With `1fr` tracks the shell's `offsetHeight` equalled
  the track, not the content, producing a measurement feedback loop.
- **Third column pushed out of frame in portrait.** Added a width cap derived
  from `scrollWidth / clientWidth` per widget.
- **Large top/bottom gaps at full spacing.** Caused by centred `align-content`
  plus `min-height`; spare space is now distributed into the rows.
- **Row height and page width appeared to do nothing.** `--fit` was capped at 1,
  cancelling growth, and rows were content-sized.
- **Presets section rendered empty until the display was rotated.**
  `renderPresets()` rejected its container via an `isConnected` guard while
  `buildSettings()` was still constructing it.
- **Orientation assignments appeared not to save.** The control was torn down
  mid-interaction; state was written but the UI blanked immediately after.
- **Import deleted saved, applied and updated presets.** `state = sanitize(parsed)`
  replaced the whole state, and files without `presets` / `orient` produced empty
  ones.
- **Preset load left widgets enabled that should have been off.** Visibility
  switches were not captured, and widgets absent from a preset were re-homed by
  `packWidgets()` instead of staying disabled.
- **Preset load applied wrong spans.** Column span was clamped to a hardcoded `3`
  and row span to `MAX_ROWS` rather than the preset's grid; repeated
  apply → write-back cycles compounded the shrink.
- **Corrupted source files.** The uploaded `newtab.css` contained unterminated
  comments (`/* … /`) that swallowed the `html, body`, `#stage`, clock and
  layout-editor rules, plus attribute selectors with trailing spaces inside
  quoted values (`[data-theme="light "]`). The uploaded `newtab.js` contained
  `& &` for `&&`, split identifiers (`createElemen t`, `const stag e`), and
  deleted `<…>` regions that had removed the bodies of `applyLayout`,
  `fitRows`, `clickCell` and `wmo`. Neither file could execute or style
  correctly, which is why earlier patches had no observable effect. Both were
  rebuilt clean.

---

### Breaking / migration

| Field | Before | After |
|---|---|---|
| `layout.width` | px, 600–3000, default 1800 | % of window width, 30–100, default 100 |
| `layout.rowHeight` | "Row height", 50–200 % multiplier | "Grid height", 30–100 % of window height |
| `state` | `{ settings, widgets }` | `{ settings, widgets, presets, orient }` |
| widget | — | gains `on: boolean` |
| preset | — | `show` map; `place[id].on` |

- Old saved values clamp automatically on load: `1800` px → `100 %`,
  `150 %` grid height → `100 %`.
- Older exports (no `presets` / `orient`) import cleanly; the new fields default
  to empty and existing presets are preserved under the default Merge mode.
- `body.scaled-over` and the `width: fit-content` rules on the calendar and links
  shells were removed. Custom CSS targeting those, or relying on `.widget` being
  a block box, may need updating.
- The `Layout` entry no longer exists in `SCHEMA`; those controls live in `RAIL`.

---

### Verification

Run in the extension console (`about:debugging#/runtime/this-firefox` → Inspect):

```js
__newtabTest()        // layout, alignment, placement, preset fidelity
__newtabPresetTest()  // preset + orientation persistence read-back
```

The self-test no longer runs on every new tab; run it from **Self-test** in the
rail, or open `newtab.html#selftest`.

---

## [0.5.5]

New
- Newtab Lite now also opens when you start Firefox, not only on new tabs.
- You can now use a link as your wallpaper. Unlike uploaded images, a link is included when you export your settings.
- Group menus can be used with the keyboard: arrow keys to move, Esc to close.

Fixed
- The clocks and everything around them no longer shift when the numbers change.
- The bottom of letters like "g" and "y" is no longer cut off under link names.
- The page stays in the right light or dark mode when you come back to it.
- Changes you make right before closing the tab are no longer lost.

Performance and optimizations
- The page opens without a flash of the wrong colors, and the wallpaper no longer pops in late.
- Smoother wallpaper dimming and blur, especially with large images.
- Weather no longer gets stuck waiting when your connection is bad.
- Lighter on your computer: clocks and dates are faster to update, and switching back to the tab does less work.
- Time zone clocks and dates are more reliable.

Privacy
- The privacy policy has been updated to cover the new wallpaper link option.
