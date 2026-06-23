import { Link } from "react-router-dom";

import { Bell, Music, Users } from "@/design/icons";
import { ChevronGo, Eyebrow } from "@/design/ui";
import { useTeam } from "@/features/teams/TeamProvider";
import { isLeaderPlus } from "@/lib/accessLevel";

interface HubLink {
  to: string;
  title: string;
  description: string;
  icon: typeof Users;
  leaderOnly?: boolean;
}

/** Хаб управления командой — карточки-разделы. */
export function TeamHubContent() {
  const { teamId, currentTeam } = useTeam();

  if (!teamId) return null;

  const base = `/t/${teamId}`;
  const leaderPlus = isLeaderPlus(currentTeam?.access_level ?? "");
  const name = currentTeam?.name ?? "Команда";

  const links: HubLink[] = [
    {
      to: `${base}/members`,
      title: "Участники",
      description: "Состав, функции и доступность",
      icon: Users,
    },
    {
      to: `${base}/roles`,
      title: "Функции команды",
      description: "Барабаны, вокал, клавиши и свои роли",
      icon: Users,
    },
    {
      to: `${base}/songs`,
      title: "Библиотека песен",
      description: "Все песни и материалы команды",
      icon: Music,
    },
    {
      to: `${base}/invites`,
      title: "Приглашения",
      description: "Ссылки и QR для новых людей",
      icon: Users,
      leaderOnly: true,
    },
    {
      to: `${base}/settings/notifications`,
      title: "Telegram-канал",
      description: "Уведомления и объявления команде",
      icon: Bell,
      leaderOnly: true,
    },
    {
      to: `${base}/leader`,
      title: "Режим лидера",
      description: "Явка и сбор команды на служение",
      icon: Users,
      leaderOnly: true,
    },
  ];

  const visible = links.filter((l) => !l.leaderOnly || leaderPlus);

  return (
    <>
      <header className="animate-riseIn">
        <Eyebrow>Команда</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">{name}</h1>
        <p className="mt-1 text-[14px] text-muted">Участники, контент и настройки</p>
      </header>

      <section className="animate-riseIn mt-7 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
        {visible.map((item, index) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex min-h-11 items-center gap-4 p-4 transition hover:bg-paper active:scale-[0.98] ${
                index < visible.length - 1 ? "border-b border-lineSoft" : ""
              }`}
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-paper text-inkSoft">
                <Icon width={20} height={20} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{item.title}</p>
                <p className="truncate text-[13px] text-muted">{item.description}</p>
              </div>
              <ChevronGo />
            </Link>
          );
        })}
      </section>

      <Link
        to="/profile"
        className="animate-riseIn mt-5 flex min-h-11 items-center justify-center rounded-2xl border border-line bg-card px-4 py-3 text-[14px] font-semibold text-inkSoft transition hover:bg-paper"
      >
        Лимиты тарифа — в профиле
      </Link>
    </>
  );
}
