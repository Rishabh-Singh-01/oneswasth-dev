import { createBrowserRouter } from "react-router";
import { config } from "../config";
import { AuthProvider, Gate } from "../features/auth";
import { ProfilePage } from "../pages/account/ProfilePage";
import { ChangePasswordPage } from "../pages/auth/ChangePasswordPage";
import { InactiveClinicPage } from "../pages/auth/InactiveClinicPage";
import { LoginPage } from "../pages/auth/LoginPage";
import { AppShell } from "./shell/AppShell";
import { ShellRoute } from "./shell/ShellRoute";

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
