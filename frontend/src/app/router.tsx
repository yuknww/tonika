import { createBrowserRouter, Navigate } from "react-router-dom";

import { AppLayout } from "@/app/AppLayout";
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
import { HomePage } from "@/pages/HomePage";
import { ProfilePage } from "@/pages/ProfilePage";
import { ServicesPage } from "@/pages/ServicesPage";
import { TutorialsPage } from "@/pages/TutorialsPage";

export const router = createBrowserRouter([
  // Превью нового дизайн-направления (не часть рабочего каркаса).
  { path: "/d/home", element: <DesignHome /> },
  { path: "/d/service", element: <DesignService /> },
  { path: "/d/live", element: <DesignLive /> },
  { path: "/d/welcome", element: <DesignWelcome /> },
  { path: "/d/invite", element: <DesignInvite /> },
  { path: "/d/confirm", element: <DesignConfirm /> },
  { path: "/d/song", element: <DesignSong /> },
  { path: "/d/teams", element: <DesignTeams /> },
  { path: "/d/services", element: <DesignServices /> },
  { path: "/d/profile", element: <DesignProfile /> },
  {
    path: "/",
    element: <AppLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "services", element: <ServicesPage /> },
      { path: "tutorials", element: <TutorialsPage /> },
      { path: "profile", element: <ProfilePage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
