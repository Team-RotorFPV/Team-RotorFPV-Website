import React from 'react';
import { ExternalLink } from 'lucide-react';

/** A tab's title, what it is for, a link to the page it changes, and its actions. */
const TabHead = ({ title, text, page, children }) => (
  <header className="admin-head">
    <div>
      <h1>{title}</h1>
      {text && <p>{text}</p>}
    </div>
    <div className="admin-buttons">
      {page && <a className="admin-btn" href={page} target="_blank" rel="noreferrer">View page<ExternalLink size={16} aria-hidden="true" /></a>}
      {children}
    </div>
  </header>
);

export default TabHead;
