import { Outlet } from "react-router-dom";

import { AppHeader } from "@/components/AppHeader";
import { BottomNav } from "@/components/BottomNav";
import { SideRail } from "@/components/SideRail";
import { MemberRolesSetupGate } from "@/features/members/MemberRolesSetupGate";

/** Каркас приложения: шапка команды, контент, SideRail и нижняя навигация. */
export function AppLayout() {
  return (
    <div data-theme="wax" className="day-bg flex min-h-screen w-full">
      <SideRail />
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col">
        <AppHeader />
        <main className="flex-1 px-5 pb-28 pt-6 md:px-8 md:pb-12 lg:px-10">
          <Outlet />
        </main>
        <BottomNav />
      </div>
      <MemberRolesSetupGate />
    </div>
  );
}

/** Каркас без шапки команды (профиль, список команд). */
export function GlobalLayout() {
  return (
    <div data-theme="wax" className="day-bg flex min-h-screen w-full">
      <SideRail />
      <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col">
        <main className="flex-1 px-5 pb-28 pt-7 md:px-8 md:pb-12 lg:px-10">
          <Outlet />
        </main>
        <BottomNav />
      </div>
    </div>
  );
}
