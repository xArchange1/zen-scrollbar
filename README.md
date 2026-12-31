# Zen Scrollbar

**There when you need it. Gone when you don't.**

A permanent scrollbar is clutter. Hide it for good and you can't see where you are on the page, or drag to another part of it. This free mod for [Zen Browser](https://zen-browser.app) gives you the clean window and the scrollbar.

![Zen Scrollbar for Zen Browser: There when you need it. Gone when you don't.](image.png)

Move the pointer near the edge or start scrolling, and it's there. Leave it alone for a second and it fades out. The tab sidebar works the same way, and pages with their own scrollbar colour keep it.

Prefer it on the left? One switch.

## Settings

Changes apply at once.

| Setting | Default |
| --- | --- |
| Disable scrollbar (greys out everything below) | off |
| Show scrollbar on the left | off |
| Show scrollbar on mouse scroll | on |
| Show scrollbar on up/down arrow keys | on |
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
