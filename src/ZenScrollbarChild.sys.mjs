import { clearTimeout, setTimeout } from "resource://gre/modules/Timer.sys.mjs";

const { sharedData } = Services.cpmm;
let config = sharedData.get("ZenScrollbar");
sharedData.addEventListener("change", () => {
  config = sharedData.get("ZenScrollbar");
});

/** Yields every scrollable ancestor of a node that has scrollbars, innermost first. */
function* scrollers(node) {
  for (; node; node = node.flattenedTreeParentNode) {
    if (!(node.scrollTopMax > 0 || node.scrollLeftMax > 0 || node.scrollLeftMin < 0)) {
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

const isRoot = (element) => element === element.ownerDocument.documentElement;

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
        this.#onWheel(event);
        break;
    }
  }

  didDestroy() {
    for (const timer of this.#timers.values()) {
      clearTimeout(timer);
    }
  }

  #onMove() {
    const { target, x, y } = this.#move;
    this.#move = null;

    const near = new Set();
    for (const { element, vertical, horizontal } of scrollers(target)) {
      const { innerWidth, innerHeight } = element.ownerDocument.defaultView;
      const box = isRoot(element)
        ? { left: 0, right: innerWidth, bottom: innerHeight }
        : element.getBoundingClientRect();
      const fromSide = config.left || startsOnLeft(element) ? x - box.left : box.right - x;
      if (vertical && element.scrollTopMax > 0 && fromSide <= config.distance) {
        near.add(vertical);
        this.#show(element, vertical);
      }
      if (
        horizontal &&
        element.scrollLeftMax > element.scrollLeftMin &&
        box.bottom - y <= config.distance
      ) {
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
      const { scrollTop, scrollTopMax, scrollLeft, scrollLeftMin, scrollLeftMax } = element;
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
      const shift = config.left && !natural ? bar.clientWidth - element.clientWidth : 0;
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
