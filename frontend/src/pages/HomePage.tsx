import { ScreenEmpty } from "@/components/ScreenState";
import { Eyebrow } from "@/design/ui";
import { useTeam } from "@/features/teams/TeamProvider";

/** Заглушка главной участника — полная реализация в FE-1. */
export function HomePage() {
  const { currentTeam } = useTeam();

  return (
    <>
      <header className="animate-riseIn">
        <Eyebrow>Главная</Eyebrow>
        <h1 className="mt-1 font-display text-3xl text-ink md:text-4xl">
          {currentTeam?.name ?? "Команда"}
        </h1>
      </header>

      <div className="mt-8">
        <ScreenEmpty
          title="Скоро здесь будет сводка"
          description="Ближайшее служение, подтверждения и разборы — в этапе FE-1."
        />
      </div>
    </>
  );
}
