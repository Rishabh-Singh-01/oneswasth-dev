/** The part of a match that is the same as what someone typed. */
export function Mark({ children }: { children: string }) {
  return <mark className="rounded-sm bg-warning-container-strong text-inherit">{children}</mark>;
}

/** Each word of `text` with its start marked where it is what someone typed. */
export function Marked({ text, typed }: { text: string; typed: string }) {
  const starts = typed
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .sort((a, b) => b.length - a.length);
  let at = 0;
  return text.split(/(\s+)/).map((word) => {
    const key = at;
    at += word.length;
    const hit = starts.find((s) => word.toLowerCase().startsWith(s))?.length ?? 0;
    return (
      <span key={key}>
        {hit > 0 ? <Mark>{word.slice(0, hit)}</Mark> : null}
        {word.slice(hit)}
      </span>
    );
  });
}
