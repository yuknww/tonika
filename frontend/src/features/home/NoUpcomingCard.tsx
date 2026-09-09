import { Link } from "react-router-dom";

import { Calendar, Plus, Users } from "@/design/icons";
import { Eyebrow } from "@/design/ui";

interface NoUpcomingCardProps {
  /** Команда, в контексте которой предлагаем действия (последняя выбранная). */
  teamId: string | null;
  /** leader+ может запланировать служение и позвать людей. */
  canPlan: boolean;
}

const ACTION_BASE =
  "flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3 text-[15px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember active:scale-[0.98] sm:flex-none sm:px-6";

/** Нет ближайших служений: и как отдельный экран, и как блок рядом с «Ждут ответа». */
export function NoUpcomingCard({ teamId, canPlan }: NoUpcomingCardProps) {
  return (
    <section className="animate-riseIn overflow-hidden rounded-4xl bg-card shadow-warmLg">
      <div className="flex items-start justify-between gap-4 p-6 md:p-7">
        <div className="min-w-0 flex-1">
          <Eyebrow>Ближайшее</Eyebrow>

          <h2 className="mt-2 text-balance font-sans text-[1.75rem] font-bold leading-tight text-ink">
            В расписании пусто
          </h2>

          <p className="mt-1.5 max-w-[32rem] text-[14px] leading-relaxed text-muted">
            {canPlan
              ? "Создайте служение и назначьте состав\u00A0— команда получит уведомление и подтвердит участие."
              : "Как только лидер назначит вас на служение, оно появится здесь."}
          </p>
        </div>

        <span
          className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-paper text-muted"
          aria-hidden
        >
          <Calendar width={22} height={22} />
        </span>
      </div>

      {teamId && (
        <div className="flex flex-col gap-2.5 border-t border-lineSoft bg-paper/70 px-6 py-3.5 sm:flex-row sm:flex-wrap md:px-7">
          {canPlan ? (
            <>
              <Link
                to={`/t/${teamId}/events/new`}
                className={`${ACTION_BASE} bg-ink text-paper shadow-warm hover:bg-inkSoft`}
              >
                <Plus width={17} height={17} />
                Создать служение
              </Link>
              <Link
                to={`/t/${teamId}/invites`}
                className={`${ACTION_BASE} border border-line bg-card text-ink hover:bg-paper`}
              >
                <Users width={17} height={17} />
                Пригласить участников
              </Link>
            </>
          ) : (
            <Link
              to={`/t/${teamId}/services`}
              className={`${ACTION_BASE} border border-line bg-card text-ink hover:bg-paper`}
            >
              <Calendar width={17} height={17} />
              Календарь команды
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
