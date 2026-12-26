import { ChoiceCard, type ChoiceCardProps } from "./choice-card";

/** One of several choices that can be ticked together. Lay them out in a `RadioCardGroup`. */
export function CheckboxCard(props: ChoiceCardProps) {
  return <ChoiceCard type="checkbox" {...props} />;
}
