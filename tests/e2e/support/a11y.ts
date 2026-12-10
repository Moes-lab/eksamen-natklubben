// In-page helpers for the accessibility spec (T151, docs/tilgaengelighed.md). Each function is
// passed to page.evaluate, so it must be self-contained: no imports and no outer variables.

/**
 * The focused element's name when the sticky header covers any part of it, else null (WCAG
 * 2.4.11). Five points inside the element, away from its rounded corners, are hit-tested.
 */
export function focusCoveredByHeader(): string | null {
  const element = document.activeElement;
  const header = document.querySelector("header");
  if (!(element instanceof HTMLElement) || element === document.body || !header || header.contains(element)) {
    return null;
  }
  const rect = element.getBoundingClientRect();
  const points = [
    [0.5, 0.5],
    [0.25, 0.25],
    [0.75, 0.25],
    [0.25, 0.75],
    [0.75, 0.75],
  ]
    .map(([fx, fy]) => [rect.left + rect.width * fx, rect.top + rect.height * fy])
    .filter(([x, y]) => x >= 0 && y >= 0 && x < window.innerWidth && y < window.innerHeight);
  if (!points.some(([x, y]) => header.contains(document.elementFromPoint(x, y)))) return null;
  const label = (element as HTMLInputElement).labels?.[0]?.innerText;
  const name = element.getAttribute("aria-label") ?? label ?? element.innerText ?? "";
  return `${element.tagName.toLowerCase()} "${name.trim().slice(0, 40)}"`;
}

/**
 * The visible texts that do not fit their box (WCAG 1.4.10 and 1.4.12): text that a box with
 * overflow hidden or clip cuts off, and text that sticks out of the nearest box with a visible
 * background or border, where it runs into its neighbours. Text in a box that scrolls can be
 * scrolled into view, and sr-only text (a 1×1 px box) is hidden on purpose.
 */
export function textOutsideBox(): string[] {
  const found: string[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const transparent = (color: string) => color === "transparent" || /^rgba\(.*,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color);
  const describe = (box: HTMLElement) => `${box.tagName.toLowerCase()}${box.dataset.slot ? `[${box.dataset.slot}]` : ""}`;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent?.replace(/\s+/g, " ").trim();
    const parent = node.parentElement;
    if (!text || !parent || getComputedStyle(parent).visibility !== "visible") continue;
    range.selectNodeContents(node);
    const glyphs = Array.from(range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0);
    if (glyphs.length === 0) continue;
    const outside = (left: number, top: number, right: number, bottom: number, x: boolean, y: boolean) =>
      glyphs.some(
        (rect) =>
          (x && (rect.left < left - 1 || rect.right > right + 1)) || (y && (rect.top < top - 1 || rect.bottom > bottom + 1)),
      );
    let checkedOwnBox = false;
    for (let box: HTMLElement | null = parent; box && box !== document.body; box = box.parentElement) {
      const style = getComputedStyle(box);
      const scrolls = (overflow: string) => overflow === "auto" || overflow === "scroll";
      if (scrolls(style.overflowX) || scrolls(style.overflowY)) break;
      const outer = box.getBoundingClientRect();
      if (outer.width <= 1 || outer.height <= 1) break;

      const clipsX = style.overflowX === "hidden" || style.overflowX === "clip";
      const clipsY = style.overflowY === "hidden" || style.overflowY === "clip";
      if (clipsX || clipsY) {
        const left = outer.left + box.clientLeft;
        const top = outer.top + box.clientTop;
        if (outside(left, top, left + box.clientWidth, top + box.clientHeight, clipsX, clipsY)) {
          found.push(`"${text.slice(0, 40)}" skåret af ${describe(box)}`);
          break;
        }
      }

      const bordered = ["Top", "Right", "Bottom", "Left"].some(
        (side) =>
          parseFloat(style.getPropertyValue(`border-${side.toLowerCase()}-width`)) > 0 &&
          style.getPropertyValue(`border-${side.toLowerCase()}-style`) !== "none" &&
          !transparent(style.getPropertyValue(`border-${side.toLowerCase()}-color`)),
      );
      if (!checkedOwnBox && (bordered || !transparent(style.backgroundColor))) {
        checkedOwnBox = true;
        if (outside(outer.left, outer.top, outer.right, outer.bottom, true, true)) {
          found.push(`"${text.slice(0, 40)}" stikker ud af ${describe(box)}`);
          break;
        }
      }
    }
  }
  return found;
}

/**
 * The contrast of the focused element's focus indicator. Each part – outline, border and box
 * shadow ring – is composited over the colours behind the element and compared with them; the
 * strongest part counts, since WCAG 1.4.11 asks 3:1 for the indicator as a whole. A 1×1 canvas
 * resolves oklch, lab and alpha the way the browser paints them.
 */
export function focusIndicatorContrast(): { ratio: number; parts: string[] } {
  const element = document.activeElement;
  if (!(element instanceof HTMLElement) || element === document.body) return { ratio: 0, parts: [] };
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No 2D canvas");

  /** Paints the colours bottom to top on a white pixel; a colour the canvas cannot read paints nothing. */
  const paint = (colors: string[]): number[] => {
    context.globalCompositeOperation = "copy";
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 1, 1);
    context.globalCompositeOperation = "source-over";
    for (const color of colors) {
      context.fillStyle = "rgba(0, 0, 0, 0)";
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
    }
    return Array.from(context.getImageData(0, 0, 1, 1).data);
  };
  const alpha = (color: string): number => {
    context.globalCompositeOperation = "copy";
    context.fillStyle = "rgba(0, 0, 0, 0)";
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    return context.getImageData(0, 0, 1, 1).data[3] / 255;
  };
  const luminance = ([r, g, b]: number[]): number => {
    const channel = (value: number) => {
      const c = value / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const contrast = (a: number[], b: number[]): number => {
    const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (light + 0.05) / (dark + 0.05);
  };

  // The backgrounds behind the element: from its parent up to the first opaque one.
  const behind: string[] = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    const background = getComputedStyle(node).backgroundColor;
    const a = alpha(background);
    if (a === 0) continue;
    behind.unshift(background);
    if (a === 1) break;
  }
  const backdrop = paint(behind);

  const style = getComputedStyle(element);
  const parts: { name: string; color: string }[] = [];
  if (style.outlineStyle !== "none" && parseFloat(style.outlineWidth) > 0) {
    parts.push({ name: "outline", color: style.outlineColor });
  }
  if (style.borderTopStyle !== "none" && parseFloat(style.borderTopWidth) > 0) {
    parts.push({ name: "kant", color: style.borderTopColor });
  }
  // Box shadow layers are split at the commas between them; colours contain commas too.
  const shadow = style.boxShadow === "none" ? "" : style.boxShadow;
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= shadow.length; i++) {
    const char = shadow[i];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (i === shadow.length || (char === "," && depth === 0)) {
      const layer = shadow.slice(start, i).trim();
      start = i + 1;
      const color = layer.match(/^(?:[a-z]+\([^)]*\)|#[0-9a-f]+)/i)?.[0];
      const lengths = layer.slice(color?.length ?? 0).match(/-?[\d.]+px/g)?.map(parseFloat) ?? [];
      const spread = lengths[3] ?? 0;
      if (color && spread > 0 && alpha(color) > 0) parts.push({ name: `ring ${spread}px`, color });
    }
  }

  const measured = parts.map(({ name, color }) => ({ name, ratio: contrast(paint([...behind, color]), backdrop) }));
  const ratio = Math.max(0, ...measured.map((part) => part.ratio));
  return {
    ratio: Math.round(ratio * 100) / 100,
    parts: measured.map((part) => `${part.name} ${part.ratio.toFixed(2)}`),
  };
}
