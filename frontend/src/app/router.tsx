import { createBrowserRouter, Navigate, useParams } from "react-router-dom";

import { AppLayout, GlobalLayout } from "@/app/AppLayout";
import { RootProviders } from "@/app/RootProviders";
import {
  RequireAuth,
  RequireLeader,
  RequirePlatformAdmin,
  RequireSongEditor,
  RequireTeamMembership,
} from "@/features/auth/guards";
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
import { EventDetailPage } from "@/pages/EventDetailPage";
import { HomePage } from "@/pages/HomePage";
import { InvitePage } from "@/pages/InvitePage";
import { ProfilePage } from "@/pages/ProfilePage";
import { SubscriptionPage } from "@/pages/SubscriptionPage";
import { LivePage } from "@/pages/LivePage";
import { ServicesPage } from "@/pages/ServicesPage";
import { SongDetailPage } from "@/pages/SongDetailPage";
import { SongEditPage } from "@/pages/SongEditPage";
import { SetlistEditPage } from "@/pages/SetlistEditPage";
import { SongsPage } from "@/pages/SongsPage";
import { TeamsPage } from "@/pages/TeamsPage";
import { AdminAccountsPage } from "@/pages/AdminAccountsPage";
import { AssignPage } from "@/pages/AssignPage";
import { MembersPage } from "@/pages/MembersPage";
import { MemberDetailPage } from "@/pages/MemberDetailPage";
import { RolesPage } from "@/pages/RolesPage";
import { InvitesPage } from "@/pages/InvitesPage";
import { NotificationPreferencesPage } from "@/pages/NotificationPreferencesPage";
import { PublicSetlistPage } from "@/pages/PublicSetlistPage";
import { TeamNotificationsSettingsPage } from "@/pages/TeamNotificationsSettingsPage";
import { TeamHubPage } from "@/pages/TeamHubPage";
import { EventFormPage } from "@/pages/EventFormPage";
import { LegalPage } from "@/pages/LegalPage";
import { WelcomePage } from "@/pages/WelcomePage";

function PrepareSongRedirect() {
  const { teamId, songId } = useParams<{ teamId: string; songId: string }>();
  if (!teamId || !songId) return <Navigate to="/" replace />;
  return <Navigate to={`/t/${teamId}/songs/${songId}`} replace />;
}

export const router = createBrowserRouter([
  {
    element: <RootProviders />,
    children: [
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

      { path: "welcome", element: <WelcomePage /> },
      { path: "legal/offer", element: <Navigate to="/legal/terms" replace /> },
      { path: "legal/refund", element: <Navigate to="/legal/terms" replace /> },
      { path: "legal/:docId", element: <LegalPage /> },
      { path: "join/:token", element: <InvitePage /> },
      { path: "public/setlists/:token", element: <PublicSetlistPage /> },

      {
        element: <RequireAuth />,
        children: [
          {
            element: <GlobalLayout />,
            children: [
              { index: true, element: <HomePage /> },
              { path: "teams", element: <TeamsPage /> },
              { path: "profile", element: <ProfilePage /> },
              { path: "profile/subscription", element: <SubscriptionPage /> },
              { path: "profile/notifications", element: <NotificationPreferencesPage /> },
              {
                element: <RequirePlatformAdmin />,
                children: [{ path: "admin/accounts", element: <AdminAccountsPage /> }],
              },
            ],
          },
          {
            path: "teams/new",
            element: (
              <div data-theme="wax" className="day-bg min-h-screen px-5 py-7 md:px-8">
                <CreateTeamPage />
              </div>
            ),
          },
          {
            path: "t/:teamId",
            element: <RequireTeamMembership />,
            children: [
              { index: true, element: <Navigate to="services" replace /> },
              {
                element: <AppLayout />,
                children: [
                  { path: "services", element: <ServicesPage /> },
                  { path: "team", element: <TeamHubPage /> },
                  { path: "songs", element: <SongsPage /> },
                  { path: "members", element: <MembersPage /> },
                  { path: "members/:membershipId", element: <MemberDetailPage /> },
                  { path: "roles", element: <RolesPage /> },
                  { path: "songs/:songId", element: <SongDetailPage /> },
                  {
                    element: <RequireSongEditor />,
                    children: [{ path: "songs/:songId/edit", element: <SongEditPage /> }],
                  },
                  {
                    element: <RequireLeader />,
                    children: [
                      { path: "events/new", element: <EventFormPage /> },
                      { path: "events/:eventId/edit", element: <EventFormPage /> },
                      { path: "events/:eventId/assign", element: <AssignPage /> },
                      { path: "events/:eventId/setlist/edit", element: <SetlistEditPage /> },
                      { path: "invites", element: <InvitesPage /> },
                      { path: "settings/notifications", element: <TeamNotificationsSettingsPage /> },
                    ],
                  },
                  { path: "events/:eventId", element: <EventDetailPage /> },
                  {
                    path: "events/:eventId/prepare/songs/:songId",
                    element: <PrepareSongRedirect />,
                  },
                  {
                    path: "events/:eventId/prepare",
                    element: <Navigate to=".." replace />,
                  },
                ],
              },
              { path: "events/:eventId/live", element: <LivePage /> },
            ],
          },
          { path: "*", element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
]);
