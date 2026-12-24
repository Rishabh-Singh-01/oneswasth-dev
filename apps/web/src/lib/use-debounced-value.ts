import { useEffect, useState } from "react";

/** `value`, once it has not changed for `ms`: for requests that follow someone's typing. */
export function useDebouncedValue<T extends string>(value: T, ms = 250): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}
