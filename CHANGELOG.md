# Changelog

## 0.4.0 (2026-12-29)

- A newer version of a model in the panel takes that model's row once a session uses it, and new sessions offer it too. Pick it in the app's own menu the first time.
- To remember those models, the mod saves their names on your computer, in the storage Claude Code keeps for each plugin.

## 0.3.0 (2026-12-23)

- The button and the panel follow the app's light or dark theme. The `theme` option is no longer needed and has been removed.
- A right click on the button goes back to the previous choice.
- The selected effort level and the grid's points are easier to read.
- Corrected requirement: Claude Code 2.1.331 or later. The README used to say 2.1.286, which lacks features model-grid needs.

## 0.2.0 (2026-12-22)

- An effort changed in the app's own menu shows on the button within about 5 seconds.
- The panel closes at once when you switch to another window.

## 0.1.0 (2026-12-22)

First public version.

- A button above the message box shows the current model and effort.
- A grid picks both at once, by dragging or with two clicks.
- Letting go on a model's name changes the model and keeps the effort.
- Colors for the dark and the light theme.
- If the app refuses a change or does not answer, a message says so and the button shows the last known choice.
