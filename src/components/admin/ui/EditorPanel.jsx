import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import Messages from './Messages';
import { clearMessages, confirmAction, panelOpened } from './notify';

/**
 * A form in a panel that slides over the list it belongs to. `value` is the form
 * data; closing with unsaved changes to it asks first. `onSave` saves and
 * resolves to true, or to false when it could not, which keeps the panel open.
 */
const EditorPanel = ({ title, value, onSave, onClose, saveLabel = 'Save', busy, children }) => {
  const dialogRef = useRef(null);
  const [opened] = useState(() => JSON.stringify(value));
  const [saving, setSaving] = useState(false);

  // Closed before it leaves the page, since that is what gives the keyboard focus
  // back to the row it was opened from.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  useEffect(() => panelOpened(), []);

  const close = async () => {
    if (saving) return;
    const isChanged = JSON.stringify(value) !== opened;
    if (isChanged && !await confirmAction({ title: 'Leave without saving?', text: 'Your changes here will be lost.', action: 'Leave' })) return;
    onClose();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    clearMessages();
    const saved = await onSave();
    setSaving(false);
    if (saved) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="admin-panel"
      aria-labelledby="admin-panel-title"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return; // a file picker inside was cancelled
        e.preventDefault();
        close();
      }}
      onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <form onSubmit={handleSubmit}>
        <header>
          <h2 id="admin-panel-title">{title}</h2>
          <button type="button" className="admin-icon-btn" onClick={close} aria-label="Close"><X size={20} aria-hidden="true" /></button>
        </header>
        <div className="admin-panel-body">{children}</div>
        <footer>
          <Messages />
          <div className="admin-buttons">
            <button type="button" className="admin-btn" onClick={close}>Cancel</button>
            <button type="submit" className="admin-btn is-main" disabled={saving || busy}>
              {saving ? 'Saving…' : busy ? 'Uploading…' : saveLabel}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
};

export default EditorPanel;
