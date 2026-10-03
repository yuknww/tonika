import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";

/** Полноэкранная поверхность занимает видимую область, включая режим с клавиатурой. */
export function useEditorFullscreen() {
  const [open, setOpen] = useState(false);
  const [viewport, setViewport] = useState<CSSProperties>({});
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const overflow = document.body.style.overflow;
    const previousFocus = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    // Отдельная запись с тем же URL позволяет кнопке браузера «Назад» закрыть
    // редактор, сохранив песню и мастер импорта на прежней странице.
    window.history.pushState({ ...window.history.state, chordEditor: id }, "", window.location.href);
    const onBack = () => setOpen(false);
    window.addEventListener("popstate", onBack);

    const visual = window.visualViewport;
    const resize = () => setViewport({
      top: visual?.offsetTop ?? 0,
      left: visual?.offsetLeft ?? 0,
      width: visual?.width ?? window.innerWidth,
      height: visual?.height ?? window.innerHeight,
    });
    resize();
    visual?.addEventListener("resize", resize);
    visual?.addEventListener("scroll", resize);
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("popstate", onBack);
      visual?.removeEventListener("resize", resize);
      visual?.removeEventListener("scroll", resize);
      window.removeEventListener("resize", resize);
      document.body.style.overflow = overflow;
      if (window.history.state?.chordEditor === id) window.history.back();
      const restoreFocus = triggerRef.current?.isConnected ? triggerRef.current : previousFocus;
      if (restoreFocus?.isConnected) restoreFocus.focus({ preventScroll: true });
    };
  }, [open, id]);

  return { open, setOpen, close, viewport, triggerRef };
}
