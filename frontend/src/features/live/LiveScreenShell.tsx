import type { ReactNode } from "react";

/** Общий каркас для состояний загрузки/ошибки/пусто на тёмном фоне live mode. */
export function LiveScreenShell({ children }: { children: ReactNode }) {
  return (
    <div className="grain flex min-h-screen items-center justify-center bg-stage p-6 text-stageText">
      {children}
    </div>
  );
}
