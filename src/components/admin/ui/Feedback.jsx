import React, { useLayoutEffect, useRef } from 'react';
import Messages from './Messages';
import { useFeedback } from './notify';

const Question = ({ title, text, action, isDanger, answer }) => {
  const dialogRef = useRef(null);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="admin-question"
      aria-labelledby="admin-question-title"
      onCancel={(e) => { e.preventDefault(); answer(false); }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) answer(false); }}
    >
      <div>
        <h2 id="admin-question-title">{title}</h2>
        {text && <p>{text}</p>}
        <div className="admin-buttons">
          <button type="button" className="admin-btn" onClick={() => answer(false)}>Cancel</button>
          <button type="button" className={`admin-btn ${isDanger ? 'is-danger' : 'is-main'}`} onClick={() => answer(true)}>{action}</button>
        </div>
      </div>
    </dialog>
  );
};

/** Shows what notify.js is asked to show. Rendered once, around the admin. */
const Feedback = () => {
  const { question, openPanels } = useFeedback();
  return (
    <>
      {openPanels === 0 && <Messages />}
      {question && <Question key={question.title} {...question} />}
    </>
  );
};

export default Feedback;
