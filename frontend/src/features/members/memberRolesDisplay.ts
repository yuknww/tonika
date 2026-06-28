/** Сортировка функций участника: основная первой. */
export function sortRolesPrimaryFirst<T extends { kind: string }>(roles: T[]): T[] {
  return [...roles].sort((a, b) => {
    const aPrimary = a.kind === "primary" ? 0 : 1;
    const bPrimary = b.kind === "primary" ? 0 : 1;
    return aPrimary - bPrimary;
  });
}

export const PRIMARY_ROLE_HINT =
  "Основная функция — та, на которой ты чаще всего служишь. Её можно отметить только у одной роли.";
