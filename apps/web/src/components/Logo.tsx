import { useTranslation } from "react-i18next";

/** The OneSwasth mark and wordmark (from the auth wireframes). */
export function Logo() {
  const { t } = useTranslation("common");
  return (
    <div className="flex items-center gap-gutter-sm">
      <svg
        className="size-6 shrink-0"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M24.5 9.5C21.5 6.5 16.5 6.5 13.5 9.5L7.5 15.5C5.2 17.8 5.2 21.5 7.5 23.8C9.8 26.1 13.5 26.1 15.8 23.8L22.5 17.1"
          stroke="#003B95"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M11.5 26.5C14.5 29.5 19.5 29.5 22.5 26.5L28.5 20.5C30.8 18.2 30.8 14.5 28.5 12.2C26.2 9.9 22.5 9.9 20.2 12.2L13.5 18.9"
          stroke="#1A65E6"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-headline text-headline-md text-primary">{t("app.name")}</span>
    </div>
  );
}
