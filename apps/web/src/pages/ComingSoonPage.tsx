import { useTranslation } from "react-i18next";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";

/** Placeholder for a nav item whose feature ships in a later phase. */
export function ComingSoonPage({ title }: { title: string }) {
  const { t } = useTranslation("nav");
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-gutter-xl">
      <h1 className="font-headline text-headline-lg">{title}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("comingSoon.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-on-surface-variant">{t("comingSoon.body")}</p>
        </CardContent>
      </Card>
    </div>
  );
}
