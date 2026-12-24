import type { FormEventHandler, ReactNode } from "react";
import { FormProblem } from "./FormProblem";
import { PageBody } from "./layout/PageBody";
import { SaveActions } from "./SaveActions";

export type EditFormLayoutProps = {
  /** The form's id, which ties the Save button in the command bar to it. */
  id: string;
  /** From `useRequestForm`. */
  edit: {
    submit: FormEventHandler<HTMLFormElement>;
    saveState: { dirty: boolean; saving: boolean; saved: boolean; onDiscard: () => void };
    error: unknown;
  };
  /** Reads the record again after someone else saved it first. */
  onReload: () => void;
  /** The page's command bar, given this form's save state and buttons. */
  bar: (actions: ReactNode) => ReactNode;
  /** What stands above the form. */
  before?: ReactNode;
  /** The fields. */
  children: ReactNode;
};

/** A page that edits one record: Save in the command bar, the problem and the fields below it. */
export function EditFormLayout({ id, edit, onReload, bar, before, children }: EditFormLayoutProps) {
  return (
    <>
      {bar(<SaveActions form={id} {...edit.saveState} />)}
      <PageBody>
        {before}
        <form id={id} noValidate className="flex flex-col gap-gutter-lg" onSubmit={edit.submit}>
          <FormProblem error={edit.error} onReload={onReload} />
          {children}
        </form>
      </PageBody>
    </>
  );
}
