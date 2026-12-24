import { Link } from "react-router";
import { Icon } from "./ui/icon";
import { iconButtonVariants } from "./ui/icon-button";

/** The arrow at the start of a command bar. `label` says where it goes. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      aria-label={label}
      className={iconButtonVariants({ variant: "secondary", size: "sm" })}
    >
      <Icon name="arrow_back" size="md" />
    </Link>
  );
}
