import { ScreenEmpty } from "@/components/ScreenState";
import { Eyebrow } from "@/design/ui";
import { useTeam } from "@/features/teams/TeamProvider";

/** Заглушка библиотеки песен — полная реализация в FE-2. */
export function SongsPage() {
  const { currentTeam } = useTeam();

  return (
    <>
      <header className="animate-riseIn">
        <Eyebrow>Песни</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">
          {currentTeam?.name ?? "Команда"}
        </h1>
      </header>

      <div className="mt-8">
        <ScreenEmpty
          title="Библиотека песен"
          description="Поиск, фильтры и карточки песен — в этапах FE-1/FE-2."
        />
      </div>
    </>
  );
}
