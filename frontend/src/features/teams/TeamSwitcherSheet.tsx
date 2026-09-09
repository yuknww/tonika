import { Link, useNavigate } from "react-router-dom";

import { BottomSheet } from "@/components/BottomSheet";
import { ChevronGo } from "@/design/ui";
import { useTeam } from "@/features/teams/TeamProvider";
import { formatAccessLevel, isLeaderPlus } from "@/lib/accessLevel";
import { teamAvatarClass, teamInitial } from "@/lib/teamAvatar";

interface TeamSwitcherSheetProps {
  open: boolean;
  onClose: () => void;
}

/** Bottom sheet переключения команд и быстрых действий. */
export function TeamSwitcherSheet({ open, onClose }: TeamSwitcherSheetProps) {
  const { teamId, teams, switchTeam } = useTeam();
  const navigate = useNavigate();

  const handleSwitch = (id: string) => {
    onClose();
    if (id !== teamId) {
      switchTeam(id);
    }
  };

  const handleManage = () => {
    if (!teamId) return;
    onClose();
    navigate(`/t/${teamId}/team`);
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="Команды">
      <ul className="space-y-2">
        {teams.map((team) => {
          const active = team.id === teamId;
          return (
            <li key={team.id}>
              <button
                type="button"
                onClick={() => handleSwitch(team.id)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition active:scale-[0.98] ${
                  active ? "bg-emberSoft ring-1 ring-ember/30" : "hover:bg-paper"
                }`}
              >
                <span
                  className={`grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-lg leading-none ${teamAvatarClass(team.id)}`}
                >
                  {teamInitial(team.name)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{team.name}</p>
                  <p className="truncate text-[12px] text-muted">
                    {formatAccessLevel(team.access_level)}
                    {isLeaderPlus(team.access_level) ? " · лидер" : ""}
                  </p>
                </div>
                {active && (
                  <span className="shrink-0 rounded-full bg-ember px-2 py-0.5 text-[11px] font-semibold text-onAccent">
                    сейчас
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>

      {teamId && (
        <button
          type="button"
          onClick={handleManage}
          className="mt-4 flex min-h-11 w-full items-center justify-between rounded-2xl border border-line bg-paper px-4 py-3 text-left transition hover:bg-emberSoft active:scale-[0.98]"
        >
          <span className="font-semibold text-ink">Управление этой командой</span>
          <ChevronGo />
        </button>
      )}

      <div className="mt-3 grid gap-2">
        <Link
          to="/teams"
          onClick={onClose}
          className="flex min-h-11 items-center justify-center rounded-2xl border border-line bg-card px-4 py-3 text-[14px] font-semibold text-inkSoft transition hover:bg-paper"
        >
          Все команды
        </Link>
        <Link
          to="/teams/new"
          onClick={onClose}
          className="flex min-h-11 items-center justify-center rounded-2xl bg-ink px-4 py-3 text-[14px] font-semibold text-paper shadow-warm transition active:scale-[0.98]"
        >
          Создать команду
        </Link>
      </div>
    </BottomSheet>
  );
}
