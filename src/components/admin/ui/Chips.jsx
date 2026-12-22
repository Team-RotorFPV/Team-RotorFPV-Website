import React from 'react';

/** Pick any number of options. `options` is [{ id, name }]. */
const Chips = ({ label, hint, options, chosen, onToggle }) => (
  <fieldset className="ad-field ad-chips">
    <legend>{label}</legend>
    <div>
      {options.map(({ id, name }) => (
        <label key={id}>
          <input type="checkbox" checked={chosen.includes(id)} onChange={() => onToggle(id)} />
          {name}
        </label>
      ))}
    </div>
    {hint && <p className="ad-hint">{hint}</p>}
  </fieldset>
);

export default Chips;
