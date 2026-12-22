import React, { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchLogs } from '../../lib/adminApi';
import useAsyncData from '../../hooks/useAsyncData';
import TabHead from './ui/TabHead';

const FILTERS = [
  { key: 'all', label: 'Everything' },
  { key: 'activity', label: 'Website changes' },
  { key: 'audit', label: 'Access and inventory' },
  { key: 'contact', label: 'Messages' },
];

const LogsTab = () => {
  const { data: logsData, loading, error: loadError, reload: loadLogs } = useAsyncData(fetchLogs);
  const logs = logsData || [];
  const [filter, setFilter] = useState('all');

  // Completely remove page views from the frontend feed
  const logsWithoutVisits = logs.filter(log => log.type !== 'visit');
  const filteredLogs = logsWithoutVisits.filter(log => filter === 'all' ? true : log.type === filter);


  return (
    <>
      <TabHead title="Logs" text="Who changed what, newest first.">
        <button type="button" onClick={loadLogs} className="admin-btn" disabled={loading}><RefreshCw size={16} aria-hidden="true" />{loading ? 'Loading…' : 'Refresh'}</button>
      </TabHead>

      <div className="admin-tabs" role="group" aria-label="Show">
        {FILTERS.map(({ key, label }) => (
          <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>{label}</button>
        ))}
      </div>

      {loadError ? <p className="admin-empty">The logs could not be loaded. You might not have permission.</p>
        : loading && !logsData ? <p className="admin-loading">Loading…</p>
        : filteredLogs.length === 0 ? <p className="admin-empty">Nothing here yet.</p>
        : (
          <ul className="admin-list admin-logs">
            {filteredLogs.map(log => (
              <li key={log.id}>
                <time dateTime={log.timestamp}>{new Date(log.timestamp).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</time>
                <p><strong>{log.details || log.action}</strong>{log.user || 'The system'}</p>
                <span>{[log.action, log.target].filter(Boolean).join(', ')}</span>
              </li>
            ))}
          </ul>
        )}
    </>
  );
};

export default LogsTab;
