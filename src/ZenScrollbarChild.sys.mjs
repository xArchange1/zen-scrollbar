import { clearTimeout, setTimeout } from "resource://gre/modules/Timer.sys.mjs";

const { sharedData } = Services.cpmm;
const actors = new Set();
let config = sharedData.get("ZenScrollbar");
sharedData.addEventListener("change", () => {
  config = sharedData.get("ZenScrollbar");
  // The new stylesheet alone doesn't restyle bars that are already showing.
  if (config.disabled) {
    actors.forEach((actor) => actor.hideAll());
  }
});

// These pages have a navigation to the left of the element that scrolls.
const SETTINGS = {
  "about:preferences": ".main-content",
  "about:settings": ".main-content",
  "chrome://browser/content/zen-components/windows/zen-settings-window.xhtml": "#zen-settings-panes",
};

/** The scroller whose bar goes to the left edge of the page instead of its own. */
const settingsScroller = (document) => {
  const selector = SETTINGS[document.documentURI.split(/[?#]/)[0]];
  return config.left && selector ? document.querySelector(selector) : null;
};

// Scrolling until this time is put down to an arrow key. Shared by all frames of the process,
// because a key pressed in a frame can scroll its parent.
let arrowUntil = 0;
const ARROW_WINDOW = 500; // Smooth scrolling of one key press takes about 450 ms.

const isRoot = (element) => element === element.ownerDocument.documentElement;

/** Without a doctype, the body holds the page's scroll values while the root has its bars. */
const scrollValues = (element) =>
  (isRoot(element) && element.ownerDocument.scrollingElement) || element;

/** Yields every scrollable ancestor of a node that has scrollbars, innermost first. */
function* scrollers(node) {
  for (; node; node = node.flattenedTreeParentNode) {
    if (!node.ownerDocument) {
      continue;
    }
    const { scrollTopMax, scrollLeftMax, scrollLeftMin } = scrollValues(node);
    if (!(scrollTopMax > 0 || scrollLeftMax > 0 || scrollLeftMin < 0)) {
      continue;
    }
    const bars = InspectorUtils.getChildrenForNode(node, true, false).filter(
      (child) => child.localName === "scrollbar" && child.isNativeAnonymous
    );
    if (bars.length) {
      yield {
        element: node,
        vertical: bars.find((bar) => bar.hasAttribute("vertical")),
        horizontal: bars.find((bar) => !bar.hasAttribute("vertical")),
      };
    }
  }
}

const styleOf = (element) => element.ownerDocument.defaultView.getComputedStyle(element);

const startsOnLeft = (element) =>
  isRoot(element) ? Services.locale.isAppLocaleRTL : styleOf(element).direction === "rtl";

export class ZenScrollbarChild extends JSWindowActorChild {
  #near = new Set();
  #timers = new Map();
  #move = null;

  handleEvent(event) {
    if (!config || config.disabled) {
      return;
    }
    switch (event.type) {
      case "mousemove":
        // Only the last position in a frame matters.
        if (!this.#move) {
          this.contentWindow.requestAnimationFrame(() => this.#onMove());
        }
        this.#move = { target: event.originalTarget, x: event.clientX, y: event.clientY };
        break;
      case "mouseout":
        if (!event.relatedTarget) {
          this.#setNear(new Set());
        }
        break;
      case "wheel":
        arrowUntil = 0;
        this.#onWheel(event);
        break;
      case "keydown":
        this.#onKeyDown(event);
        break;
      case "scroll":
        if (Date.now() < arrowUntil) {
          this.#onArrowScroll(event.originalTarget);
        }
        break;
    }
  }

  actorCreated() {
    actors.add(this);
  }

  didDestroy() {
    actors.delete(this);
    for (const timer of this.#timers.values()) {
      clearTimeout(timer);
    }
  }

  hideAll() {
    for (const bar of [...this.#near, ...this.#timers.keys()]) {
      clearTimeout(this.#timers.get(bar));
      bar.removeAttribute("zen-scrollbar-shown");
    }
    this.#near.clear();
    this.#timers.clear();
  }

  #onMove() {
    let { target, x, y } = this.#move;
    this.#move = null;

    const settings = settingsScroller(this.document);
    if (settings && x <= config.distance) {
      const { left, top, bottom } = settings.getBoundingClientRect();
      if (x < left && y >= top && y <= bottom) {
        target = settings;
      }
    }

    const near = new Set();
    for (const { element, vertical, horizontal } of scrollers(target)) {
      const { innerWidth, innerHeight } = element.ownerDocument.defaultView;
      const box = isRoot(element)
        ? { left: 0, right: innerWidth, bottom: innerHeight }
        : element.getBoundingClientRect();
      const { scrollTopMax, scrollLeftMin, scrollLeftMax } = scrollValues(element);
      const left = element === settings ? 0 : box.left;
      const fromSide = config.left || startsOnLeft(element) ? x - left : box.right - x;
      if (vertical && scrollTopMax > 0 && fromSide <= config.distance) {
        near.add(vertical);
        this.#show(element, vertical);
      }
      if (horizontal && scrollLeftMax > scrollLeftMin && box.bottom - y <= config.distance) {
        near.add(horizontal);
        this.#show(element, horizontal);
      }
    }
    this.#setNear(near);
  }

  #onWheel(event) {
    if (!config.onScroll || event.ctrlKey || event.defaultPrevented) {
      return;
    }
    const sideways = event.shiftKey && !event.deltaX;
    const deltaX = sideways ? event.deltaY : event.deltaX;
    const deltaY = sideways ? 0 : event.deltaY;
    const canScroll = (delta, position, min, max) =>
      delta < 0 ? position > min : delta > 0 && position < max;

    for (const { element, vertical, horizontal } of scrollers(event.originalTarget)) {
      const { scrollTop, scrollTopMax, scrollLeft, scrollLeftMin, scrollLeftMax } =
        scrollValues(element);
      const bars = [];
      if (vertical && canScroll(deltaY, scrollTop, 0, scrollTopMax)) {
        bars.push(vertical);
      }
      if (horizontal && canScroll(deltaX, scrollLeft, scrollLeftMin, scrollLeftMax)) {
        bars.push(horizontal);
      }
      for (const bar of bars) {
        this.#show(element, bar);
        this.#hideLater(bar);
      }
      if (bars.length) {
        return;
      }
    }
  }

  #onKeyDown(event) {
    const arrow =
      config.onArrowKeys &&
      (event.key === "ArrowUp" || event.key === "ArrowDown") &&
      !(event.ctrlKey || event.shiftKey || event.altKey || event.metaKey) &&
      !event.defaultPrevented;
    arrowUntil = arrow ? Date.now() + ARROW_WINDOW : 0;
  }

  #onArrowScroll(target) {
    const scrolled = target.documentElement ?? target;
    const [{ element, vertical } = {}] = scrollers(scrolled);
    if (element === scrolled && vertical && scrollValues(element).scrollTopMax > 0) {
      this.#show(element, vertical);
      this.#hideLater(vertical);
    }
  }

  #setNear(near) {
    const left = this.#near.difference(near);
    this.#near = near;
    for (const bar of left) {
      this.#hideLater(bar);
    }
  }

  #show(element, bar) {
    clearTimeout(this.#timers.get(bar));
    this.#timers.delete(bar);

    let side = "bottom";
    if (bar.hasAttribute("vertical")) {
      const natural = startsOnLeft(element);
      side = config.left || natural ? "left" : "right";
      const right =
        element === settingsScroller(this.document)
          ? element.getBoundingClientRect().right
          : scrollValues(element).clientWidth;
      const shift = config.left && !natural ? bar.clientWidth - right : 0;
      bar.style.setProperty("--zen-scrollbar-shift", `${shift}px`);
    }
    // Computed value is "auto" or "<thumb color> <track color>".
    const [color] = styleOf(element).scrollbarColor.match(/^[\w-]+\([^)]*\)/) ?? [""];
    bar.style.setProperty("--zen-scrollbar-color", color);
    bar.setAttribute("zen-scrollbar", side);
    bar.setAttribute("zen-scrollbar-shown", "");
  }

  #hideLater(bar) {
    clearTimeout(this.#timers.get(bar));
    this.#timers.set(
      bar,
      setTimeout(() => {
        this.#timers.delete(bar);
        if (this.#near.has(bar)) {
          return;
        }
        // Dragging the thumb can take the mouse away from the edge.
        if (bar.matches(":active")) {
          this.#hideLater(bar);
          return;
        }
        bar.removeAttribute("zen-scrollbar-shown");
      }, config.delay)
    );
  }
}
