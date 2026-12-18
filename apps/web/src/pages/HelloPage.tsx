import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "../components/LanguageSwitcher";
import { Alert } from "../components/ui/alert";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { ApiError, api, unwrap } from "../lib/api/client";

export function HelloPage() {
  const { t } = useTranslation(["common", "errors"]);
  const query = useQuery({
    queryKey: ["hello"],
    queryFn: () => unwrap(api.GET("/v1/hello")),
  });

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-gutter-xl p-page-margin">
      <div className="flex items-center justify-between">
        <h1 className="font-headline text-headline-lg">{t("app.name")}</h1>
        <LanguageSwitcher />
      </div>

      {query.isPending ? (
        <p role="status" className="text-on-surface-variant">
          {t("hello.loading")}
        </p>
      ) : query.isError ? (
        <Alert
          variant="error"
          action={
            <Button size="sm" variant="secondary" onClick={() => void query.refetch()}>
              {t("hello.retry")}
            </Button>
          }
        >
          {t(`errors:${query.error instanceof ApiError ? query.error.code : "internal_error"}`)}
        </Alert>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t("hello.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-gutter-md">{query.data.message}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-gutter-lg gap-y-gutter-xs text-body-sm">
              <dt className="text-on-surface-variant">{t("hello.env")}</dt>
              <dd className="font-mono text-mono-sm">{query.data.env}</dd>
              <dt className="text-on-surface-variant">{t("hello.version")}</dt>
              <dd className="font-mono text-mono-sm">{query.data.version}</dd>
            </dl>
          </CardContent>
        </Card>
      )}
    </main>
  );
}
