import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { errorText } from '../lib/errors.js';
import Icon from './Icon.jsx';

const ToastContext = createContext(() => {});

/** `toast(message, kind)` where kind is "success" (default) or "error". */
export const useToast = () => useContext(ToastContext);

export const useToastError = () => {
  const toast = useToast();
  return useCallback((error) => toast(errorText(error), 'error'), [toast]);
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const toast = useCallback((message, kind = 'success') => {
    const id = (nextId.current += 1);
    // The same message is not stacked twice.
    setToasts((list) => [...list.filter((t) => t.message !== message), { id, message, kind }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 6000 : 3500);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div id="toasts" aria-live="polite" className="fixed bottom-20 lg:bottom-4 end-4 start-4 sm:start-auto z-[70] flex flex-col gap-2 sm:max-w-sm">
        {toasts.map(({ id, message, kind }) => (
          <div
            key={id}
            role={kind === 'error' ? 'alert' : 'status'}
            className={`flex items-start gap-2 rounded-xl px-4 py-3 shadow-lg text-body-sm font-medium ${kind === 'error' ? 'bg-error-container text-on-error-container' : 'bg-[#E8F5EE] text-[#1F7A4D]'}`}
          >
            <Icon name={kind === 'error' ? 'error' : 'check_circle'} className="text-[20px]" />
            <span>{message}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
