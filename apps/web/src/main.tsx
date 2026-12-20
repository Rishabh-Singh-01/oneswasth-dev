import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { Providers } from "./app/providers";
import { router } from "./app/router";
import { initI18n } from "./i18n";
import { setNavigator } from "./lib/navigation";
import "./styles/globals.css";

await initI18n();
setNavigator((to, opts) => void router.navigate(to, opts));

const root = document.getElementById("root");
if (!root) {
  throw new Error("#root missing");
}
createRoot(root).render(
  <StrictMode>
    <Providers>
      <RouterProvider router={router} />
    </Providers>
  </StrictMode>,
);
