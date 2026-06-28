import { useState } from "react";

import { TonikaSelect } from "@/components/TonikaSelect";
import {
  fileMaterialKind,
  linkMaterialKind,
  MAX_UPLOAD_BYTES,
  uploadTeamFile,
} from "@/features/files/api";
import type { TeamRoleRead } from "@/features/songs/types";
import { useTeamUsage } from "@/features/usage/hooks";
import { ApiError } from "@/lib/api";

type AddMode = "link" | "file";

interface SongMaterialsAddFormProps {
  teamId: string;
  roles: TeamRoleRead[];
  onSubmit: (payload: {
    kind: string;
    title: string;
    url?: string;
    file_id?: string;
    team_role_id: string | null;
    note?: string | null;
  }) => Promise<void>;
  onCancel: () => void;
}

/** Форма добавления разбора: ссылка или файл (Team+). */
export function SongMaterialsAddForm({
  teamId,
  roles,
  onSubmit,
  onCancel,
}: SongMaterialsAddFormProps) {
  const usageQuery = useTeamUsage(teamId);
  const canUploadFiles = (usageQuery.data?.limits.max_storage_bytes ?? 0) > 0;

  const [mode, setMode] = useState<AddMode>("link");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [roleId, setRoleId] = useState<string>("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError("Укажите название разбора");
      return;
    }

    setLoading(true);
    try {
      if (mode === "link") {
        const trimmedUrl = url.trim();
        const trimmedNote = note.trim();
        if (!trimmedUrl && !trimmedNote) {
          setError("Укажите ссылку или текст заметки");
          return;
        }
        if (trimmedUrl) {
          await onSubmit({
            kind: linkMaterialKind(trimmedUrl),
            title: trimmedTitle,
            url: trimmedUrl,
            team_role_id: roleId || null,
          });
        } else {
          await onSubmit({
            kind: "note",
            title: trimmedTitle,
            note: trimmedNote,
            team_role_id: roleId || null,
          });
        }
      } else {
        if (!canUploadFiles) {
          setError("Загрузка файлов доступна на тарифе Team и выше");
          return;
        }
        if (!selectedFile) {
          setError("Выберите файл");
          return;
        }
        if (selectedFile.size > MAX_UPLOAD_BYTES) {
          setError("Файл больше 50 МБ");
          return;
        }
        const registered = await uploadTeamFile(teamId, selectedFile);
        await onSubmit({
          kind: fileMaterialKind(selectedFile),
          title: trimmedTitle,
          file_id: registered.id,
          team_role_id: roleId || null,
        });
      }

      setTitle("");
      setUrl("");
      setNote("");
      setRoleId("");
      setSelectedFile(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Не удалось добавить разбор");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="mt-3 space-y-3 rounded-3xl border border-line bg-paper p-4"
    >
      <div className="flex gap-1 rounded-full border border-line bg-card p-1">
        {(
          [
            { id: "link" as const, label: "Ссылка" },
            { id: "file" as const, label: "Файл" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={`min-h-9 flex-1 rounded-full px-3 text-[13px] font-semibold transition active:scale-95 ${
              mode === tab.id ? "bg-ink text-paper" : "text-muted hover:text-ink"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {mode === "file" && !canUploadFiles && (
        <p className="rounded-2xl border border-line bg-card px-3 py-2 text-[13px] text-muted">
          Загрузка PDF и аудио доступна на тарифе Team и выше. На Free можно добавлять только
          ссылки.
        </p>
      )}

      <label className="block min-w-0">
        <span className="text-[13px] font-semibold text-ink">Название</span>
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="mt-1.5 block min-h-11 w-full min-w-0 rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
        />
      </label>

      {mode === "link" ? (
        <>
          <label className="block min-w-0">
            <span className="text-[13px] font-semibold text-ink">Ссылка</span>
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://…"
              className="mt-1.5 block min-h-11 w-full min-w-0 rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
            />
          </label>
          <label className="block min-w-0">
            <span className="text-[13px] font-semibold text-ink">
              Или текст заметки <span className="font-normal text-muted">(без ссылки)</span>
            </span>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              className="mt-1.5 block w-full min-w-0 rounded-2xl border border-line bg-card px-3 py-2.5 text-[15px] text-ink outline-none focus:border-ember focus:ring-2 focus:ring-emberSoft"
            />
          </label>
        </>
      ) : (
        canUploadFiles && (
          <label className="block min-w-0">
            <span className="text-[13px] font-semibold text-ink">Файл (PDF или аудио, до 50 МБ)</span>
            <input
              type="file"
              accept=".pdf,audio/*,application/pdf"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="mt-1.5 block w-full min-w-0 text-[14px] text-ink"
            />
          </label>
        )
      )}

      <TonikaSelect
        label="Функция"
        value={roleId}
        onChange={setRoleId}
        options={[
          { value: "", label: "Общий разбор" },
          ...roles.map((role) => ({ value: role.id, label: role.name })),
        ]}
      />

      {error && (
        <p className="rounded-2xl bg-claretSoft px-3 py-2 text-[13px] text-claret">{error}</p>
      )}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={loading || (mode === "file" && !canUploadFiles)}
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
