import type { ReactNode } from "react";
import { Alert } from "../../../components/ui/alert";

/** One line above the queues about people who are not in one, with a button that leads to them. */
export function BoardNotice({
  icon,
  title,
  detail,
  action,
  className,
}: {
  icon: string;
  title: string;
  detail?: string | undefined;
  action: ReactNode;
  className?: string;
}) {
  return (
    <Alert variant="info" icon={icon} action={action} className={className}>
      <p className="flex flex-wrap gap-x-gutter-sm">
        <strong className="font-semibold">{title}</strong>
        {detail ? <span>{detail}</span> : null}
      </p>
    </Alert>
  );
}
