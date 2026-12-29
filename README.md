# model-grid

Change model and effort in the Claude desktop app with a single drag.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/demo-light.gif">
  <img src="docs/demo-dark.gif" width="440" alt="Pressing the button above the message box opens a grid of models and effort levels. A ball follows the pointer to Opus, Extra, and letting go applies both.">
</picture>

model-grid adds a button above the message box in the app's Code tab. The button shows the current model and effort (how much Claude thinks before answering). Pressing it opens a panel with 4 models and 5 effort levels, where you pick both at once. The colors follow the app's light or dark theme.

You can try it in your browser first: open the [live demo](https://zzx-007-d.github.io/model-grid/preview.html).

This is an unofficial project. Anthropic does not make or support it.

## Requirements

- The Claude desktop app with Claude Code 2.1.331 or later. The app includes its own copy: type `/status` in a session to see its version.
- Windows. macOS has not been tested.
- For SSH sessions, model-grid installed on the remote computer too. WSL sessions are not supported.

## Install

In the app, click **+** next to the message box, then **Plugins** and **Manage plugins**. On the page that opens, click **Add**, then **Add marketplace**, and enter `zzx-007-d/model-grid`. Then add model-grid from that marketplace.

Or, with Claude Code in a terminal:

```
claude plugin install model-grid --marketplace zzx-007-d/model-grid
```

The button appears in new sessions.

## Use

| To | Do this |
| --- | --- |
| Pick model and effort | Press the button, drag to a point on the grid, let go |
| Pick without holding | Click the button, move, click again |
| Change only the model | Let go on the model's name |
| Go back to the previous choice | Right-click the button |
| Cancel | Let go on the button, below it or well outside the panel, or click the button again |

Depending on the permission mode, the app may ask you to approve the change.

## Update

```
claude plugin update model-grid@zzx-model-grid
```

Then open a new session.

## Remove

In the app, click **+**, then **Plugins** and **Manage plugins**. Or run this in a terminal, which also removes the marketplace entry:

```
claude plugin marketplace remove zzx-model-grid
```

## Permissions and privacy

Like every Claude Code plugin, model-grid runs with your permissions. It asks the app for the details of the current session every 5 seconds and when you use it. From those it uses only the model and the effort, and it changes only those two. So that newer models stay in the panel, it saves the names of the panel's models in the storage Claude Code keeps for each plugin on your computer. It opens no other files and sends nothing over the network.

## Known limits

- An app update can break it. Last tested with Claude Code 2.1.358 on Windows.
- A newer version of a model in the panel, such as the next Opus, takes that model's row after you use it once: pick it in the app's own menu the first time. The older version is then no longer in the panel. A model with a new name appears only after an update of model-grid.
- The panel needs a mouse or another pointer. From the keyboard, use the app's own model menu or commands.
- Clicking or typing elsewhere in the app does not close the panel. It closes 2 seconds after the pointer leaves it, or at once when you switch to another window.
- An effort changed in the app's own menu can take about 5 seconds to show on the button.

## Help and contributing

To report a problem or suggest a change, open an [issue](https://github.com/zzx-007-d/model-grid/issues). To work on the code, see [CONTRIBUTING.md](CONTRIBUTING.md). The changes in each version are in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)
