import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { BottomSheet } from "@/components/BottomSheet";
import { useAuth } from "@/features/auth/AuthProvider";
import { MemberRolesEditor } from "@/features/members/MemberRolesEditor";
import { PRIMARY_ROLE_HINT } from "@/features/members/memberRolesDisplay";
import { useMyMembership } from "@/features/members/hooks";
import {
  isRolesSetupSkipped,
  markRolesSetupSkipped,
} from "@/features/members/memberRolesAccess";
import type { MemberRead } from "@/features/events/types";

/** Мягкий онбординг: предложить указать функции, если список пуст. */
export function MemberRolesSetupGate() {
  const { teamId } = useParams<{ teamId: string }>();
  const { user } = useAuth();
  const { myMember, isSuccess, isFetching } = useMyMembership(teamId ?? null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!teamId || !user?.id || !isSuccess || isFetching || !myMember) return;

    const needsSetup = myMember.roles.length === 0;
    const skipped = isRolesSetupSkipped(teamId);

    if (needsSetup && !skipped) {
      setOpen(true);
    }
  }, [teamId, user?.id, isSuccess, isFetching, myMember]);

  if (!teamId || !myMember) return null;

  const handleClose = () => {
    markRolesSetupSkipped(teamId);
    setOpen(false);
  };

  const handleSaved = (member: MemberRead) => {
    setOpen(false);
    if (member.roles.length === 0) {
      markRolesSetupSkipped(teamId);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      title="Твои функции в команде"
      titleId="member-roles-setup-title"
    >
      <p className="mb-4 text-[14px] text-muted">
        Укажи инструменты и роли, которые можешь закрывать на служениях — так команда увидит твои
        навыки, а ты получишь нужные разборы. {PRIMARY_ROLE_HINT}
      </p>
      <MemberRolesEditor
        teamId={teamId}
        membershipId={myMember.membership_id}
        initialRoles={myMember.roles}
        onSaved={handleSaved}
        compact
      />
      <button
        type="button"
        onClick={handleClose}
        className="mt-4 flex min-h-11 w-full items-center justify-center text-[14px] font-semibold text-muted transition active:scale-95"
      >
        Указать позже
      </button>
    </BottomSheet>
  );
}
