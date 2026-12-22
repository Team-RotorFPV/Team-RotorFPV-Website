import React from 'react';
import { Trash2 } from 'lucide-react';

/**
 * One item in an .admin-list. The whole row opens it. `picture` is an image URL or
 * an element, `shape` is 'round' for people or 'logo', `aside` sits at the right,
 * and `children` are more actions.
 */
const Row = ({ picture, shape, title, detail, tag, aside, isHidden, onOpen, openLabel = 'Edit', onDelete, children }) => {
  const body = (
    <>
      <span className={`admin-row-picture ${shape ? `is-${shape}` : ''}`}>
        {typeof picture === 'string' ? <img src={picture} alt="" loading="lazy" /> : picture}
      </span>
      <span className="admin-row-text">
        <strong>{title}{tag && <em className="admin-tag">{tag}</em>}</strong>
        {detail && <span>{detail}</span>}
      </span>
      {aside && <span className="admin-row-aside">{aside}</span>}
    </>
  );

  return (
    <li className="admin-row" data-hidden={isHidden || undefined}>
      {onOpen
        ? <button type="button" className="admin-row-main" onClick={onOpen}>{body}<span className="admin-row-edit">{openLabel}</span></button>
        : <div className="admin-row-main">{body}</div>}
      {children}
      {onDelete && <button type="button" className="admin-icon-btn is-danger" onClick={onDelete} aria-label={`Delete ${title}`}><Trash2 size={18} aria-hidden="true" /></button>}
    </li>
  );
};

export default Row;
