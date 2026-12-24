/** Requests a minute per user for the routes called while someone types (SEC-RATE-1). */
export const AS_YOU_TYPE = 120;

/** Latin accents only. Stripping every combining mark would destroy Devanagari vowel signs. */
const LATIN_ACCENTS = /[\u0300-\u036f]/g;

/** The form names are searched and compared in: lower case, no Latin accents, single spaces. */
export const normalizeName = (name: string): string =>
  name
    .normalize("NFD")
    .replace(LATIN_ACCENTS, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Trims and collapses whitespace, keeping the case (DOM-NAME-1). */
export const cleanName = (name: string): string => name.replace(/\s+/g, " ").trim();

/** A `LIKE` pattern matching `text` anywhere, with its own `%`, `_` and `\` taken literally. */
export const containsPattern = (text: string): string =>
  `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** One thing a patient has to match. A digit term matches the mobile or, if set, the number. */
export type SearchTerm =
  { kind: "name"; text: string } | { kind: "digits"; mobile?: string; patientNumber?: number };

/** Fewer digits than this match far too many mobiles to be useful. */
const MIN_MOBILE_DIGITS = 3;
/** Patient numbers are Postgres integers; longer digit runs can only be a mobile. */
const MAX_NUMBER_DIGITS = 9;

/** Shorter words have too few letters to tell a misspelling from another name. */
const MIN_SIMILAR_LETTERS = 3;

/** The typed name words worth comparing by similarity when no patient contains them. */
export const similarWords = (terms: SearchTerm[]): string[] =>
  terms.flatMap((t) =>
    t.kind === "name" && [...t.text].length >= MIN_SIMILAR_LETTERS ? [t.text] : [],
  );

/** The digits of a typed mobile without `+91`, `91` or the leading `0`. */
function subscriberDigits(typed: string): string {
  const digits = typed.replace(/\D/g, "");
  if (typed.trim().startsWith("+91") || (digits.length === 12 && digits.startsWith("91"))) {
    return digits.slice(2);
  }
  return digits.length === 11 && digits.startsWith("0") ? digits.slice(1) : digits;
}

function digitsTerm(typed: string): SearchTerm {
  const mobile = subscriberDigits(typed);
  const number = typed.replace(/\D/g, "");
  return {
    kind: "digits",
    ...(mobile.length >= MIN_MOBILE_DIGITS ? { mobile } : {}),
    ...(number.length <= MAX_NUMBER_DIGITS ? { patientNumber: Number(number) } : {}),
  };
}

/**
 * What the typed text asks for. A patient must match every term: `ramesh 98230` is a name and a
 * mobile. Text made only of digits and phone punctuation is one number, whatever its spacing.
 */
export function parseSearch(query: string): SearchTerm[] {
  const text = normalizeName(query);
  if (!text) {
    return [];
  }
  const patientId = /^pat[\s-]*(\d{1,9})$/.exec(text);
  if (patientId) {
    return [{ kind: "digits", patientNumber: Number(patientId[1]) }];
  }
  if (/^[+\d\s()-]*\d[\d\s()-]*$/.test(text)) {
    return [digitsTerm(text)];
  }
  return text
    .split(" ")
    .map((word) => (/^\d+$/.test(word) ? digitsTerm(word) : { kind: "name", text: word }));
}
