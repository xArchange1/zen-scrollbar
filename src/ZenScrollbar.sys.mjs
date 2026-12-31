const BRANCH = "zen-scrollbar.";
const ACTOR = "ZenScrollbar";

const sheets = Cc["@mozilla.org/content/style-sheet-service;1"].getService(
  Ci.nsIStyleSheetService
);

// Engine prefs are set on the default branch, so nothing outlives the session.
const defaults = Services.prefs.getDefaultBranch("");
const OVERLAY = "ui.useOverlayScrollbars";
const SIZE = "widget.non-native-theme.scrollbar.size.override";

const windows = new Set();
let sheet = null;
let originalSize = 0;

const bool = (name, fallback) => Services.prefs.getBoolPref(BRANCH + name, fallback);

const number = (name, fallback) => {
  const value = parseInt(Services.prefs.getStringPref(BRANCH + name, ""), 10);
  return value >= 0 ? value : fallback;
};

const buildCSS = ({ disabled, left, size, hoverSize }) => {
  const xul = "@namespace url(http://www.mozilla.org/keymaster/gatekeeper/there.is.only.xul);";
  if (disabled) {
    return `${xul}
      scrollbar { opacity: 0 !important; pointer-events: none !important; }
      *|*.sineItem[mod-id="zen-scrollbar"] *|*#zen-scrollbar-disabled ~ *|* {
        opacity: 0.4 !important;
        -moz-inert: inert !important;
      }`;
  }

  // The bar is as wide as the larger size, and the thumb is clipped down to the wanted one.
  const clip = (px) => {
    const cut = `max(0px, 100% - ${px}px)`;
    return `
      &[zen-scrollbar="right"] thumb { clip-path: inset(0 0 0 ${cut} round 99px) !important; }
      &[zen-scrollbar="left"] thumb { clip-path: inset(0 ${cut} 0 0 round 99px) !important; }
      &[zen-scrollbar="bottom"] thumb { clip-path: inset(${cut} 0 0 0 round 99px) !important; }`;
  };
  // On settings pages the bar leaves its scroller. Out there, the mouse only finds it if the
  // scroller's overflow reaches as far, which the shadow does. No-drag is needed because the
  // navigation can be dragged to move the window.
  const settings = `
    vbox.main-content, *|*#zen-settings-panes { box-shadow: -100vw 0 transparent !important; }
    scrollbar[zen-scrollbar-shown] { -moz-window-dragging: no-drag !important; }`;
  return `${xul}
    scrollbar {
      opacity: 0 !important;
      pointer-events: none !important;
      transition: opacity 0.2s !important;
      transform: translateX(var(--zen-scrollbar-shift, 0)) !important;
      &[zen-scrollbar-shown] { opacity: 1 !important; pointer-events: auto !important; }
      & thumb {
        appearance: none !important;
        background-color: var(--zen-scrollbar-color, rgb(128 128 128 / 0.6)) !important;
        transition: clip-path 0.15s !important;
      }
      ${clip(size)}
      &:is(:hover, :active) { ${clip(hoverSize)} }
    }
    ${left ? settings : ""}`;
};

const removeSheet = () => {
  if (sheet) {
    sheets.unregisterSheet(sheet, sheets.AGENT_SHEET);
    sheet = null;
  }
};

const apply = () => {
  const config = {
    disabled: bool("disabled", false),
    left: bool("left", false),
    onScroll: bool("on-scroll", true),
    onArrowKeys: bool("on-arrow-keys", true),
    delay: number("delay", 1000),
    distance: number("distance", 40),
    size: number("size", 6),
    hoverSize: number("hover-size", 10),
  };

  defaults.setIntPref(SIZE, Math.max(config.size, config.hoverSize));

  const next = Services.io.newURI(`data:text/css,${encodeURIComponent(buildCSS(config))}`);
  if (!sheet?.equals(next)) {
    removeSheet();
    sheets.loadAndRegisterSheet(next, sheets.AGENT_SHEET);
    sheet = next;
  }

  Services.ppmm.sharedData.set(ACTOR, config);
  Services.ppmm.sharedData.flush();
};

const start = () => {
  originalSize = defaults.getIntPref(SIZE);
  defaults.setIntPref(OVERLAY, 1);
  apply();
  Services.prefs.addObserver(BRANCH, apply);

  ChromeUtils.registerWindowActor(ACTOR, {
    child: {
      esModuleURI: "chrome://sine/content/zen-scrollbar/src/ZenScrollbarChild.sys.mjs",
      events: {
        mousemove: { capture: true, mozSystemGroup: true },
        mouseout: { capture: true, mozSystemGroup: true },
        wheel: { capture: true, mozSystemGroup: true, passive: true },
        keydown: { capture: true, mozSystemGroup: true, passive: true },
        scroll: { capture: true, mozSystemGroup: true, passive: true },
      },
    },
    allFrames: true,
    includeChrome: true,
    safeForUntrustedWebProcess: true,
  });
};

const stop = () => {
  ChromeUtils.unregisterWindowActor(ACTOR);
  Services.prefs.removeObserver(BRANCH, apply);
  removeSheet();
  defaults.deleteBranch(OVERLAY);
  defaults.setIntPref(SIZE, originalSize);
};

export const addWindow = (window) => {
  windows.add(window);
  if (windows.size === 1) {
    start();
  }
};

export const removeWindow = (window) => {
  if (windows.delete(window) && windows.size === 0) {
    stop();
  }
};
