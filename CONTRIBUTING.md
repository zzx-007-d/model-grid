# Contributing

model-grid is a mod: a Claude Code plugin that changes the app's interface.

## Reporting a bug

Open an [issue](https://github.com/zzx-007-d/model-grid/issues) with your operating system, the app's theme and zoom, and the Claude Code version that `/status` shows in the app. Describe what you did, what you expected and what happened. If a message appeared, include its text.

## Setup

You need [Claude Code](https://code.claude.com/docs) and Node.js. From the project folder, install the mod from your own copy:

```
claude plugin marketplace add ./
claude plugin install model-grid@zzx-model-grid
```

If you already have the published version, first run `claude plugin marketplace remove zzx-model-grid`. Run it again before going back to the published version.

Your edits take effect in new sessions.

## Files

- `hooks/grid.tsx`: the drawing and the pointer
- `hooks/register.tsx`: reads the choice from the app and applies it
- `hooks/options.ts`: the list of models and levels
- `tests/grid.test.tsx`: the tests, run against a stand-in for the app
- `preview.html`: the panel in a browser. The part between its two marker lines is generated.
- `scripts/build-preview.mjs`: generates that part from `hooks/`
- `docs/`: the two recordings in the README, taken from `preview.html` at 440 by 310 pixels and double density

## How it works

- Sizes were measured in the app at 100% zoom: a text cell is 7.8 by 16 pixels, with 14 rows of room above the message box. The app scales the panel with the rest: at 131% it looked right and picked the right point. Below 100% it has not been tried.
- Changes go through the app's session tools, `ccd_session_mgmt`. The mod gives up on a change after 2 minutes without an answer, and on a read after 10 seconds.
- A model changed in the app's own menu reaches the button at once. The app does not announce a change of effort, so it is read every 5 seconds, when the grid opens and when a turn ends.
- The app draws its own message box and does not tell a mod about typing there, so typing cannot close the panel.
- The app does not tell a mod which theme is on, but it draws some color names, such as `text` and `inverseText`, in the colors of its theme. The panel uses those, and see-through colors that suit both themes. `light-dark()` and the app's own names, such as `surface-0`, do not work.

## Checks

The type check needs Claude Code's type file, which git does not keep. From the project folder, download it once, and again when the version changes:

```
curl -fsSL --create-dirs -o .claude-plugin/types/claude-code/index.d.ts https://raw.githubusercontent.com/anthropics/claude-code/v2.1.358/mods/types/claude-code.d.ts
```

Until it exists, an editor shows errors. In Windows PowerShell 5, write `curl.exe` instead of `curl`.

Then run:

```
node scripts/build-preview.mjs
claude plugin test .
claude plugin validate .
npx -p typescript@5.6.3 tsc -p .
```

GitHub runs all four on every pull request, and fails if `preview.html` is out of date. It also runs them every Monday with the latest Claude Code, to notice when an update breaks the mod.

The tests use a stand-in for the app, so also try your change in the real one: check how the panel looks and that a pick goes through.

## When a new model comes out

A newer model of a family already in the panel takes that family's row once a session uses it, and is remembered for new sessions. The list still needs an update, for people who have not used the new model yet and for new families.

Update `hooks/options.ts`, the model names in `tests/grid.test.tsx`, and the starting model in `preview.html`, then run the checks. The two recordings in `docs/` show the model names too. The panel has room for four models: to add a fifth, also change the sizes at the top of `hooks/grid.tsx`.

## Releasing

Raise `version` in `.claude-plugin/plugin.json` and add the changes to `CHANGELOG.md`. Without a new version number, `claude plugin update` leaves people on the old copy.

## Testing with a newer Claude Code

Change its version in `README.md`, in the download command above and in `.github/workflows/checks.yml`.
