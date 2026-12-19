import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { I18nextProvider } from "react-i18next";
import { i18n } from "../i18n";

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true } },
  });
}

export function Providers({
  children,
  queryClient,
}: {
  children: ReactNode;
  /** Tests pass their own client (e.g. retry: false). */
  queryClient?: QueryClient;
}) {
  const [fallback] = useState(makeQueryClient);
  const client = queryClient ?? fallback;
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </I18nextProvider>
  );
}
