# Working on model-grid

Read `CONTRIBUTING.md` in full before changing anything: it covers the files, the checks to run and what to update when a model changes. The known limits are in `README.md`.

- After a change to `hooks/`, `types/`, `tests/`, `scripts/` or `.claude-plugin/`, run all the checks listed there.
- Never edit the generated part of `preview.html` by hand: run `node scripts/build-preview.mjs`.
- When a change alters how the panel looks, say that the recordings in `docs/` are out of date.
- The tests replace the app's session tools with a fake. They cannot show that the real app still accepts the calls or how the panel looks there: say when that was not checked.
