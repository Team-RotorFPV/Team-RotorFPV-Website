import React from 'react';

const Switch = ({ label, hint, checked, onChange }) => (
  <label className="ad-switch">
    <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    <span>{label}{hint && <small>{hint}</small>}</span>
  </label>
);

export default Switch;
