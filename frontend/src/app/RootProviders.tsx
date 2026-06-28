import { Outlet } from "react-router-dom";

import { GlobalToastStack } from "@/components/GlobalToastStack";
import { ToastStackProvider } from "@/components/ToastStackProvider";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { RealtimeProvider } from "@/features/realtime/RealtimeProvider";
import { TeamProvider } from "@/features/teams/TeamProvider";

// Корневой layout-route: провайдеры с router-хуками живут ВНУТРИ RouterProvider,
// чтобы useNavigate/useParams получили контекст. Публичные маршруты не редиректятся.
export function RootProviders() {
  return (
    <AuthProvider>
      <ToastStackProvider>
        <RealtimeProvider>
          <TeamProvider>
            <GlobalToastStack />
            <Outlet />
          </TeamProvider>
        </RealtimeProvider>
      </ToastStackProvider>
    </AuthProvider>
  );
}
