import { useState } from 'react';

/**
 * State for a group of form fields.
 * `bind('email')` gives the props that make an input controlled.
 */
export function useFields(initial) {
  const [values, setValues] = useState(initial);
  const bind = (name) => ({
    value: values[name],
    onChange: (event) => {
      const { value } = event.target;
      setValues((current) => ({ ...current, [name]: value }));
    },
  });
  return [values, bind, setValues];
}
