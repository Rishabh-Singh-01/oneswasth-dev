import { createBrowserRouter } from "react-router";
import { AuthProvider } from "../auth/AuthProvider";
import { Gate } from "../auth/Gate";
import { ChangePasswordPage } from "../pages/auth/ChangePasswordPage";
import { InactiveClinicPage } from "../pages/auth/InactiveClinicPage";
import { LoginPage } from "../pages/auth/LoginPage";
import { ComponentsPage } from "../pages/dev/ComponentsPage";
import { HelloPage } from "../pages/HelloPage";

const showDev = import.meta.env.DEV || Boolean(import.meta.env.VITE_SHOW_DEV_ROUTES);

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
      { element: <Gate allow="ok" />, children: [{ path: "/", element: <HelloPage /> }] },
    ],
  },
  ...(showDev ? [{ path: "/dev/components", element: <ComponentsPage /> }] : []),
];

export const router = createBrowserRouter(routes);
