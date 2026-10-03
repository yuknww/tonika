import { useLayoutEffect, useState, type RefObject } from "react";

import { caretRectForOffset } from "@/features/chords/edit/caretTarget";

export interface AnchorBox {
  left: number;
  top: number;
  height: number;
}

/**
 * Место якоря, измеренное по факту, а не посчитанное.
 *
 * Маркер вставки и инлайн-ввод встают на границу буквы, а ширина символа в
 * пропорциональном шрифте не вычисляется — её знает только раскладка браузера.
 */
export function useAnchorBox(
  surfaceRef: RefObject<HTMLDivElement>,
  anchor: { lineIndex: number; at: number } | null,
  content: string,
): AnchorBox | null {
  const [box, setBox] = useState<AnchorBox | null>(null);

  useLayoutEffect(() => {
    const surface = surfaceRef.current;
    if (!surface || !anchor) {
      setBox(null);
      return;
    }

    const measure = () => {
      const rect = caretRectForOffset(surface, anchor.lineIndex, anchor.at);
      if (!rect) { setBox(null); return; }
      const host = surface.getBoundingClientRect();
      setBox({
        left: rect.left - host.left + surface.scrollLeft,
        top: rect.top - host.top + surface.scrollTop,
        height: rect.height,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(surface);
    return () => observer.disconnect();
  }, [surfaceRef, anchor, content]);

  return box;
}
