import { createBrowserRouter, Navigate } from "react-router-dom";

import { AppLayout, GlobalLayout } from "@/app/AppLayout";
import { RootProviders } from "@/app/RootProviders";
import { RootRedirect } from "@/features/auth/RootRedirect";
import { RequireAuth, RequireTeamMembership } from "@/features/auth/guards";
import { Confirm as DesignConfirm } from "@/design/screens/Confirm";
import { Home as DesignHome } from "@/design/screens/Home";
import { Invite as DesignInvite } from "@/design/screens/Invite";
import { Live as DesignLive } from "@/design/screens/Live";
import { Profile as DesignProfile } from "@/design/screens/Profile";
import { Service as DesignService } from "@/design/screens/Service";
import { Services as DesignServices } from "@/design/screens/Services";
import { Song as DesignSong } from "@/design/screens/Song";
import { Teams as DesignTeams } from "@/design/screens/Teams";
import { Welcome as DesignWelcome } from "@/design/screens/Welcome";
import { CreateTeamPage } from "@/pages/CreateTeamPage";
import { HomePage } from "@/pages/HomePage";
import { InvitePage } from "@/pages/InvitePage";
import { ProfilePage } from "@/pages/ProfilePage";
import { ServicesPage } from "@/pages/ServicesPage";
import { SongsPage } from "@/pages/SongsPage";
import { TeamsPage } from "@/pages/TeamsPage";
import { WelcomePage } from "@/pages/WelcomePage";

export const router = createBrowserRouter([
  {
    // Корневой layout: Auth/Team провайдеры внутри роутера (router-хуки нуждаются в контексте).
    element: <RootProviders />,
    children: [
      // Превью нового дизайн-направления (не часть рабочего каркаса).
      { path: "d/home", element: <DesignHome /> },
      { path: "d/service", element: <DesignService /> },
      { path: "d/live", element: <DesignLive /> },
      { path: "d/welcome", element: <DesignWelcome /> },
      { path: "d/invite", element: <DesignInvite /> },
      { path: "d/confirm", element: <DesignConfirm /> },
      { path: "d/song", element: <DesignSong /> },
      { path: "d/teams", element: <DesignTeams /> },
      { path: "d/services", element: <DesignServices /> },
      { path: "d/profile", element: <DesignProfile /> },

      // Публичные маршруты
      { path: "welcome", element: <WelcomePage /> },
      { path: "join/:token", element: <InvitePage /> },

      // Авторизованная зона
      {
        element: <RequireAuth />,
        children: [
          // index без path — матчит только "/"
          { index: true, element: <RootRedirect /> },
          {
            path: "teams/new",
            element: (
              <div data-theme="wax" className="day-bg min-h-screen px-5 py-7 md:px-8">
                <CreateTeamPage />
              </div>
            ),
          },
          {
            path: "teams",
            element: <GlobalLayout />,
            children: [{ index: true, element: <TeamsPage /> }],
          },
          {
            path: "profile",
            element: <GlobalLayout />,
            children: [{ index: true, element: <ProfilePage /> }],
          },
          {
            path: "t/:teamId",
            element: <RequireTeamMembership />,
            children: [
              {
                element: <AppLayout />,
                children: [
                  { index: true, element: <HomePage /> },
                  { path: "services", element: <ServicesPage /> },
                  { path: "songs", element: <SongsPage /> },
                ],
              },
            ],
          },
          { path: "*", element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);
