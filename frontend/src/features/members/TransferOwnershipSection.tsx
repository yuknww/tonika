import { useNavigate } from "react-router-dom";

import type { MemberRead } from "@/features/events/types";
import { useTransferOwnership } from "@/features/members/hooks";
import { ApiError } from "@/lib/api";

interface TransferOwnershipSectionProps {
  teamId: string;
  member: MemberRead;
}

/** Передача владения командой (owner → другой участник). */
export function TransferOwnershipSection({ teamId, member }: TransferOwnershipSectionProps) {
  const navigate = useNavigate();
  const transfer = useTransferOwnership(teamId);

  const handleTransfer = () => {
    const ok = window.confirm(
      `Передать владение командой участнику ${member.display_name}? Вы станете обычным участником. Это действие нельзя отменить.`,
    );
    if (!ok) return;

    transfer.mutate(member.membership_id, {
      onSuccess: () => {
        navigate(`/t/${teamId}/members`, { replace: true });
      },
      onError: (err) => {
        window.alert(
          err instanceof ApiError ? err.message : "Не удалось передать владение",
        );
      },
    });
  };

  return (
    <section className="animate-riseIn mt-5 rounded-4xl border border-ember/30 bg-emberSoft/20 p-5">
      <h2 className="font-display text-xl text-ink">Передать владение</h2>
      <p className="mt-2 text-[13px] text-muted">
        {member.display_name} станет владельцем команды, включая тариф и настройки.
        Ваш уровень доступа станет «участник».
      </p>
      <button
        type="button"
        disabled={transfer.isPending}
        onClick={handleTransfer}
        className="mt-4 flex min-h-11 w-full items-center justify-center rounded-2xl border border-ember/40 bg-card px-4 py-3 text-[14px] font-semibold text-emberStrong transition active:scale-[0.98] disabled:opacity-60"
      >
        {transfer.isPending ? "Передаём…" : "Передать владение"}
      </button>
    </section>
  );
}
