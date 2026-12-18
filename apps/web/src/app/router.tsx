import { createBrowserRouter } from "react-router";
import { ComponentsPage } from "../pages/dev/ComponentsPage";
import { HelloPage } from "../pages/HelloPage";

const showDev = import.meta.env.DEV || Boolean(import.meta.env.VITE_SHOW_DEV_ROUTES);

export const router = createBrowserRouter([
  { path: "/", element: <HelloPage /> },
  ...(showDev ? [{ path: "/dev/components", element: <ComponentsPage /> }] : []),
]);
