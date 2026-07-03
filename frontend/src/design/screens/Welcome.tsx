import { WelcomeShell, WelcomeValuePropsCard } from "@/design/screens/welcomeShared";

/** Демо welcome-экрана (`/d/welcome`). */
export function Welcome() {
  return (
    <WelcomeShell>
      <WelcomeValuePropsCard />
    </WelcomeShell>
  );
}
