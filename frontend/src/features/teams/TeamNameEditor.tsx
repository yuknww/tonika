import { useState } from "react";

import { RoleEditorSheet } from "@/features/roles/RoleEditorSheet";
import { useUpdateTeam } from "@/features/teams/hooks";

interface TeamNameEditorProps {
  teamId: string;
  name: string;
}

/** Кнопка и sheet переименования команды (только для owner). */
export function TeamNameEditor({ teamId, name }: TeamNameEditorProps) {
  const [open, setOpen] = useState(false);
  const updateTeam = useUpdateTeam(teamId);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-2 min-h-11 rounded-2xl border border-line bg-paper px-4 text-[13px] font-semibold text-inkSoft transition hover:bg-emberSoft/50 active:scale-[0.98]"
      >
        Изменить название
      </button>
      <RoleEditorSheet
        open={open}
        onClose={() => setOpen(false)}
        title="Название команды"
        initialName={name}
        submitLabel="Сохранить"
        maxLength={120}
        placeholder="Например, Молодёжка"
        onSubmit={async (nextName) => {
          await updateTeam.mutateAsync({ name: nextName });
        }}
      />
    </>
  );
}
