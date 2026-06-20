import type { ComponentType, SVGProps } from "react";

import { Drum, Keys, Mic, Music } from "@/design/icons";
import { ChevronGo } from "@/design/ui";
import {
  nextProgressStatus,
  progressChipClass,
  progressLabel,
} from "@/features/songs/progress";
import type {
  MaterialProgressStatus,
  MaterialRead,
  MaterialWithProgressRead,
  TeamRoleRead,
} from "@/features/songs/types";

type IconProps = SVGProps<SVGSVGElement>;

function BassIcon(props: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      width={18}
      height={18}
      {...props}
    >
      <path d="M7 18.5a5 3.5 0 1 0 10 0 5 3.5 0 0 0-10 0z" />
      <line x1="12" y1="15" x2="12" y2="5.5" />
      <path d="M10 5.5h4" />
      <line x1="10" y1="5.5" x2="9" y2="3.5" />
      <line x1="14" y1="5.5" x2="15" y2="3.5" />
      <circle cx="12" cy="18.5" r="1.5" />
    </svg>
  );
}

function roleIcon(roleName: string | null): ComponentType<IconProps> {
  const name = (roleName ?? "").toLowerCase();
  if (name.includes("бараб")) return Drum;
  if (name.includes("бас")) return BassIcon;
  if (name.includes("клав")) return Keys;
  if (name.includes("вокал") || name.includes("мик")) return Mic;
  return Music;
}

interface SongMaterialsSectionProps {
  materials: (MaterialRead | MaterialWithProgressRead)[];
  roles: TeamRoleRead[];
  canManage: boolean;
  onProgress?: (materialId: string, status: MaterialProgressStatus) => void;
  onAddClick?: () => void;
}

/** Список материалов песни с прогресс-чипами. */
export function SongMaterialsSection({
  materials,
  roles,
  canManage,
  onProgress,
  onAddClick,
}: SongMaterialsSectionProps) {
  const roleNameById = new Map(roles.map((role) => [role.id, role.name]));

  if (materials.length === 0 && !canManage) {
    return (
      <p className="mt-4 text-[13px] text-muted">
        Для ваших функций материалы пока не добавлены.
      </p>
    );
  }

  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold text-muted">Материалы</p>
        {canManage && onAddClick && (
          <button
            type="button"
            onClick={onAddClick}
            className="text-[12px] font-semibold text-ember transition hover:text-emberStrong"
          >
            + Добавить
          </button>
        )}
      </div>

      {materials.length === 0 ? (
        <p className="rounded-3xl border border-line bg-paper px-4 py-3 text-[13px] text-muted">
          Материалов пока нет — добавьте ссылку на разбор.
        </p>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-line">
          {materials.map((material, index) => {
            const roleName = material.team_role_id
              ? roleNameById.get(material.team_role_id) ?? null
              : null;
            const Icon = roleIcon(roleName);
            const progress =
              "progress" in material ? material.progress : ("not_opened" as MaterialProgressStatus);
            const href = material.url ?? undefined;

            return (
              <div
                key={material.id}
                className={`flex items-center gap-3 p-3.5 ${
                  index !== materials.length - 1 ? "border-b border-lineSoft" : ""
                }`}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper text-inkSoft">
                  <Icon width={18} height={18} />
                </span>
                <div className="min-w-0 flex-1">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-semibold text-ink transition hover:text-ember"
                    >
                      {material.title}
                    </a>
                  ) : (
                    <p className="text-sm font-semibold text-ink">{material.title}</p>
                  )}
                  <p className="truncate text-[12px] text-muted">
                    {roleName ?? "Общий"}
                    {material.note ? ` · ${material.note}` : ""}
                  </p>
                </div>
                {onProgress ? (
                  <button
                    type="button"
                    onClick={() => onProgress(material.id, nextProgressStatus(progress))}
                    className={`rounded-full px-2.5 py-1 text-[12px] font-semibold transition active:scale-95 ${progressChipClass(progress)}`}
                    aria-label={`Прогресс: ${progressLabel(progress)}. Нажмите для смены.`}
                  >
                    {progressLabel(progress)}
                  </button>
                ) : (
                  <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${progressChipClass(progress)}`}>
                    {progressLabel(progress)}
                  </span>
                )}
                {href && <ChevronGo />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
