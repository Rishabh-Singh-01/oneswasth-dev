/** Trims and collapses whitespace, keeping the case (DOM-NAME-1). */
export const cleanName = (name: string): string => name.replace(/\s+/g, " ").trim();
