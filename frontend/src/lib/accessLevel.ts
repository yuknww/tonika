/** Человекочитаемые подписи access_level для UI. */
const LABELS: Record<string, string> = {
  owner: "владелец",
  leader: "лидер",
  song_editor: "редактор",
  member: "участник",
  guest: "гость",
};

export function formatAccessLevel(level: string): string {
  return LABELS[level] ?? level;
}

export function isLeaderPlus(level: string): boolean {
  return level === "owner" || level === "leader";
}
