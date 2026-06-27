/** Человекочитаемые подписи access_level для UI. */
const LABELS: Record<string, string> = {
  owner: "владелец",
  leader: "модератор",
  song_editor: "редактор",
  member: "участник",
  guest: "гость",
};

export interface AccessLevelOption {
  value: string;
  label: string;
  description: string;
}

/** Уровни, которые owner может назначить существующему участнику. */
export const OWNER_ASSIGNABLE_LEVELS: AccessLevelOption[] = [
  {
    value: "member",
    label: "участник",
    description: "Служения, материалы, подтверждение участия",
  },
  {
    value: "song_editor",
    label: "редактор песен",
    description: "Песни, аккорды и материалы — без управления командой",
  },
  {
    value: "leader",
    label: "модератор",
    description: "Служения, сет-листы, участники и уведомления",
  },
];

export function formatAccessLevel(level: string): string {
  return LABELS[level] ?? level;
}

export function isLeaderPlus(level: string): boolean {
  return level === "owner" || level === "leader";
}

export function isOwner(level: string): boolean {
  return level === "owner";
}

export function isModerator(level: string): boolean {
  return level === "leader";
}

/** song_editor, leader и owner могут редактировать песни и материалы. */
export function isSongEditorPlus(level: string): boolean {
  return (
    level === "owner" || level === "leader" || level === "song_editor"
  );
}

export type AccessLevelFilter =
  | "all"
  | "member"
  | "song_editor"
  | "leader"
  | "owner";

export const ACCESS_LEVEL_FILTERS: { value: AccessLevelFilter; label: string }[] = [
  { value: "all", label: "Все" },
  { value: "member", label: "Участники" },
  { value: "song_editor", label: "Редакторы" },
  { value: "leader", label: "Модераторы" },
  { value: "owner", label: "Владелец" },
];

export function matchesAccessFilter(
  level: string,
  filter: AccessLevelFilter,
): boolean {
  if (filter === "all") return true;
  return level === filter;
}
