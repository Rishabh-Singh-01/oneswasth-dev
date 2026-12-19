import { QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { Providers } from "../src/app/providers";

/** Renders `ui` inside the real provider tree (i18n + React Query), with retries off. */
export function renderWithProviders(ui: ReactElement) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<Providers queryClient={queryClient}>{ui}</Providers>);
}
