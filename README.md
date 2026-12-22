# model-grid

Change model and effort in the Claude desktop app with a single drag.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/demo-light.gif">
  <img src="docs/demo-dark.gif" width="440" alt="Pressing the button above the message box opens a grid of models and effort levels. A ball follows the pointer to Opus, Extra, and letting go applies both.">
</picture>

model-grid adds a button above the message box in the app's Code tab. The button shows the current model and effort (how much Claude thinks before answering). Pressing it opens a grid of 4 models by 5 effort levels, where you pick both at once. It is a mod: a plugin that changes the app's interface.

This is an unofficial project. Anthropic does not make or support it.

## Install

You need the Claude desktop app with Claude Code 2.1.286 or later. The app includes its own copy: type `/status` in a session to see its version. The mod does not work in WSL sessions, or in SSH sessions when it is installed only on your own computer.

In the app, click **+** next to the message box, then **Plugins** and **Manage plugins**. On the page that opens, click **Add**, then **Add marketplace**, and enter `zzx-007-d/model-grid`. Then add model-grid from that marketplace.

Or, with Claude Code in a terminal:

```
claude plugin install model-grid --marketplace zzx-007-d/model-grid
```

The button appears in new sessions.

To try the panel before installing it, open the [live demo](https://zzx-007-d.github.io/model-grid/preview.html).

### What it can access

Like every mod, it runs with your permissions. Every 5 seconds, and when you use it, it asks the app for the details of the current session. It uses only the model and the effort, and changes only those two. It opens no files and sends nothing over the network.

## Use

| To | Do this |
| --- | --- |
| Pick model and effort | Press the button, drag to a point on the grid, let go |
| Pick without holding | Click the button, move, click again |
| Change only the model | Let go on the model's name |
| Cancel | Let go on the button, below it or well outside the grid, or click the button again |

Depending on the permission mode, the app may ask you to approve the change.

### Light theme

The panel is dark by default. For light colors, run this in a terminal:

```
claude plugin install model-grid@zzx-model-grid --config theme=light
```

To go back, use `theme=dark`. New sessions pick up the change.

### Update

```
claude plugin update model-grid@zzx-model-grid
```

### Remove

In the app, click **+**, then **Plugins** and **Manage plugins**. Or run this in a terminal, which also removes the saved theme and the marketplace entry:

```
claude plugin marketplace remove zzx-model-grid
```

## Known limits

- It relies on the app's own session tools, so an app update can break it. Last tested with Claude Code 2.1.356 on Windows. It has not been tried on macOS.
- The list of models is fixed. When a new one comes out, the mod has to be updated.
- The grid needs a mouse or another pointer. From the keyboard, use the app's own model menu or commands.
- Sizes are set for the app at 100% zoom.
- The panel cannot notice clicks or typing elsewhere in the app: it closes 2 seconds after the pointer leaves it, or at once when you switch to another window.
- An effort changed in the app's own menu can take about 5 seconds to show on the button.

## Contributing

Bug reports and changes are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for the code layout and the checks to run, and [CHANGELOG.md](CHANGELOG.md) for the changes in each version.

## License

[MIT](LICENSE)
