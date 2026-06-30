import { RealtimeToastBanner } from "@/components/RealtimeToastBanner";
import { useToastStack } from "@/components/ToastStackProvider";

/** Отображает верхний тост из глобальной очереди. */
export function GlobalToastStack() {
  const { toasts, dismissToast } = useToastStack();
  const top = toasts[0];
  if (!top) return null;

  return (
    <RealtimeToastBanner
      message={top.message}
      onDismiss={() => dismissToast(top.id)}
      durationMs={4500}
    />
  );
}
