import type { ReactNode } from "react";

/** Общий каркас для состояний загрузки/ошибки/пусто на тёмном фоне live mode. */
export function LiveScreenShell({ children }: { children: ReactNode }) {
  return (
    <div className="grain live-viewport stage-scroll !fixed inset-0 flex flex-col items-center overflow-y-auto bg-stage text-stageText">
      <div className="my-auto w-full max-w-lg shrink-0 p-6">
        {children}
      </div>
    </div>
  );
}
