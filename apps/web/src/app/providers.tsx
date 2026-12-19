import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import { i18n } from "../i18n";
import { queryClient as appQueryClient } from "../lib/query-client";

export function Providers({
  children,
  queryClient,
}: {
  children: ReactNode;
  /** Tests pass their own client (e.g. retry: false). */
  queryClient?: QueryClient;
}) {
  const client = queryClient ?? appQueryClient;
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </I18nextProvider>
  );
}
