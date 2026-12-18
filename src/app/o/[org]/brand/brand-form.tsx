'use client';
import { startTransition, useActionState, useEffect, useRef } from 'react';

/**
 * D-095: the brand desk's form. Like the template's ActionForm (which stays as it is: src/core is template-owned), it
 * shows the `{ error }` or `{ notice }` an action returns and disables itself while pending. Two differences:
 * - It submits from onSubmit rather than through the form's `action` prop, so React does not reset the fields after a
 *   refusal: a pasted manifest, a rule-set document or a written reason survives "not valid" and can be corrected.
 * - The message sits after the fields, next to the button, and a refusal takes focus so a screen reader reads it out.
 *   An input error is an alert; a lifecycle answer (accepted or refused, recorded either way) stays a status.
 */
export function BrandForm({ action, children, label }: { action: (form: FormData) => Promise<unknown>; children: React.ReactNode; label?: string }) {
  const [state, submit, pending] = useActionState(async (_: unknown, form: FormData) => action(form), null);
  const error = state && typeof state === 'object' && 'error' in state ? String(state.error) : null;
  const notice = state && typeof state === 'object' && 'notice' in state ? String(state.notice) : null;
  const refused = error ?? (notice?.startsWith('Refused') ? notice : null);
  const message = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (refused) message.current?.focus();
  }, [state, refused]);
  return (
    <form
      aria-label={label}
      onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        startTransition(() => submit(form));
      }}
    >
      <fieldset disabled={pending} style={{ border: 0, margin: 0, padding: 0 }}>
        {children}
      </fieldset>
      {error && (
        <p role="alert" tabIndex={-1} ref={message} className="refusal">
          {error}
        </p>
      )}
      {notice && (
        // A lifecycle answer stays a status (it is recorded in the trail either way); a refused one is styled and focused.
        <p role="status" tabIndex={refused ? -1 : undefined} ref={refused ? message : undefined} className={refused ? 'refusal' : undefined}>
          {notice}
        </p>
      )}
    </form>
  );
}

/** Puts an example manifest into the form's `facts` field, replacing what is there. */
export function UseExample({ text }: { text: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        const field = e.currentTarget.form?.elements.namedItem('facts');
        if (field instanceof HTMLTextAreaElement) {
          field.value = text;
          field.focus();
        }
      }}
    >
      Use the example manifest
    </button>
  );
}
