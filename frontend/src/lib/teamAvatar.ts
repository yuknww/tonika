const AVATAR_PALETTE = [
  "bg-ink text-paper",
  "bg-ember text-onAccent",
  "bg-claret text-paper",
  "bg-sage text-white",
] as const;

/** Стабильный цвет аватара команды по id. */
export function teamAvatarClass(teamId: string): string {
  let hash = 0;
  for (let i = 0; i < teamId.length; i += 1) {
    hash = (hash + teamId.charCodeAt(i) * (i + 1)) % AVATAR_PALETTE.length;
  }
  return AVATAR_PALETTE[hash] ?? AVATAR_PALETTE[0];
}

export function teamInitial(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : "?";
}
