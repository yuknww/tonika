import { useState, type ComponentType, type SVGProps } from "react";

import { Drum, Keys, Mic, Music } from "@/design/icons";
import { ChevronGo } from "@/design/ui";
import { filesApi } from "@/features/files/api";
import { MaterialNoteSheet } from "@/features/songs/MaterialNoteSheet";
import { MaterialProgressBadge } from "@/features/songs/MaterialProgressBadge";
import {
  nextProgressStatus,
  progressChipClass,
  progressLabel,
} from "@/features/songs/progress";
import type { MaterialProgressStatus, MaterialRead } from "@/features/songs/types";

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

function isNoteMaterial(material: MaterialRead): boolean {
  return material.kind === "note" || (Boolean(material.note) && !material.url && !material.file_id);
}

function hasOpenAction(material: MaterialRead): boolean {
  return Boolean(material.url || material.file_id || isNoteMaterial(material));
}

interface MaterialRowProps {
  material: MaterialRead & { progress?: MaterialProgressStatus };
  roleName: string | null;
  isLast: boolean;
  showProgress: boolean;
  canManage?: boolean;
  onProgress?: (materialId: string, status: MaterialProgressStatus) => void;
  onDelete?: (materialId: string) => void;
  deletePending?: boolean;
}

/** Строка разбора: основная область кликабельна целиком (как в демо Song.tsx). */
export function MaterialRow({
  material,
  roleName,
  isLast,
  showProgress,
  canManage,
  onProgress,
  onDelete,
  deletePending,
}: MaterialRowProps) {
  const [noteOpen, setNoteOpen] = useState(false);
  const [opening, setOpening] = useState(false);
  const Icon = roleIcon(roleName);
  const progress = material.progress ?? "not_opened";
  const subtitle = [roleName ?? "Общий", material.note ? material.note : null]
    .filter(Boolean)
    .join(" · ");

  const markOpened = () => {
    if (showProgress && onProgress && progress === "not_opened") {
      onProgress(material.id, "opened");
    }
  };

  const openExternalUrl = (url: string) => {
    markOpened();
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const openFile = async () => {
    if (!material.file_id) return;
    setOpening(true);
    try {
      const { download_url } = await filesApi.getDownloadUrl(material.file_id);
      markOpened();
      window.open(download_url, "_blank", "noopener,noreferrer");
    } finally {
      setOpening(false);
    }
  };

  const handleRowClick = () => {
    if (isNoteMaterial(material)) {
      markOpened();
      setNoteOpen(true);
      return;
    }
    if (material.url) {
      openExternalUrl(material.url);
      return;
    }
    if (material.file_id) {
      void openFile();
    }
  };

  const handleDelete = () => {
    if (!onDelete) return;
    if (!window.confirm(`Удалить разбор «${material.title}»?`)) return;
    onDelete(material.id);
    setNoteOpen(false);
  };

  const borderClass = isLast ? "" : "border-b border-lineSoft";

  return (
    <>
      <div
        className={`flex min-h-[3.25rem] items-center gap-1 p-1.5 ${borderClass} ${
          opening ? "opacity-70" : ""
        }`}
      >
        <button
          type="button"
          onClick={handleRowClick}
          disabled={opening || !hasOpenAction(material)}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-2 text-left transition hover:bg-paper active:scale-[0.98] disabled:cursor-default disabled:active:scale-100"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-paper text-inkSoft">
            <Icon width={18} height={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{material.title}</p>
            {subtitle && <p className="truncate text-[12px] text-muted">{subtitle}</p>}
          </div>
          {hasOpenAction(material) && <ChevronGo />}
        </button>

        {showProgress &&
          (onProgress ? (
            <button
              type="button"
              onClick={() => onProgress(material.id, nextProgressStatus(progress))}
              className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold transition active:scale-95 ${progressChipClass(progress)}`}
              aria-label={`Прогресс: ${progressLabel(progress)}. Нажмите для смены.`}
            >
              {progressLabel(progress)}
            </button>
          ) : (
            <MaterialProgressBadge status={progress} />
          ))}

        {canManage && onDelete && (
          <button
            type="button"
            disabled={deletePending}
            onClick={handleDelete}
            className="shrink-0 rounded-2xl border border-lineSoft px-2.5 py-2 text-[12px] font-semibold text-muted active:scale-95 disabled:opacity-50"
            aria-label={`Удалить «${material.title}»`}
          >
            ✕
          </button>
        )}
      </div>

      <MaterialNoteSheet
        open={noteOpen}
        title={material.title}
        note={material.note ?? ""}
        roleName={roleName}
        onClose={() => setNoteOpen(false)}
        onDelete={canManage && onDelete ? handleDelete : undefined}
        deletePending={deletePending}
      />
    </>
  );
}
