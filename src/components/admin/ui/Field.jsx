import React, { useId } from 'react';

/**
 * A labelled input. Renders an <input>, or the element given as `as`; any other
 * prop goes to it. `onChange` receives the new value.
 */
const Field = ({ label, hint, as: Tag = 'input', onChange, children, ...props }) => {
  const id = useId();
  return (
    <div className="admin-field">
      <label htmlFor={id}>{label}</label>
      <Tag id={id} aria-describedby={hint ? `${id}-hint` : undefined} onChange={(e) => onChange(e.target.value)} {...props}>{children}</Tag>
      {hint && <p id={`${id}-hint`} className="admin-hint">{hint}</p>}
    </div>
  );
};

export default Field;
