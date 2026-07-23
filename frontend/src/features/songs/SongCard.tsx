import { memo } from "react";
import { Link } from "react-router-dom";

import { Lock } from "@/design/icons";
import { ChevronGo, RoleChip } from "@/design/ui";
import { MaterialProgressBadge } from "@/features/songs/MaterialProgressBadge";
import { formatLastSung } from "@/features/songs/lastSung";
import type { SongRead } from "@/features/songs/types";

interface SongCardProps {
  song: SongRead;
  teamId: string;
  newMaterialsCount?: number;
}

/** Карточка песни в библиотеке. Заблокированная лимитом тарифа — не кликабельна. */
export const SongCard = memo(function SongCard({
  song,
  teamId,
  newMaterialsCount = 0,
}: SongCardProps) {
  const meta = [song.artist, song.default_key, formatLastSung(song.last_sung_at)]
    .filter(Boolean)
    .join(" · ");

  if (song.locked) {
    return (
      <div
        className="flex items-center gap-3 rounded-3xl border border-dashed border-line bg-paper/60 p-4"
        title="Песня заблокирована лимитом тарифа"
      >
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper text-muted">
          <Lock width={18} height={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-muted">{song.title}</p>
          <p className="text-[12px] text-muted">Доступна на старшем тарифе</p>
        </div>
      </div>
    );
  }

  return (
    <Link
      to={`/t/${teamId}/songs/${song.id}`}
      className="flex items-center gap-3 rounded-3xl border border-line bg-card p-4 shadow-warm transition hover:bg-paper active:scale-[0.99]"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-paper font-mono text-[13px] font-bold text-inkSoft">
        {song.default_key ?? "♪"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink">{song.title}</p>
        <p className="truncate text-[13px] text-muted">{meta}</p>
        {song.tags.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {song.tags.slice(0, 3).map((tag) => (
              <RoleChip key={tag}>{tag}</RoleChip>
            ))}
          </div>
        )}
      </div>
      {newMaterialsCount > 0 && <MaterialProgressBadge status="not_opened" count={newMaterialsCount} />}
      <ChevronGo />
    </Link>
  );
});
