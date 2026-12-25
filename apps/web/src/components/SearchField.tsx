import { SEARCH_MAX } from "@oneswasth/shared";
import { useEffect, useRef } from "react";
import { Icon } from "./ui/icon";
import { IconButton } from "./ui/icon-button";
import { Input } from "./ui/input";

type SearchFieldProps = {
  /** Accessible name (translated by the caller). */
  label: string;
  placeholder?: string;
  clearLabel: string;
  value: string;
  onValueChange: (value: string) => void;
};

const TYPING = "input, textarea, select, [contenteditable=true], [role=dialog]";

/** A page's search box. `/` focuses it from anywhere on the page, Escape clears it. */
export function SearchField({
  label,
  placeholder,
  clearLabel,
  value,
  onValueChange,
}: SearchFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const focusOnSlash = (e: KeyboardEvent) => {
      const busy = e.target instanceof Element && e.target.closest(TYPING);
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey && !busy) {
        e.preventDefault();
        input.current?.focus();
      }
    };
    document.addEventListener("keydown", focusOnSlash);
    return () => document.removeEventListener("keydown", focusOnSlash);
  }, []);
  const clear = () => {
    onValueChange("");
    input.current?.focus();
  };
  return (
    <Input
      ref={input}
      size="lg"
      type="text"
      role="searchbox"
      inputMode="search"
      autoComplete="off"
      maxLength={SEARCH_MAX}
      aria-label={label}
      aria-keyshortcuts="/"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Escape" && value) {
          clear();
        }
      }}
      leading={<Icon name="search" />}
      trailing={
        value ? (
          <IconButton icon="close" size="sm" label={clearLabel} onClick={clear} />
        ) : (
          <span
            aria-hidden="true"
            className="rounded-md border border-outline-variant bg-surface-container-low px-1.5 text-label-sm"
          >
            {"/"}
          </span>
        )
      }
    />
  );
}
