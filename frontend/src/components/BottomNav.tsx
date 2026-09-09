import { NavLink, useLocation, useParams } from "react-router-dom";

import { buildNavItems, resolveNavItemActive } from "@/lib/nav";
import { useAuth } from "@/features/auth/AuthProvider";

/** Нижняя навигация — основной способ перемещения на телефоне. */
export function BottomNav() {
  const { teamId } = useParams<{ teamId?: string }>();
  const { pathname } = useLocation();
  const { memberships } = useAuth();
  const items = buildNavItems(
    teamId,
    memberships.map((m) => m.team_id),
  );

  if (typeof window !== "undefined" && new URLSearchParams(window.location.search).has("shot")) {
    return null;
  }

  return (
    <nav className="pointer-events-none sticky bottom-0 z-20 mt-auto px-4 pb-4 md:hidden">
      <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-between rounded-full border border-line bg-card/90 px-2 py-1.5 shadow-warm backdrop-blur">
        {items.map((item) => {
          const { to, label, Icon, end } = item;
          const active = resolveNavItemActive(item, pathname);
          return (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-[10px] font-medium transition ${
                active ? "text-ink" : "text-muted"
              }`}
            >
              <span
                className={`grid h-9 w-9 place-items-center rounded-full transition ${
                  active ? "bg-ember text-onAccent shadow-warm" : ""
                }`}
              >
                <Icon width={19} height={19} />
              </span>
              {label}
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}
