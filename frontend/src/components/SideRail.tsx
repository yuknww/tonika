import { NavLink, useLocation, useParams } from "react-router-dom";

import { Mark } from "@/design/ui";
import { useAuth } from "@/features/auth/AuthProvider";
import { buildNavItems, resolveNavItemActive } from "@/lib/nav";

/** Боковая навигация (планшет/desktop). */
export function SideRail() {
  const { teamId } = useParams<{ teamId?: string }>();
  const { pathname } = useLocation();
  const { memberships } = useAuth();
  const items = buildNavItems(
    teamId,
    memberships.map((m) => m.team_id),
  );

  return (
    <aside className="sticky top-0 hidden h-screen w-[88px] shrink-0 flex-col items-center gap-2 border-r border-line bg-card/60 py-6 md:flex lg:w-[220px] lg:items-stretch lg:px-4">
      <NavLink to="/" className="mb-6 flex items-center gap-2 px-1 lg:px-2">
        <Mark size={36} />
        <span className="hidden font-display text-xl text-ink lg:block">Tonika</span>
      </NavLink>
      {items.map((item) => {
        const { to, label, Icon, end } = item;
        const active = resolveNavItemActive(item, pathname);
        return (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={`flex items-center gap-3 rounded-2xl px-3 py-3 text-sm font-semibold transition lg:px-3 ${
              active
                ? "bg-ember text-white shadow-warm"
                : "text-muted hover:bg-ink/5 hover:text-ink"
            }`}
          >
            <Icon width={20} height={20} />
            <span className="hidden lg:block">{label}</span>
          </NavLink>
        );
      })}
      <div className="mt-auto hidden rounded-2xl bg-ink p-4 text-paper lg:block">
        <p className="font-display text-lg leading-tight">Pro</p>
        <p className="mt-1 text-[12px] text-paper/70">Больше команд и live mode без лимитов</p>
      </div>
    </aside>
  );
}
