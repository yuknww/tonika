import { ScreenEmpty } from "@/components/ScreenState";
import { Eyebrow } from "@/design/ui";
import { useTeam } from "@/features/teams/TeamProvider";

/** Заглушка списка служений — полная реализация в FE-1. */
export function ServicesPage() {
  const { currentTeam } = useTeam();

  return (
    <>
      <header className="animate-riseIn">
        <Eyebrow>Служения</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">
          {currentTeam?.name ?? "Команда"}
        </h1>
      </header>

      <div className="mt-8">
        <ScreenEmpty
          title="Список служений"
          description="Календарь событий и фильтры появятся в этапе FE-1."
        />
      </div>
    </>
  );
}
