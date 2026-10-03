import { useLayoutEffect } from "react";

type InlineStyles = Record<string, string>;

/** Меняет только выбранные свойства, сохраняя исходные значения и !important. */
function overrideStyles(element: HTMLElement, values: InlineStyles): () => void {
  const previous = Object.keys(values).map((property) => ({
    property,
    value: element.style.getPropertyValue(property),
    priority: element.style.getPropertyPriority(property),
  }));
  for (const [property, value] of Object.entries(values)) element.style.setProperty(property, value);
  return () => {
    for (const { property, value, priority } of previous) {
      if (value) element.style.setProperty(property, value, priority);
      else element.style.removeProperty(property);
    }
  };
}

/** Возвращает текущий цвет токена stage из CSS, без второй копии палитры в JS. */
function stageBackground(): string {
  const probe = document.createElement("div");
  probe.className = "bg-stage";
  probe.style.cssText = "position:fixed;width:0;height:0;visibility:hidden;pointer-events:none";
  document.body.appendChild(probe);
  const color = window.getComputedStyle(probe).backgroundColor;
  probe.remove();
  return color;
}

/** Временно меняет meta; внешнее обновление после нашего значения не перезаписывает. */
function overrideMeta(name: string, value: string): () => void {
  const existing = Array.from(document.head.querySelectorAll<HTMLMetaElement>(`meta[name="${name}"]`));
  const created = existing.length === 0 ? document.createElement("meta") : null;
  if (created) {
    created.name = name;
    document.head.appendChild(created);
  }
  const entries = (created ? [created] : existing).map((meta) => ({
    meta,
    previous: meta.getAttribute("content"),
  }));
  for (const { meta } of entries) meta.setAttribute("content", value);
  return () => {
    for (const { meta, previous } of entries) {
      if (meta.getAttribute("content") !== value) continue;
      if (meta === created) meta.remove();
      else if (previous === null) meta.removeAttribute("content");
      else meta.setAttribute("content", previous);
    }
  };
}

/** Тёмный фон safe area и отдельная прокрутка текста действуют только внутри live mode. */
export function useLiveViewport(): void {
  useLayoutEffect(() => {
    const scroll = { x: window.scrollX, y: window.scrollY };
    const color = stageBackground();
    const background = { "background-color": color, "background-image": "none" };
    const restoreHtml = overrideStyles(document.documentElement, {
      ...background,
      overflow: "hidden",
      "overscroll-behavior": "none",
      "scrollbar-gutter": "auto",
      "color-scheme": "dark",
    });
    // overflow:hidden одного body недостаточно для iOS и сбрасывается при закрытии шита.
    // Fixed body + lock на html оставляют единственной прокруткой контейнер текста песни.
    const restoreBody = overrideStyles(document.body, {
      ...background,
      position: "fixed",
      top: "0",
      right: "0",
      bottom: "0",
      left: "0",
      width: "100%",
      height: "100%",
      overflow: "hidden",
      "overscroll-behavior": "none",
    });
    const root = document.getElementById("root");
    const restoreRoot = root ? overrideStyles(root, { ...background, height: "100%", overflow: "hidden" }) : null;
    const restoreTheme = overrideMeta("theme-color", color);
    // iOS может прочитать этот параметр только при запуске PWA; мгновенный repaint не гарантирован.
    const restoreStatus = overrideMeta("apple-mobile-web-app-status-bar-style", "black-translucent");
    window.scrollTo(0, 0);
    return () => {
      restoreStatus();
      restoreTheme();
      restoreRoot?.();
      restoreBody();
      restoreHtml();
      window.scrollTo(scroll.x, scroll.y);
    };
  }, []);
}
