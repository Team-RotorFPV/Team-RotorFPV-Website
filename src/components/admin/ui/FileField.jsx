import React, { useState } from 'react';
import { FileText, ImageUp, Link as LinkIcon } from 'lucide-react';

const KINDS = {
  photo: { accept: 'image/*,.heic,.heif', choose: 'Choose a photo' },
  photos: { accept: 'image/*,.heic,.heif', choose: 'Choose photos' },
  video: { accept: 'video/mp4,video/webm,video/quicktime', choose: 'Choose a video' },
  pdf: { accept: 'application/pdf', choose: 'Choose a PDF' },
  model: { accept: '.glb,.gltf,model/gltf-binary,model/gltf+json', choose: 'Choose a 3D model' },
};

/**
 * Pick a file by clicking, dropping it or pasting a link, with a preview of the
 * current one. `value` is its URL and `onFiles` gets what was picked.
 *
 * Optional: `onLink` allows a pasted link, `onRemove` (labelled `removeLabel`)
 * a way to clear it, `blocked` says what must be filled in first, `fileName`
 * names a PDF or model, and `whole` shows a photo uncropped.
 */
const FileField = ({ label, hint, kind = 'photo', value, fileName, whole, onFiles, onLink, onRemove, removeLabel = 'Remove', uploading, blocked }) => {
  const [isOver, setIsOver] = useState(false);
  const [showLink, setShowLink] = useState(false);
  const { accept, choose } = KINDS[kind];
  const disabled = uploading || Boolean(blocked);

  const take = (files) => { if (!disabled && files.length) onFiles([...files]); };

  return (
    <div className="admin-field">
      <span className="admin-label">{label}</span>
      <label
        className={`admin-file ${value ? 'has-file' : ''} ${isOver && !disabled ? 'is-over' : ''}`}
        aria-disabled={disabled || undefined}
        onDragOver={(e) => { e.preventDefault(); setIsOver(true); }}
        onDragLeave={() => setIsOver(false)}
        onDrop={(e) => { e.preventDefault(); setIsOver(false); take(e.dataTransfer.files); }}
      >
        <input
          type="file"
          className="sr-only"
          accept={accept}
          multiple={kind === 'photos'}
          disabled={disabled}
          aria-label={`${label}: ${choose.toLowerCase()}`}
          onChange={(e) => { take(e.target.files); e.target.value = ''; }}
        />
        {value && kind === 'photo' && <img src={value} alt="" className={whole ? 'is-whole' : undefined} />}
        {value && kind === 'video' && <video key={value} src={value} muted loop autoPlay playsInline />}
        {value && (kind === 'pdf' || kind === 'model') && <span className="admin-file-name"><FileText size={20} aria-hidden="true" />{fileName || 'Uploaded'}</span>}
        <span className="admin-file-cue">
          <ImageUp size={18} aria-hidden="true" />
          {uploading ? 'Uploading…' : blocked || (value ? 'Replace, or drop a new one here' : `${choose}, or drop ${kind === 'photos' ? 'them' : 'it'} here`)}
        </span>
      </label>
      {hint && <p className="admin-hint">{hint}</p>}
      <div className="admin-file-links">
        {onLink && !showLink && <button type="button" onClick={() => setShowLink(true)}><LinkIcon size={15} aria-hidden="true" />Use a link instead</button>}
        {value && kind === 'pdf' && <a href={value} target="_blank" rel="noreferrer">Open the PDF</a>}
        {onRemove && !uploading && <button type="button" onClick={onRemove}>{removeLabel}</button>}
      </div>
      {showLink && <input type="url" aria-label={`Link to the ${kind}`} value={value || ''} onChange={(e) => onLink(e.target.value)} placeholder="https://…" autoFocus />}
    </div>
  );
};

export default FileField;
