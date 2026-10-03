import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startAutoScroll, type ScrollContainer } from "@/features/live/autoScroll";

/** Safari может округлять каждую запись scrollTop, теряя дробную часть каждого кадра. */
class TestScrollContainer extends EventTarget implements ScrollContainer {
  clientHeight = 200;
  scrollHeight = 10_000;
  actualMaximum: number | null = null;
  private position = 0;

  constructor(private readonly quantized = false) {
    super();
  }

  get scrollTop(): number {
    return this.position;
  }

  set scrollTop(value: number) {
    const bottom = this.actualMaximum ?? this.scrollHeight - this.clientHeight;
    const clamped = Math.max(0, Math.min(value, bottom));
    this.position = this.quantized ? Math.floor(clamped) : clamped;
  }

  /** Прокрутка пальцем/инерцией браузера происходит отдельно от записи автоскролла. */
  manuallyScrollTo(position: number): void {
    this.scrollTop = position;
    this.dispatchEvent(new Event("scroll"));
  }
}

class TestDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";

  get hidden(): boolean {
    return this.visibilityState === "hidden";
  }

  setVisibility(state: DocumentVisibilityState): void {
    this.visibilityState = state;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

interface ScheduledTimeout {
  dueAt: number;
  callback: () => void;
}

/** Детерминированные RAF и таймеры: без jsdom, реальных ожиданий или зависимости от CPU. */
class TestClock {
  readonly document = new TestDocument();
  readonly frames = new Map<number, FrameRequestCallback>();
  readonly timers = new Map<number, ScheduledTimeout>();
  private now = 0;
  private nextHandle = 1;

  constructor() {
    vi.stubGlobal("document", this.document);
    vi.stubGlobal("window", {
      requestAnimationFrame: (callback: FrameRequestCallback) => {
        const handle = this.nextHandle++;
        this.frames.set(handle, callback);
        return handle;
      },
      cancelAnimationFrame: (handle: number) => { this.frames.delete(handle); },
      setTimeout: (callback: () => void, delay: number) => {
        const handle = this.nextHandle++;
        this.timers.set(handle, { callback, dueAt: this.now + delay });
        return handle;
      },
      clearTimeout: (handle: number) => { this.timers.delete(handle); },
    });
  }

  /** Продвигает время без RAF, как при свёрнутой вкладке. */
  elapse(duration: number): void {
    const target = this.now + duration;
    while (true) {
      const next = [...this.timers.entries()]
        .filter(([, timer]) => timer.dueAt <= target)
        .sort((left, right) => left[1].dueAt - right[1].dueAt)[0];
      if (!next) break;
      this.now = next[1].dueAt;
      this.timers.delete(next[0]);
      next[1].callback();
    }
    this.now = target;
  }

  /** RAF, назначенный из callback, выполнится только на следующем кадре. */
  frame(duration = 0): void {
    this.elapse(duration);
    const callbacks = [...this.frames.values()];
    this.frames.clear();
    for (const callback of callbacks) callback(this.now);
  }

  advance(duration: number, hz = 60, afterFrame?: () => void): void {
    const start = this.now;
    const count = Math.ceil(duration * hz / 1000);
    for (let index = 1; index <= count; index += 1) {
      const next = Math.min(duration, index * 1000 / hz);
      this.frame(start + next - this.now);
      afterFrame?.();
    }
  }
}

let clock: TestClock;
let cleanups: Array<() => void>;

beforeEach(() => {
  clock = new TestClock();
  cleanups = [];
});

afterEach(() => {
  for (const cleanup of cleanups) cleanup();
  vi.unstubAllGlobals();
});

function start(container: TestScrollContainer, speed: number, onEnd = vi.fn()): () => void {
  const cleanup = startAutoScroll(container, speed, onEnd);
  cleanups.push(cleanup);
  clock.frame();
  return cleanup;
}

const SPEED_CASES = [18, 32, 50].flatMap((speed) =>
  [60, 120].flatMap((hz) =>
    [false, true].map((quantized) => ({ speed, hz, quantized })),
  ),
);

describe("скорость автоскролла", () => {
  it.each(SPEED_CASES)("$speed px/s при $hz Hz, округление=$quantized", ({ speed, hz, quantized }) => {
    const container = new TestScrollContainer(quantized);
    start(container, speed);
    clock.advance(5000, hz);
    const expected = speed * 5;
    // Допуск в один пиксель — только округление конечной позиции, а не каждого кадра.
    expect(Math.abs(container.scrollTop - expected)).toBeLessThan(1.01);
  });

  it("события scroll от собственных записей не останавливают движущийся текст", () => {
    const container = new TestScrollContainer(true);
    start(container, 18);
    clock.advance(5000, 120, () => container.dispatchEvent(new Event("scroll")));
    expect(Math.abs(container.scrollTop - 90)).toBeLessThan(1.01);
  });

  it("после большого разрыва между RAF двигается максимум на 64 ms, без прыжка", () => {
    const container = new TestScrollContainer();
    start(container, 50);
    clock.advance(1000);
    const beforeGap = container.scrollTop;
    clock.frame(30_000);
    const jump = container.scrollTop - beforeGap;
    expect(jump).toBeGreaterThan(0);
    expect(jump).toBeLessThanOrEqual(50 * 0.064 + 0.00001);
  });
});

describe("ручная прокрутка и пауза", () => {
  it("внешний scroll без wheel/touchstart не откатывается к кешированной позиции", () => {
    const container = new TestScrollContainer();
    start(container, 50);
    clock.advance(1000);
    // PageDown, полоса прокрутки или средство доступности также меняют scrollTop.
    container.manuallyScrollTo(600);
    const positions: number[] = [];
    clock.advance(3000, 60, () => positions.push(container.scrollTop));
    expect(Math.min(...positions)).toBeGreaterThanOrEqual(600);
    expect(container.scrollTop).toBeGreaterThan(630);
  });

  it("wheel ставит паузу на две секунды и возобновляет с новой позиции без отката", () => {
    const container = new TestScrollContainer();
    start(container, 32);
    clock.advance(1000);
    container.dispatchEvent(new Event("wheel"));
    container.manuallyScrollTo(600);
    clock.advance(1999);
    expect(container.scrollTop).toBe(600);
    clock.advance(1);
    const resumed: number[] = [];
    clock.advance(1000, 60, () => resumed.push(container.scrollTop));
    expect(Math.min(...resumed)).toBeGreaterThanOrEqual(600);
    expect(Math.abs(container.scrollTop - 632)).toBeLessThan(1.01);
  });

  it.each(["touchend", "touchcancel"])("удерживаемое касание не возобновляется до %s и ещё двух секунд", (finishEvent) => {
    const container = new TestScrollContainer(true);
    start(container, 50);
    clock.advance(1000);
    container.dispatchEvent(new Event("touchstart"));
    container.manuallyScrollTo(350);
    clock.advance(5000);
    expect(container.scrollTop).toBe(350);
    container.dispatchEvent(new Event(finishEvent));
    clock.advance(1999);
    expect(container.scrollTop).toBe(350);
    clock.advance(1);
    clock.advance(1000);
    expect(Math.abs(container.scrollTop - 400)).toBeLessThan(1.01);
  });

  it("инерция после отпускания пальца продлевает паузу от последнего scroll", () => {
    const container = new TestScrollContainer();
    start(container, 32);
    container.dispatchEvent(new Event("touchstart"));
    container.manuallyScrollTo(150);
    container.dispatchEvent(new Event("touchend"));
    clock.advance(1500);
    container.manuallyScrollTo(500);
    clock.advance(1500);
    expect(container.scrollTop).toBe(500);
    clock.advance(499);
    expect(container.scrollTop).toBe(500);
    clock.advance(1);
    clock.advance(500);
    expect(Math.abs(container.scrollTop - 516)).toBeLessThan(1.01);
  });

  it("новое wheel во время паузы отсчитывает две секунды заново", () => {
    const container = new TestScrollContainer();
    start(container, 50);
    container.dispatchEvent(new Event("wheel"));
    clock.advance(1500);
    container.dispatchEvent(new Event("wheel"));
    clock.advance(1500);
    expect(container.scrollTop).toBe(0);
    clock.advance(500);
    clock.advance(1000);
    expect(Math.abs(container.scrollTop - 50)).toBeLessThan(1.01);
  });

  it("возврат к видимой вкладке не превращает время в фоне в большой скачок", () => {
    const container = new TestScrollContainer();
    start(container, 50);
    clock.advance(1000);
    clock.document.setVisibility("hidden");
    const beforeHidden = container.scrollTop;
    clock.elapse(60_000);
    expect(container.scrollTop).toBe(beforeHidden);
    clock.document.setVisibility("visible");
    clock.frame(1000 / 60);
    expect(container.scrollTop - beforeHidden).toBeLessThanOrEqual(3.21);
    clock.advance(1000);
    expect(container.scrollTop).toBeGreaterThan(beforeHidden + 48);
  });
});

describe("завершение и очистка", () => {
  it("округлённые размеры и дробный реальный конец не оставляют бесконечный RAF", () => {
    const container = new TestScrollContainer();
    container.scrollHeight = 220;
    container.actualMaximum = 19.5;
    const onEnd = vi.fn();
    start(container, 50, onEnd);
    clock.advance(2000);
    expect(container.scrollTop).toBeGreaterThanOrEqual(17.5);
    expect(container.scrollTop).toBeLessThanOrEqual(19.5);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(clock.frames.size).toBe(0);
  });

  it("у конца текста вызывает onEnd один раз и прекращает RAF", () => {
    const container = new TestScrollContainer(true);
    container.scrollHeight = 220;
    const onEnd = vi.fn();
    start(container, 50, onEnd);
    clock.advance(1000);
    expect(container.scrollTop).toBeGreaterThanOrEqual(18);
    expect(container.scrollTop).toBeLessThanOrEqual(20);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(clock.frames.size).toBe(0);
    clock.advance(5000);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("текст без области прокрутки останавливается без бесконечного цикла", () => {
    const container = new TestScrollContainer();
    container.scrollHeight = container.clientHeight;
    const onEnd = vi.fn();
    start(container, 18, onEnd);
    clock.advance(1000);
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(container.scrollTop).toBe(0);
    expect(clock.frames.size).toBe(0);
  });

  it("cleanup отменяет RAF/таймеры, снимает слушатели и разрешает новый запуск после паузы", () => {
    const container = new TestScrollContainer();
    const added = vi.spyOn(container, "addEventListener");
    const removed = vi.spyOn(container, "removeEventListener");
    const documentAdded = vi.spyOn(clock.document, "addEventListener");
    const documentRemoved = vi.spyOn(clock.document, "removeEventListener");
    const onEnd = vi.fn();
    const cleanup = start(container, 50, onEnd);
    clock.advance(1000);
    container.dispatchEvent(new Event("wheel"));
    expect(clock.timers.size).toBeGreaterThan(0);
    const pausedAt = container.scrollTop;
    cleanup();
    cleanup();
    expect(clock.frames.size).toBe(0);
    expect(clock.timers.size).toBe(0);
    for (const [type, listener] of added.mock.calls) {
      expect(removed.mock.calls.some(([eventType, handler]) => eventType === type && handler === listener)).toBe(true);
    }
    for (const [type, listener] of documentAdded.mock.calls) {
      expect(documentRemoved.mock.calls.some(([eventType, handler]) => eventType === type && handler === listener)).toBe(true);
    }
    container.dispatchEvent(new Event("touchstart"));
    container.dispatchEvent(new Event("touchend"));
    container.dispatchEvent(new Event("wheel"));
    clock.document.setVisibility("hidden");
    clock.document.setVisibility("visible");
    clock.advance(5000);
    expect(container.scrollTop).toBe(pausedAt);
    expect(clock.timers.size).toBe(0);
    expect(onEnd).not.toHaveBeenCalled();
    start(container, 18);
    clock.advance(1000);
    expect(Math.abs(container.scrollTop - pausedAt - 18)).toBeLessThan(1.01);
  });
});
