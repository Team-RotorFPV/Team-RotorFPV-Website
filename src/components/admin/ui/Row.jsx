import React from 'react';
import { Trash2 } from 'lucide-react';

/**
 * One item in an .ad-list. The whole row opens it. `picture` is an image URL or
 * an element, `shape` is 'round' for people or 'logo', `aside` sits at the right,
 * and `children` are more actions.
 */
const Row = ({ picture, shape, title, detail, tag, aside, isHidden, onOpen, openLabel = 'Edit', onDelete, children }) => {
  const body = (
    <>
      <span className={`ad-row-picture ${shape ? `is-${shape}` : ''}`}>
        {typeof picture === 'string' ? <img src={picture} alt="" loading="lazy" /> : picture}
      </span>
      <span className="ad-row-text">
        <strong>{title}{tag && <em className="ad-tag">{tag}</em>}</strong>
        {detail && <span>{detail}</span>}
      </span>
      {aside && <span className="ad-row-aside">{aside}</span>}
    </>
  );

  return (
    <li className="ad-row" data-hidden={isHidden || undefined}>
      {onOpen
        ? <button type="button" className="ad-row-main" onClick={onOpen}>{body}<span className="ad-row-edit">{openLabel}</span></button>
        : <div className="ad-row-main">{body}</div>}
      {children}
      {onDelete && <button type="button" className="ad-icon-btn is-danger" onClick={onDelete} aria-label={`Delete ${title}`}><Trash2 size={18} aria-hidden="true" /></button>}
    </li>
  );
};

export default Row;
