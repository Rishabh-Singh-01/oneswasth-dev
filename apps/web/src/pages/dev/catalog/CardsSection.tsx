import { useTranslation } from "react-i18next";
import { Button } from "../../../components/ui/button";
import {
  Card,
  CardBody,
  CardDescription,
  CardFooter,
  CardHeader,
  CardRow,
  CardTitle,
} from "../../../components/ui/card";
import { Section } from "./Section";

export function CardsSection() {
  const { t } = useTranslation("dev");
  return (
    <Section id="cards" title={t("cards.title")} note={t("cards.note")}>
      <div className="grid gap-gutter-xl md:grid-cols-2">
        <Card>
          <CardHeader
            actions={
              <Button size="sm" variant="secondary">
                {t("cards.edit")}
              </Button>
            }
          >
            <CardTitle>{t("cards.sample")}</CardTitle>
            <CardDescription>{t("cards.description")}</CardDescription>
          </CardHeader>
          <CardBody>{t("cards.body")}</CardBody>
          <CardFooter>
            <Button variant="ghost">{t("cards.cancel")}</Button>
            <Button>{t("cards.save")}</Button>
          </CardFooter>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{t("cards.rows")}</CardTitle>
          </CardHeader>
          <CardRow>
            <span>{t("cards.rowA")}</span>
            <Button size="sm" variant="secondary">
              {t("cards.change")}
            </Button>
          </CardRow>
          <CardRow>
            <span>{t("cards.rowB")}</span>
            <Button size="sm" variant="danger" leadingIcon="logout">
              {t("cards.signOut")}
            </Button>
          </CardRow>
        </Card>
      </div>
    </Section>
  );
}
