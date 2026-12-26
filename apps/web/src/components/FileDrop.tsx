import { type DragEvent, type ReactNode, useId, useState } from "react";
import { cn } from "../lib/utils";
import { Icon } from "./ui/icon";

type FileDropProps = {
  /** What can be chosen, as in `<input accept>`. A phone offers its camera for images. */
  accept: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  /** The translated invitation. */
  title: ReactNode;
  help: string;
  error?: string | undefined;
  disabled?: boolean;
};

/** Takes files that are dropped on it or chosen from the device. */
export function FileDrop({
  accept,
  multiple = false,
  onFiles,
  title,
  help,
  error,
  disabled = false,
}: FileDropProps) {
  const id = useId();
  const [isOver, setIsOver] = useState(false);
  const take = (files: FileList | null) => {
    const chosen = Array.from(files ?? []);
    if (chosen.length > 0) {
      onFiles(multiple ? chosen : chosen.slice(0, 1));
    }
  };
  const over = (event: DragEvent, next: boolean) => {
    event.preventDefault();
    setIsOver(next && !disabled);
  };
  return (
    <div>
      <label
        onDragOver={(e) => over(e, true)}
        onDragLeave={(e) => over(e, false)}
        onDrop={(e) => {
          over(e, false);
          if (!disabled) {
            take(e.dataTransfer.files);
          }
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center rounded-lg border border-primary-line border-dashed bg-primary-container/30 p-gutter-xl text-center transition-colors duration-state-change hover:bg-primary-container/60 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/20",
          isOver && "border-primary bg-primary-container",
          error && "border-error",
          disabled && "cursor-not-allowed opacity-50",
        )}
      >
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          aria-describedby={error ? `${id}-help ${id}-error` : `${id}-help`}
          aria-invalid={error ? true : undefined}
          className="sr-only"
          onChange={(e) => {
            take(e.target.files);
            e.target.value = ""; // The same file can be chosen again after it was removed.
          }}
        />
        <Icon name="cloud_upload" size="2xl" className="text-primary" />
        <span className="mt-gutter-sm font-label text-label-lg">{title}</span>
        <span id={`${id}-help`} className="mt-0.5 text-body-sm text-on-surface-variant">
          {help}
        </span>
      </label>
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-label-sm text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}
