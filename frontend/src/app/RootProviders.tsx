import { Outlet } from "react-router-dom";

import { AuthProvider } from "@/features/auth/AuthProvider";
import { TeamProvider } from "@/features/teams/TeamProvider";

// Корневой layout-route: провайдеры с router-хуками живут ВНУТРИ RouterProvider,
// чтобы useNavigate/useParams получили контекст. Публичные маршруты не редиректятся.
export function RootProviders() {
  return (
    <AuthProvider>
      <TeamProvider>
        <Outlet />
      </TeamProvider>
    </AuthProvider>
  );
}
