import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/features/auth/AuthProvider";
import { useMyMembership, useRemoveMember } from "@/features/members/hooks";
import { useTeam } from "@/features/teams/TeamProvider";
import { ApiError } from "@/lib/api";
import { clearLastTeamId, setLastTeamId } from "@/lib/tokens";

/** Self-leave для member/song_editor — только кнопка, без карточки. */
export function LeaveTeamButton() {
  const { teamId, currentTeam, teams } = useTeam();
  const { memberships } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { myMember, isPending: myMemberPending } = useMyMembership(teamId);
  const removeMutation = useRemoveMember(teamId ?? "");
  const [error, setError] = useState<string | null>(null);

  const activeMembership = memberships.find((m) => m.team_id === teamId);
  const canLeaveTeam =
    activeMembership?.access_level === "member" ||
    activeMembership?.access_level === "song_editor";

  if (!teamId || !currentTeam || !canLeaveTeam) {
    return null;
  }

  const handleLeaveTeam = () => {
    if (!myMember) return;
    if (
      !window.confirm(
        `Покинуть команду «${currentTeam.name}»? Назначения на будущие служения будут сняты.`,
      )
    ) {
      return;
    }
    setError(null);
    removeMutation.mutate(myMember.membership_id, {
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: ["me"] });
        await queryClient.invalidateQueries({ queryKey: ["teams"] });
        const remaining = teams.filter((t) => t.id !== teamId);
        const nextTeam = remaining[0]?.id ?? null;
        if (nextTeam) {
          setLastTeamId(nextTeam);
          navigate(`/t/${nextTeam}/team`, { replace: true });
        } else {
          clearLastTeamId();
          navigate("/", { replace: true });
        }
      },
      onError: (err) => {
        setError(
          err instanceof ApiError ? err.message : "Не удалось покинуть команду",
        );
      },
    });
  };

  return (
    <div className="animate-riseIn mt-8 flex flex-col items-center gap-2 pb-8">
      {error && (
        <p className="max-w-sm text-center text-[13px] text-claret">{error}</p>
      )}
      <button
        type="button"
        disabled={removeMutation.isPending || myMemberPending || !myMember}
        onClick={handleLeaveTeam}
        className="min-h-11 text-[15px] font-semibold text-claret transition active:scale-95 disabled:opacity-60"
      >
        {removeMutation.isPending ? "Выходим…" : "Покинуть команду"}
      </button>
    </div>
  );
}
