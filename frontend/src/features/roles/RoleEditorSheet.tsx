import { useEffect, useState } from "react";

import { BottomSheet } from "@/components/BottomSheet";
import { ApiError } from "@/lib/api";

interface RoleEditorSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  initialName?: string;
  submitLabel: string;
  maxLength?: number;
  placeholder?: string;
  onSubmit: (name: string) => Promise<void>;
}

/** BottomSheet для ввода/изменения короткого названия (функция, команда). */
export function RoleEditorSheet({
  open,
  onClose,
  title,
  initialName = "",
  submitLabel,
  maxLength = 80,
  placeholder = "Например, саксофон",
  onSubmit,
}: RoleEditorSheetProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setError(null);
    }
  }, [open, initialName]);

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Укажите название");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSubmit(trimmed);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось сохранить");
    } finally {
      setPending(false);
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <label className="block text-[13px] font-semibold text-muted" htmlFor="role-name">
        Название
      </label>
      <input
        id="role-name"
        type="text"
        value={name}
        maxLength={maxLength}
        autoFocus
        onChange={(e) => setName(e.target.value)}
        className="mt-2 block min-h-11 w-full min-w-0 rounded-2xl border border-line bg-paper px-4 py-3 text-[15px] text-ink outline-none focus:border-ember"
        placeholder={placeholder}
      />
      {error && <p className="mt-2 text-[13px] text-claret">{error}</p>}
      <div className="mt-5 flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] flex-1 rounded-2xl border border-line bg-paper px-4 text-[14px] font-semibold text-ink"
        >
          Отмена
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => void handleSubmit()}
          className="min-h-[44px] flex-1 rounded-2xl bg-ember px-4 text-[14px] font-semibold text-onAccent disabled:opacity-60"
        >
          {pending ? "Сохраняем…" : submitLabel}
        </button>
      </div>
    </BottomSheet>
  );
}
