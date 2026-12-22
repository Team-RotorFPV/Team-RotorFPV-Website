import React from 'react';
import { fetchAnalytics } from '../../lib/adminApi';
import { RefreshCw } from 'lucide-react';
import useAsyncData from '../../hooks/useAsyncData';
import TabHead from './ui/TabHead';

// ISO-2 country code -> full English name, via the browser's Intl API.
let regionNames;
try {
  regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
} catch {
  regionNames = null;
}
const countryName = (cc) => {
  if (!cc || cc === 'Unknown') return 'Unknown';
  try {
    return regionNames?.of(cc) || cc;
  } catch {
    return cc;
  }
};

const formatTime = (iso) => {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
};

const TrafficTab = () => {
  const { data, loading, error: loadError, reload: load } = useAsyncData(fetchAnalytics);
  const error = loadError ? (loadError.message || 'The numbers could not be loaded.') : '';

  const stats = data
    ? [
        { label: 'page views in the last 24 hours', value: data.last24h },
        { label: 'in the last 7 days', value: data.last7d },
        { label: 'since we started counting', value: data.totalVisits },
        { label: 'different visitors', value: data.uniqueVisitors },
      ]
    : [];

  const maxCountry = data?.byCountry?.[0]?.count || 1;

  return (
    <>
      <TabHead title="Traffic" text="Who opens the website. Visits to this admin are not counted.">
        <button type="button" onClick={load} className="admin-btn" disabled={loading}><RefreshCw size={16} aria-hidden="true" />{loading ? 'Loading…' : 'Refresh'}</button>
      </TabHead>

      {error && <p className="admin-empty">{error}</p>}
      {loading && !data && <p className="admin-loading">Loading…</p>}

      {data && (
        <>
          <dl className="admin-numbers admin-glass">
            {stats.map((s) => (
              <div key={s.label}>
                <dt>{s.label}</dt>
                <dd>{s.value.toLocaleString('en-IN')}</dd>
              </div>
            ))}
          </dl>

          {data.windowCapped && (
            <p className="admin-hint">
              The countries and visits below come from the latest {data.scannedWindow.toLocaleString('en-IN')} page views.
            </p>
          )}

          <div className="admin-traffic">
            <section className="admin-section">
              <h2>Countries</h2>
              {data.byCountry.length === 0 ? <p className="admin-empty">Nobody has visited yet.</p> : (
                <ul className="admin-bars admin-glass">
                  {data.byCountry.map((c) => (
                    <li key={c.country}>
                      <span>{countryName(c.country)}</span>
                      <span>{c.count.toLocaleString('en-IN')}</span>
                      <i style={{ width: `${(c.count / maxCountry) * 100}%` }} />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="admin-section">
              <h2>Latest visits</h2>
              {data.recent.length === 0 ? <p className="admin-empty">Nobody has visited yet.</p> : (
                <div className="admin-table admin-glass">
                  <table>
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>Page</th>
                        <th>Where</th>
                        <th title="A code that stands for one visitor. It cannot be turned back into an address.">Visitor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recent.map((v, i) => (
                        <tr key={`${v.visitor}-${v.timestamp}-${i}`}>
                          <td>{formatTime(v.timestamp)}</td>
                          <td><strong>{v.path}</strong></td>
                          <td>
                            {[v.region, countryName(v.country)]
                              .filter(Boolean)
                              .filter((x) => x !== 'Unknown')
                              .join(', ') || 'Unknown'}
                          </td>
                          <td>{v.visitor ? v.visitor.slice(0, 8) : 'Unknown'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </>
  );
};

export default TrafficTab;
