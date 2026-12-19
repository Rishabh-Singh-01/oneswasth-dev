import { Option } from "commander";

/** `--yes`: skip the confirmation prompt for non-local targets. */
export const yesOption = () => new Option("--yes", "skip the confirmation for non-local targets");
