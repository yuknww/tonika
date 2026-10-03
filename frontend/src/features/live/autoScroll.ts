/** Пауза после окончания ручной прокрутки, включая инерцию после касания. */
const RESUME_DELAY_MS = 2000;
const MAX_FRAME_MS = 64;

export type ScrollContainer = Pick<
  HTMLElement,
  "scrollTop" | "clientHeight" | "scrollHeight" | "addEventListener" | "removeEventListener"
>;

/** Запускает автоскролл и возвращает очистку анимации, таймера и обработчиков. */
export function startAutoScroll(
  container: ScrollContainer,
  pixelsPerSecond: number,
  onEnd: () => void,
): () => void {
  // WebKit округляет scrollTop: дробный остаток нельзя читать обратно из DOM.
  let position = container.scrollTop;
  let lastWrittenPosition = position;
  let lastTimestamp: number | null = null;
  let frameId: number | null = null;
  let resumeTimer: number | null = null;
  let paused = false;
  let touching = false;
  let disposed = false;

  const clearResumeTimer = () => {
    if (resumeTimer !== null) window.clearTimeout(resumeTimer);
    resumeTimer = null;
  };

  const resumeAfterDelay = () => {
    clearResumeTimer();
    resumeTimer = window.setTimeout(() => {
      position = container.scrollTop;
      lastWrittenPosition = position;
      lastTimestamp = null;
      paused = false;
      resumeTimer = null;
    }, RESUME_DELAY_MS);
  };

  const onTouchStart = () => {
    touching = true;
    paused = true;
    clearResumeTimer();
  };
  const onTouchEnd = () => {
    touching = false;
    resumeAfterDelay();
  };
  const onWheel = () => {
    paused = true;
    if (!touching) resumeAfterDelay();
  };
  const onScroll = () => {
    // Скролл с клавиатуры/полосы прокрутки тоже ручной; собственные кадры не ставим на паузу.
    if (container.scrollTop !== lastWrittenPosition) paused = true;
    if (paused && !touching) resumeAfterDelay();
  };
  const onVisibilityChange = () => {
    // После возврата на вкладку пропущенное время не превращается в скачок текста.
    lastTimestamp = null;
    position = container.scrollTop;
    lastWrittenPosition = position;
  };

  const step = (timestamp: number) => {
    frameId = null;
    if (disposed) return;
    const delta = lastTimestamp === null ? 0 : Math.min(timestamp - lastTimestamp, MAX_FRAME_MS);
    lastTimestamp = timestamp;
    if (!paused && document.visibilityState !== "hidden") {
      const bottom = Math.max(0, container.scrollHeight - container.clientHeight);
      position = Math.min(bottom, Math.max(0, position) + (pixelsPerSecond * delta) / 1000);
      container.scrollTop = position;
      lastWrittenPosition = container.scrollTop;
      // Реальный предел DOM может быть на долю пикселя меньше целочисленной высоты.
      if (position >= bottom) {
        dispose();
        onEnd();
        return;
      }
    }
    frameId = window.requestAnimationFrame(step);
  };

  const dispose = () => {
    disposed = true;
    if (frameId !== null) window.cancelAnimationFrame(frameId);
    clearResumeTimer();
    container.removeEventListener("touchstart", onTouchStart);
    container.removeEventListener("touchend", onTouchEnd);
    container.removeEventListener("touchcancel", onTouchEnd);
    container.removeEventListener("wheel", onWheel);
    container.removeEventListener("scroll", onScroll);
    document.removeEventListener("visibilitychange", onVisibilityChange);
  };

  container.addEventListener("touchstart", onTouchStart, { passive: true });
  container.addEventListener("touchend", onTouchEnd, { passive: true });
  container.addEventListener("touchcancel", onTouchEnd, { passive: true });
  container.addEventListener("wheel", onWheel, { passive: true });
  container.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", onVisibilityChange);
  frameId = window.requestAnimationFrame(step);
  return dispose;
}
