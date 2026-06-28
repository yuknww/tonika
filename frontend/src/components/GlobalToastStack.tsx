import { ToastBanner } from "@/components/ToastBanner";
import { useToastStack } from "@/components/ToastStackProvider";

/** Отображает верхний тост из глобальной очереди. */
export function GlobalToastStack() {
  const { toasts, dismissToast } = useToastStack();
  const top = toasts[0];
  if (!top) return null;

  return (
    <ToastBanner
      message={top.message}
      onDismiss={() => dismissToast(top.id)}
      durationMs={4500}
    />
  );
}
