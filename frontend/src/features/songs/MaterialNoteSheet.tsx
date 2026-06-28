import { BottomSheet } from "@/components/BottomSheet";

interface MaterialNoteSheetProps {
  open: boolean;
  title: string;
  note: string;
  roleName: string | null;
  onClose: () => void;
  onDelete?: () => void;
  deletePending?: boolean;
}

/** Bottom sheet с текстом заметки-разбора. */
export function MaterialNoteSheet({
  open,
  title,
  note,
  roleName,
  onClose,
  onDelete,
  deletePending,
}: MaterialNoteSheetProps) {
  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      {roleName && (
        <p className="mb-3 text-[13px] font-semibold text-muted">{roleName}</p>
      )}
      <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink">{note}</p>
      {onDelete && (
        <button
          type="button"
          disabled={deletePending}
          onClick={onDelete}
          className="mt-6 min-h-11 w-full rounded-2xl border border-claretSoft bg-claretSoft px-4 py-2.5 text-[14px] font-semibold text-claret disabled:opacity-50"
        >
          {deletePending ? "Удаляем…" : "Удалить разбор"}
        </button>
      )}
    </BottomSheet>
  );
}
