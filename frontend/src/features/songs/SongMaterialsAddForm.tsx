import { useState } from "react";

import { ApiError } from "@/lib/api";
import type { TeamRoleRead } from "@/features/songs/types";

interface SongMaterialsAddFormProps {
  roles: TeamRoleRead[];
  onSubmit: (payload: {
    kind: string;
    title: string;
    url: string;
    team_role_id: string | null;
  }) => Promise<void>;
  onCancel: () => void;
}

/** Форма добавления материала (ссылка обязательна). */
export function SongMaterialsAddForm({ roles, onSubmit, onCancel }: SongMaterialsAddFormProps) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [roleId, setRoleId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedUrl = url.trim();
    if (!trimmedTitle) {
      setError("Укажите название материала");
      return;
    }
    if (!trimmedUrl) {
      setError("Ссылка обязательна");
      return;
    }

    setLoading(true);
    try {
      await onSubmit({
        kind: "youtube",
        title: trimmedTitle,
        url: trimmedUrl,
        team_role_id: roleId || null,
      });
      setTitle("");
      setUrl("");
      setRoleId("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось добавить материал");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="mt-3 space-y-3 rounded-3xl border border-line bg-paper p-4"
    >
      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Название</span>
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1.5 w-full rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Ссылка</span>
        <input
          required
          type="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://…"
          className="mt-1.5 w-full rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>
      <label className="block">
        <span className="text-[13px] font-semibold text-ink">Функция</span>
        <select
          value={roleId}
          onChange={(e) => setRoleId(e.target.value)}
          className="mt-1.5 w-full rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        >
          <option value="">Общий материал</option>
          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={loading}
          className="min-h-10 flex-1 rounded-2xl bg-ink px-4 py-2 text-[14px] font-semibold text-paper disabled:opacity-50"
        >
          {loading ? "Сохраняем…" : "Добавить"}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-10 rounded-2xl border border-line bg-card px-4 py-2 text-[14px] font-semibold text-ink"
        >
          Отмена
        </button>
      </div>
    </form>
  );
}
