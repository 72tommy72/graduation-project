import { useState } from 'react';
import { useAction } from '../hooks/useAction.js';
import { errorText } from '../lib/errors.js';
import { t } from '../i18n/index.jsx';

/**
 * Asks before a destructive action. With `askPassword`, the typed password is passed to
 * `onConfirm`. Errors stay inside the dialog; it closes when `onConfirm` succeeds.
 */
export default function ConfirmDialog({ title, body, confirmLabel, danger = false, askPassword = false, onConfirm, onClose }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, run] = useAction((err) => setError(errorText(err)));

  const submit = (event) => {
    event.preventDefault();
    run(async () => {
      await onConfirm(password);
      onClose();
    });
  };

  return (
    <div className="fixed inset-0 z-[60] bg-tertiary/40 backdrop-blur-sm flex items-center justify-center p-4" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <form onSubmit={submit} role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-[440px] bg-surface-container-lowest rounded-xl p-6 shadow-xl flex flex-col gap-4">
        <h3 className="text-headline-sm text-on-surface">{title}</h3>
        <p className="text-body-sm text-on-surface-variant">{body}</p>
        {askPassword && (
          <label className="text-label-sm flex flex-col gap-1">
            {t('Enter your password to confirm')}
            <input type="password" required autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 px-3 rounded-[10px] border border-outline-variant bg-surface-container-lowest text-[16px]" />
          </label>
        )}
        {error && <p role="alert" className="text-caption text-error">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" autoFocus={!askPassword} onClick={onClose} className="h-10 px-4 rounded-[10px] bg-surface-container text-label-md">
            {t('Cancel')}
          </button>
          <button type="submit" disabled={busy} className={`h-10 px-4 rounded-[10px] text-white text-label-md disabled:opacity-60 ${danger ? 'bg-[#B3261E]' : 'bg-primary-container'}`}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}
