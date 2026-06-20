import type { ReactNode } from "react";

interface ScreenStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
}

export function ScreenLoading({ label = "Загрузка…" }: { label?: string }) {
  return (
    <div className="animate-riseIn flex flex-col items-center justify-center py-16 text-center">
      <span className="h-10 w-10 animate-pulse rounded-full bg-emberSoft" aria-hidden />
      <p className="mt-4 text-[15px] text-muted">{label}</p>
    </div>
  );
}

export function ScreenError({ title, description, action }: ScreenStateProps) {
  return (
    <div className="animate-riseIn rounded-4xl border border-claretSoft bg-claretSoft/30 p-6 text-center">
      <p className="font-semibold text-claret">{title}</p>
      {description && <p className="mt-2 text-[14px] text-inkSoft">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ScreenEmpty({ title, description, action }: ScreenStateProps) {
  return (
    <div className="animate-riseIn rounded-4xl border border-line bg-card p-8 text-center shadow-warm">
      <p className="font-display text-xl text-ink">{title}</p>
      {description && <p className="mt-2 text-[14px] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ScreenNoAccess() {
  return (
    <ScreenError
      title="Нет доступа"
      description="У вас нет прав для просмотра этой страницы или команда не найдена."
    />
  );
}
