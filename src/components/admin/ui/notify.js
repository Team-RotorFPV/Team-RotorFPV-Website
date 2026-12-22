// The admin's messages and questions, in place of alert() and confirm(). Any
// admin code can call notify(), notifyError() or confirmAction(); Feedback.jsx
// shows them. While an EditorPanel is open the messages appear inside it, since
// a modal dialog hides everything behind it from screen readers.
import { useSyncExternalStore } from 'react';

let state = { messages: [], question: null, openPanels: 0 };
let nextId = 0;
const listeners = new Set();

const update = (changes) => {
  state = { ...state, ...changes };
  listeners.forEach((listener) => listener());
};
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const getState = () => state;

export const useFeedback = () => useSyncExternalStore(subscribe, getState);

const show = (text, isError) => {
  const id = ++nextId;
  const others = state.messages.filter((message) => message.text !== text).slice(-2);
  update({ messages: [...others, { id, text, isError }] });
  setTimeout(() => dismiss(id), isError ? 8000 : 3500);
};

export const dismiss = (id) => update({ messages: state.messages.filter((message) => message.id !== id) });
export const notify = (text) => show(text, false);
export const notifyError = (text) => show(text, true);

/** Asks before something that is hard to undo. Resolves to true or false. */
export const confirmAction = ({ title, text, action, isDanger = true }) => new Promise((resolve) => {
  const answer = (yes) => {
    update({ question: null });
    resolve(yes);
  };
  update({ question: { title, text, action, isDanger, answer } });
});

export const clearMessages = () => update({ messages: [] });

// A panel starts clean: what was said about the last thing is not about this one.
export const panelOpened = () => {
  update({ openPanels: state.openPanels + 1, messages: [] });
  return () => update({ openPanels: state.openPanels - 1 });
};
