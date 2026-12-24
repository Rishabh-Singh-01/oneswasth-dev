import { useRef, useState } from "react";
import { useDebouncedValue } from "../../lib/use-debounced-value";
import { useDuplicates } from "./api";
import { type PatientValues, probeOf } from "./patient-form";

/**
 * The live duplicate check of the registration form, and what the person answered to it. `force`
 * checks even a name too short to check while typing: the API has just refused it.
 */
export function useDuplicateReview(values: PatientValues, force: boolean) {
  const typed = probeOf(values, force);
  const settled = useDebouncedValue(typed);
  const probe = typed ? settled : "";
  const check = useDuplicates(probe);
  const matches = probe ? (check.data?.items ?? []) : [];

  /** Likely same persons, whom someone looked at and said are different ones. */
  const [different, setDifferent] = useState<string[]>([]);
  const [asked, setAsked] = useState(false);
  const panel = useRef<HTMLElement>(null);
  // Matches of an older version of the form do not count as seen: a name that was only similar may
  // since have got the same mobile. The API then refuses, and the current matches are shown.
  const upToDate = typed === settled && !check.isPlaceholderData;

  return {
    check,
    probe,
    panel,
    hasMatches: matches.length > 0,
    /** What to acknowledge when saving. */
    seenIds: upToDate ? matches.map((m) => m.id) : different,
    /** A match looks like the same person, and nobody has said it is someone else yet. */
    mustAnswer: matches.some((m) => m.likelySame && !different.includes(m.id)),
    /** Someone tried to register without answering. */
    asked,
    ask: () => {
      setAsked(true);
      panel.current?.focus();
    },
    answerDifferent: () => {
      const likely = matches.filter((m) => m.likelySame).map((m) => m.id);
      setDifferent((ids) => [...new Set([...ids, ...likely])]);
      setAsked(false);
      panel.current?.focus(); // the button that had the focus is gone
    },
  };
}
export type DuplicateReview = ReturnType<typeof useDuplicateReview>;
