import { Link } from "react-router";
import { Button } from "../../components/ui/button";
import { Icon } from "../../components/ui/icon";

/** The arrow at the start of a command bar. `label` says where it goes. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Button asChild variant="ghost" size="sm" className="px-gutter-sm">
      <Link to={to} aria-label={label}>
        <Icon name="arrow_back" />
      </Link>
    </Button>
  );
}
