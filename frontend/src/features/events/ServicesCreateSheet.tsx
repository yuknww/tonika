import { useState } from "react";
import { Link } from "react-router-dom";

import { BottomSheet } from "@/components/BottomSheet";
import { CreateSeriesForm } from "@/features/events/CreateSeriesForm";

interface ServicesCreateSheetProps {
  teamId: string;
  open: boolean;
  onClose: () => void;
  onSeriesSuccess?: (count: number) => void;
}

/** Выбор: одно служение или серия. */
export function ServicesCreateSheet({
  teamId,
  open,
  onClose,
  onSeriesSuccess,
}: ServicesCreateSheetProps) {
  const [mode, setMode] = useState<"menu" | "series">("menu");

  const handleClose = () => {
    setMode("menu");
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title={mode === "menu" ? "Создать служение" : "Серия по расписанию"}
    >
      {mode === "menu" ? (
        <div className="grid gap-2">
          <Link
            to={`/t/${teamId}/events/new`}
            onClick={handleClose}
            className="flex min-h-11 items-center justify-center rounded-2xl bg-ember px-4 py-3 text-[15px] font-semibold text-onAccent shadow-glow transition active:scale-[0.98]"
          >
            Одно служение
          </Link>
          <button
            type="button"
            onClick={() => setMode("series")}
            className="flex min-h-11 items-center justify-center rounded-2xl border border-line bg-paper px-4 py-3 text-[15px] font-semibold text-ink transition hover:bg-emberSoft active:scale-[0.98]"
          >
            Серия по расписанию
          </button>
        </div>
      ) : (
        <CreateSeriesForm
          teamId={teamId}
          onSuccess={(count) => {
            onSeriesSuccess?.(count);
            handleClose();
          }}
          onCancel={() => setMode("menu")}
        />
      )}
    </BottomSheet>
  );
}
