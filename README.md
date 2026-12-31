# Zen Scrollbar

Auto-hiding scrollbars for [Zen Browser](https://zen-browser.app) that you can move, resize and time. Works in the tab sidebar and on web pages.

![Preview](image.png)

## Settings

| Setting | Default |
| --- | --- |
| Disable scrollbar (greys out everything below) | off |
| Show scrollbar on the left | off |
| Show scrollbar on mouse scroll | on |
| Fade-out delay (ms) | 1000 |
| Mouse distance from the edge that shows the scrollbar (px) | 40 |
| Scrollbar size (px) | 6 |
| Scrollbar size when the mouse is over it (px) | 10 |

Horizontal scrollbars follow the same settings, measured from the bottom edge.

## Install

The mod needs JavaScript, so it runs on [Sine](https://github.com/CosmoCreeper/Sine) instead of Zen's built-in mods.

1. Install Sine and restart Zen.
2. In `about:config`, set `sine.allow-unsafe-js` to `true`. Sine requires this for JavaScript mods that aren't from its store.
3. Open `about:preferences`, go to Sine's mods page and install `xArchange1/zen-scrollbar`. Sine's page is missing from Zen's separate settings window.
4. Restart Zen.

Sine checks for updates every time Zen starts. Restart once more after an update to load the new scripts.

## Releasing

Push to `main`. A workflow bumps `updatedAt` in `theme.json`, which is what tells Sine to update installed copies. Raise `version` yourself when you want users to see a new number.

## License

[MIT](LICENSE)
