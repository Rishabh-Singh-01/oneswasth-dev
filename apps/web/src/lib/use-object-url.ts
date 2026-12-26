import { useEffect, useState } from "react";

/** A link to a file in memory, for as long as the component is shown. */
export function useObjectUrl(blob: Blob | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!blob) {
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => {
      setUrl(undefined);
      URL.revokeObjectURL(next);
    };
  }, [blob]);
  return url;
}
