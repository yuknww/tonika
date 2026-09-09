import { Link } from "react-router-dom";

import { Plus } from "@/design/icons";
import { Eyebrow } from "@/design/ui";

const STEPS = [
  { title: "Создать команду", hint: "Название и город\u00A0— меньше минуты" },
  { title: "Позвать своих", hint: "Ссылка или QR прямо в Telegram" },
  { title: "Запланировать служение", hint: "Сет-лист, состав, напоминания" },
];

/** Первый вход без команд: объясняем, с чего начать, и ведём к созданию команды. */
export function StartTeamCard() {
  return (
    <section className="animate-riseIn overflow-hidden rounded-4xl bg-card shadow-warmLg lg:grid lg:grid-cols-[1.15fr_0.85fr]">
      <div className="p-6 md:p-8">
        <Eyebrow>Первый шаг</Eyebrow>

        <h2 className="mt-2 text-balance font-display text-[2.1rem] leading-[1.05] text-ink">
          Соберите свою команду
        </h2>

        <p className="mt-3 max-w-[34rem] text-[15px] leading-relaxed text-inkSoft">
          Служения, сет-листы и разборы живут внутри команды. Создайте свою&nbsp;— это займёт минуту.
        </p>

        <p className="mt-2 max-w-[34rem] text-[13px] leading-relaxed text-muted">
          Уже позвали? Откройте ссылку-приглашение из чата&nbsp;— она добавит вас автоматически.
        </p>

        <Link
          to="/teams/new"
          className="mt-6 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl bg-ink px-6 py-3.5 text-[15px] font-semibold text-paper shadow-warm transition hover:bg-inkSoft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember active:scale-[0.98] md:inline-flex md:w-auto"
        >
          <Plus width={18} height={18} />
          Создать команду
        </Link>
      </div>

      <ol className="grid content-start gap-4 border-t border-lineSoft bg-paper/70 px-6 py-5 md:px-8 lg:content-between lg:gap-5 lg:border-l lg:border-t-0 lg:p-8">
        {STEPS.map((step, index) => (
          <li key={step.title} className="flex items-start gap-4">
            <span
              className={`grid h-10 w-10 shrink-0 place-items-center rounded-full font-display text-[17px] leading-none ${
                index === 0 ? "bg-ink text-paper" : "border border-line bg-card text-muted"
              }`}
              aria-hidden
            >
              {index + 1}
            </span>
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-ink">{step.title}</p>
              <p className="mt-1 text-[14px] leading-snug text-muted">{step.hint}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
