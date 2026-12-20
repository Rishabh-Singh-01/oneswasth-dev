import { createBrowserRouter } from "react-router";
import { config } from "../config";
import { AuthProvider, Gate } from "../features/auth";
import { ProfilePage } from "../pages/account/ProfilePage";
import { ChangePasswordPage } from "../pages/auth/ChangePasswordPage";
import { InactiveClinicPage } from "../pages/auth/InactiveClinicPage";
import { LoginPage } from "../pages/auth/LoginPage";
import { AppShell } from "./shell/AppShell";
import { OwnerOnly } from "./shell/OwnerOnly";
import { ShellRoute } from "./shell/ShellRoute";

/** The owner's setup screens are split out of the initial bundle (the other roles never load them). */
const setupPage =
  <K extends string>(load: () => Promise<Record<K, React.ComponentType>>, name: K) =>
  async () => ({ Component: (await load())[name] });

export const routes = [
  {
    element: <AuthProvider />,
    children: [
      { path: "/login", element: <LoginPage /> },
      {
        element: <Gate allow="change-password" />,
        children: [{ path: "/change-password", element: <ChangePasswordPage /> }],
      },
      {
        element: <Gate allow="inactive" />,
        children: [{ path: "/inactive", element: <InactiveClinicPage /> }],
      },
      {
        element: <Gate allow={["ok", "setup"]} />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: "/profile", element: <ProfilePage /> },
              {
                path: "/clinic-settings",
                lazy: setupPage(
                  () => import("../pages/clinic/ClinicSettingsPage"),
                  "ClinicSettingsPage",
                ),
              },
              {
                element: <OwnerOnly />,
                children: [
                  {
                    path: "/setup",
                    lazy: setupPage(
                      () => import("../pages/setup/SetupSummaryPage"),
                      "SetupSummaryPage",
                    ),
                  },
                  {
                    path: "/setup/profile",
                    lazy: setupPage(
                      () => import("../pages/setup/ClinicProfilePage"),
                      "ClinicProfilePage",
                    ),
                  },
                  {
                    path: "/setup/hours",
                    lazy: setupPage(() => import("../pages/setup/HoursPage"), "HoursPage"),
                  },
                  {
                    path: "/setup/contact",
                    lazy: setupPage(() => import("../pages/setup/ContactPage"), "ContactPage"),
                  },
                  {
                    path: "/setup/doctors",
                    lazy: setupPage(() => import("../pages/setup/DoctorsPage"), "DoctorsPage"),
                  },
                  {
                    path: "/setup/doctors/:doctorId",
                    lazy: setupPage(
                      () => import("../pages/setup/DoctorDetailPage"),
                      "DoctorDetailPage",
                    ),
                  },
                  {
                    path: "/setup/receptionists",
                    lazy: setupPage(
                      () => import("../pages/setup/ReceptionistsPage"),
                      "ReceptionistsPage",
                    ),
                  },
                ],
              },
              { path: "*", element: <ShellRoute /> },
            ],
          },
        ],
      },
    ],
  },
  // Dev-only catalog, split into its own chunk so it never weighs on the initial bundle.
  ...(config.showDevRoutes
    ? [
        {
          path: "/dev/components",
          lazy: async () => ({
            Component: (await import("../pages/dev/ComponentsPage")).ComponentsPage,
          }),
        },
      ]
    : []),
];

export const router = createBrowserRouter(routes);
