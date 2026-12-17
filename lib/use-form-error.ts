import { useCallback, useRef, useState } from "react";

// React empties a form after its action has run, also when the save was refused, so a person had to
// type everything again. Use this in place of useState for the error, and put formRef on the form:
// after a refused save the entries stay, after a good one the form is emptied as before.
// The listener is a plain DOM one because React ignores its own events while it resets a form.
export function useFormError(first: string | null = null) {
  const [error, show] = useState<string | null>(first);
  const refused = useRef(false);
  const setError = useCallback((message: string | null) => {
    refused.current = message !== null;
    show(message);
  }, []);
  const formRef = useCallback((form: HTMLFormElement | null) => {
    if (!form) return;
    const keep = (event: Event) => {
      if (refused.current) event.preventDefault();
      refused.current = false;
    };
    form.addEventListener("reset", keep);
    return () => form.removeEventListener("reset", keep);
  }, []);
  return [error, setError, formRef] as const;
}
