import { Link } from "react-router-dom";

import { ChevronGo } from "@/design/ui";
import type { MeToLearn } from "@/features/me/types";

interface ToLearnSectionProps {
  items: MeToLearn[];
}

/** Блок «Что разобрать» — материалы по функциям (кросс-командно). */
export function ToLearnSection({ items }: ToLearnSectionProps) {
  return (
    <section className="mt-7 pb-8">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-2xl text-ink">Что разобрать</h3>
        {items.length > 0 && (
          <span className="text-[13px] text-muted">
            {items.length} {pluralItems(items.length)}
          </span>
        )}
      </div>

      {items.length === 0 ? (
        <p className="mt-4 rounded-4xl border border-line bg-card p-6 text-center text-[14px] text-muted shadow-warm">
          Все разборы пройдены — отличная работа!
        </p>
      ) : (
        <div className="mt-4 overflow-hidden rounded-4xl border border-line bg-card shadow-warm">
          {items.map((item, i) => (
            <Link
              key={item.material_id}
              to={`/t/${item.team_id}/songs/${item.song_id}`}
              className={`flex w-full items-center gap-4 p-4 text-left transition hover:bg-paper ${
                i !== items.length - 1 ? "border-b border-lineSoft" : ""
              }`}
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper font-mono text-[13px] font-semibold text-inkSoft">
                {item.team_name.charAt(0)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-ink">{item.song_title}</p>
                <p className="truncate text-[13px] text-muted">
                  {item.team_name}
                  {item.role_name ? ` · ${item.role_name}` : ""} · {item.title}
                </p>
              </div>
              {item.progress === "not_opened" && (
                <span className="rounded-full bg-ember px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">
                  новое
                </span>
              )}
              <ChevronGo />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

function pluralItems(n: number): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 14) return "материалов";
  if (mod10 === 1) return "материал";
  if (mod10 >= 2 && mod10 <= 4) return "материала";
  return "материалов";
}
