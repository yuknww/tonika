import { MaterialRow } from "@/features/songs/MaterialRow";
import type {
  MaterialProgressStatus,
  MaterialRead,
  MaterialWithProgressRead,
  TeamRoleRead,
} from "@/features/songs/types";

interface SongMaterialsSectionProps {
  materials: (MaterialRead | MaterialWithProgressRead)[];
  roles: TeamRoleRead[];
  canManage: boolean;
  showProgress: boolean;
  onProgress?: (materialId: string, status: MaterialProgressStatus) => void;
  onAddClick?: () => void;
  onDelete?: (materialId: string) => void;
  deletePending?: boolean;
}

/** Список разборов песни. */
export function SongMaterialsSection({
  materials,
  roles,
  canManage,
  showProgress,
  onProgress,
  onAddClick,
  onDelete,
  deletePending,
}: SongMaterialsSectionProps) {
  const roleNameById = new Map(roles.map((role) => [role.id, role.name]));

  if (materials.length === 0 && !canManage) {
    return (
      <p className="mt-4 text-[13px] text-muted">
        Для ваших функций разборы пока не добавлены.
      </p>
    );
  }

  return (
    <div className="mt-5 border-t border-lineSoft pt-5">
      <div className="mb-1 flex items-center justify-between gap-2">
        <p className="text-[12px] font-semibold text-muted">Разборы</p>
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
      <p className="mb-3 text-[12px] text-muted">
        Ссылки и файлы по функциям — для подготовки к служению
      </p>

      {materials.length === 0 ? (
        <p className="rounded-3xl border border-line bg-paper px-4 py-3 text-[13px] text-muted">
          Разборов пока нет — добавьте ссылку или файл.
        </p>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-line">
          {materials.map((material, index) => {
            const roleName = material.team_role_id
              ? roleNameById.get(material.team_role_id) ?? null
              : null;
            const progress =
              "progress" in material ? material.progress : undefined;

            return (
              <MaterialRow
                key={material.id}
                material={{ ...material, progress }}
                roleName={roleName}
                isLast={index === materials.length - 1}
                showProgress={showProgress}
                canManage={canManage}
                onProgress={onProgress}
                onDelete={onDelete}
                deletePending={deletePending}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
