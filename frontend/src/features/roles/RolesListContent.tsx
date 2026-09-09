import { useState } from "react";

import { ToastBanner } from "@/components/ToastBanner";
import { ScreenEmpty, ScreenError, ScreenLoading } from "@/components/ScreenState";
import { Eyebrow, RoleChip } from "@/design/ui";
import { RoleEditorSheet } from "@/features/roles/RoleEditorSheet";
import {
  useArchiveRole,
  useCreateRole,
  useTeamRoles,
  useUpdateRole,
  type TeamRoleRead,
} from "@/features/roles/hooks";
import { useTeamUsage } from "@/features/usage/hooks";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus } from "@/lib/accessLevel";

interface RolesListContentProps {
  teamId: string;
}

type EditorMode =
  | { kind: "create" }
  | { kind: "edit"; role: TeamRoleRead };

/** Список функций команды (team_role) с управлением для leader+. */
export function RolesListContent({ teamId }: RolesListContentProps) {
  const { currentTeam } = useTeam();
  const { data, isPending, isError, error, refetch } = useTeamRoles(teamId);
  const usageQuery = useTeamUsage(isLeaderPlus(currentTeam?.access_level ?? "") ? teamId : null);
  const createRole = useCreateRole(teamId);
  const updateRole = useUpdateRole(teamId);
  const archiveRole = useArchiveRole(teamId);

  const leaderPlus = isLeaderPlus(currentTeam?.access_level ?? "");
  const customRolesEnabled = usageQuery.data?.features?.custom_roles ?? true;

  const [editor, setEditor] = useState<EditorMode | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  if (isPending) {
    return <ScreenLoading label="Загружаем функции…" />;
  }

  if (isError) {
    return (
      <ScreenError
        title="Не удалось загрузить функции"
        description={error?.message}
        action={
          <button
            type="button"
            onClick={() => void refetch()}
            className="rounded-2xl bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper"
          >
            Повторить
          </button>
        }
      />
    );
  }

  const roles = data ?? [];

  const handleArchive = async (role: TeamRoleRead) => {
    const message =
      "Убрать функцию «" +
      role.name +
      "» из списка? Она останется в истории назначений и у участников, у которых уже указана.";
    if (!window.confirm(message)) {
      return;
    }
    try {
      await archiveRole.mutateAsync(role.id);
      setToast(`Функция «${role.name}» убрана`);
    } catch (err) {
      setToast(err instanceof Error ? err.message : "Не удалось убрать функцию");
    }
  };

  const handleEditorSubmit = async (name: string) => {
    if (editor?.kind === "create") {
      await createRole.mutateAsync({ name });
      setToast(`Функция «${name}» добавлена`);
      return;
    }
    if (editor?.kind === "edit") {
      await updateRole.mutateAsync({ roleId: editor.role.id, body: { name } });
      setToast(`Функция переименована в «${name}»`);
    }
  };

  return (
    <>
      {toast && <ToastBanner message={toast} onDismiss={() => setToast(null)} />}

      <header className="animate-riseIn">
        <Eyebrow>{roles.length} функций</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">Функции команды</h1>
        <p className="mt-1 text-[14px] text-muted">
          Инструменты и роли в служении — барабаны, вокал, звук…
        </p>
      </header>

      {leaderPlus && !customRolesEnabled && (
        <p className="animate-riseIn mt-5 rounded-3xl border border-line bg-paper px-4 py-3 text-[13px] text-muted">
          Добавление и изменение функций доступно на тарифе Team и выше.
        </p>
      )}

      {leaderPlus && customRolesEnabled && (
        <button
          type="button"
          onClick={() => setEditor({ kind: "create" })}
          className="animate-riseIn mt-5 min-h-[44px] w-full rounded-2xl bg-ember px-5 py-3 text-[14px] font-semibold text-onAccent active:scale-[0.98]"
        >
          Добавить функцию
        </button>
      )}

      {roles.length === 0 ? (
        <div className="mt-8">
          <ScreenEmpty
            title="Функции не найдены"
            description={
              leaderPlus && customRolesEnabled
                ? "Добавьте функции, которые нужны вашей команде."
                : "При создании команды должен появиться стандартный набор — проверьте позже."
            }
          />
        </div>
      ) : (
        <section className="animate-riseIn mt-6 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
          <ul>
            {roles.map((role, index) => (
              <li
                key={role.id}
                className={`flex min-h-[3.75rem] items-center justify-between gap-3 px-5 py-4 ${
                  index !== roles.length - 1 ? "border-b border-lineSoft" : ""
                }`}
              >
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <RoleChip>{role.name}</RoleChip>
                  {role.is_default && (
                    <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] font-semibold text-muted">
                      стандартная
                    </span>
                  )}
                </div>

                {leaderPlus && customRolesEnabled && (
                  <div className="flex shrink-0 items-center gap-2">
                    {!role.is_default && (
                      <button
                        type="button"
                        onClick={() => setEditor({ kind: "edit", role })}
                        className="min-h-[44px] rounded-2xl border border-line bg-paper px-3 text-[13px] font-semibold text-ink active:scale-[0.98]"
                      >
                        Изменить
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={archiveRole.isPending}
                      onClick={() => void handleArchive(role)}
                      className="min-h-[44px] rounded-2xl border border-lineSoft bg-paper px-3 text-[13px] font-semibold text-muted active:scale-[0.98] disabled:opacity-50"
                    >
                      Убрать
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <RoleEditorSheet
        open={editor !== null}
        onClose={() => setEditor(null)}
        title={editor?.kind === "edit" ? "Переименовать функцию" : "Новая функция"}
        initialName={editor?.kind === "edit" ? editor.role.name : ""}
        submitLabel={editor?.kind === "edit" ? "Сохранить" : "Добавить"}
        onSubmit={handleEditorSubmit}
      />
    </>
  );
}
