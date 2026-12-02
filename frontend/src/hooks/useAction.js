import { useRef, useState } from 'react';
import { useToastError } from '../components/Toasts.jsx';

/**
 * `const [busy, run] = useAction()`: runs one async action at a time, so a form cannot be
 * sent twice. Errors are shown as a toast unless `onError` is given.
 */
export function useAction(onError) {
  const toastError = useToastError();
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const run = async (task) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await task();
    } catch (error) {
      (onError ?? toastError)(error);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return [busy, run];
}
