import React from 'react';

/** In place of what a tab shows, until it has arrived. `state` is true or 'failed'. */
const Loading = ({ state }) => (state === 'failed'
  ? <p className="admin-empty" role="alert">This could not be loaded. Check your connection, then reload the page.</p>
  : <p className="admin-loading">Loading…</p>);

export default Loading;
