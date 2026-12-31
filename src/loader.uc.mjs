const { addWindow, removeWindow } = ChromeUtils.importESModule(
  "chrome://sine/content/zen-scrollbar/src/ZenScrollbar.sys.mjs"
);

addWindow(window);
window.addUnloadListener(() => removeWindow(window));
