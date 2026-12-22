import React from 'react';
import { Check, TriangleAlert, X } from 'lucide-react';
import { dismiss, useFeedback } from './notify';

const Messages = () => {
  const { messages } = useFeedback();
  return (
    <div className="admin-messages" role="status">
      {messages.map(({ id, text, isError }) => (
        <p key={id} className={isError ? 'is-error' : undefined} role={isError ? 'alert' : undefined}>
          {isError ? <TriangleAlert size={18} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}
          <span>{text}</span>
          <button type="button" onClick={() => dismiss(id)} aria-label="Dismiss"><X size={16} aria-hidden="true" /></button>
        </p>
      ))}
    </div>
  );
};

export default Messages;
