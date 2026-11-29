import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthSession } from '../types/sora';
import type { FirebaseWebEnv } from '../sync/firebaseBridge';

type OwnerProfile = {
  id: string;
  displayName: string;
  email: string;
  studyStreakDays: number;
  weeklyStudyMinutes: number;
  dailyGoalMinutes: number;
  lastStudyDateKey: string;
  createdAt: string;
  updatedAt: string;
};

function decodeValue(value: any): any {
  if (!value || typeof value !== 'object') return undefined;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  return undefined;
}

function decodeOwnerClaim(token: string): boolean {
  try {
    const part = token.split('.')[1];
    if (!part) return false;
    const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')));
    return payload.owner === true;
  } catch {
    return false;
  }
}

function formatDate(value: string): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

export function OwnerDashboard({
  session,
  config
}: {
  session: AuthSession;
  config: FirebaseWebEnv;
}) {
  const [profiles, setProfiles] = useState<OwnerProfile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const isOwner = useMemo(() => decodeOwnerClaim(session.idToken), [session.idToken]);

  const loadProfiles = useCallback(async () => {
    if (!isOwner) {
      setProfiles([]);
      setError('This account does not have the SŌRA owner role.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/databases/${encodeURIComponent(config.databaseId)}/documents/users`;
      const all: OwnerProfile[] = [];
      let pageToken = '';
      do {
        const query = new URLSearchParams({ pageSize: '300' });
        if (pageToken) query.set('pageToken', pageToken);
        const response = await fetch(`${base}?${query.toString()}`, {
          method: 'GET',
          redirect: 'error',
          headers: { Authorization: `Bearer ${session.idToken}` }
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          throw new Error(`Owner data request failed (HTTP ${response.status}). ${detail.slice(0, 180)}`);
        }
        const data = await response.json() as {
          documents?: Array<{ name: string; fields?: Record<string, any> }>;
          nextPageToken?: string;
        };
        for (const doc of data.documents ?? []) {
          const fields = doc.fields ?? {};
          const id = doc.name.split('/').pop() ?? '';
          all.push({
            id,
            displayName: String(decodeValue(fields.displayName) ?? 'Student'),
            email: String(decodeValue(fields.email) ?? ''),
            studyStreakDays: Number(decodeValue(fields.studyStreakDays) ?? 0),
            weeklyStudyMinutes: Number(decodeValue(fields.weeklyStudyMinutes) ?? 0),
            dailyGoalMinutes: Number(decodeValue(fields.dailyGoalMinutes) ?? 60),
            lastStudyDateKey: String(decodeValue(fields.lastStudyDateKey) ?? ''),
            createdAt: String(decodeValue(fields.createdAt) ?? ''),
            updatedAt: String(decodeValue(fields.updatedAt) ?? '')
          });
        }
        pageToken = data.nextPageToken ?? '';
      } while (pageToken);
      all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setProfiles(all);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load owner data.');
    } finally {
      setBusy(false);
    }
  }, [config.databaseId, config.projectId, isOwner, session.idToken]);

  useEffect(() => {
    void loadProfiles();
  }, [loadProfiles]);

  const totalMinutes = profiles.reduce((sum, profile) => sum + profile.weeklyStudyMinutes, 0);
  const averageStreak = profiles.length
    ? Math.round(profiles.reduce((sum, profile) => sum + profile.studyStreakDays, 0) / profiles.length)
    : 0;
  const newThisWeek = profiles.filter((profile) => {
    const created = new Date(profile.createdAt).getTime();
    return Number.isFinite(created) && Date.now() - created <= 7 * 24 * 60 * 60 * 1000;
  }).length;

  if (!isOwner) {
    return (
      <section className="card">
        <h2>Owner access</h2>
        <p className="muted">This account is not assigned the owner role. The dashboard is hidden until a trusted administrator grants the owner claim.</p>
      </section>
    );
  }

  return (
    <section className="owner-dashboard">
      <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ marginBottom: 4 }}>SŌRA Owner Dashboard</h2>
          <p className="muted">Account-level overview. Private notes, tutor conversations, uploaded text, and credentials are not displayed here.</p>
        </div>
        <button className="btn secondary" type="button" onClick={() => void loadProfiles()} disabled={busy}>
          {busy ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && <div className="card"><p className="muted">{error}</p></div>}

      <div className="kpi-grid">
        <div className="kpi-box"><span className="muted">Registered profiles</span><strong>{profiles.length}</strong></div>
        <div className="kpi-box"><span className="muted">New profiles · 7 days</span><strong>{newThisWeek}</strong></div>
        <div className="kpi-box"><span className="muted">Weekly study minutes</span><strong>{totalMinutes.toLocaleString()}</strong></div>
        <div className="kpi-box"><span className="muted">Average study streak</span><strong>{averageStreak} days</strong></div>
      </div>

      <div className="card">
        <h3>Student accounts</h3>
        {busy && profiles.length === 0 ? (
          <p className="muted">Loading account profiles…</p>
        ) : profiles.length === 0 ? (
          <p className="muted">No user profiles were returned.</p>
        ) : (
          <div className="owner-table-wrap">
            <table className="owner-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Email</th>
                  <th>Joined</th>
                  <th>Last profile update</th>
                  <th>Study streak</th>
                  <th>Weekly minutes</th>
                  <th>Daily goal</th>
                </tr>
              </thead>
              <tbody>
                {profiles.map((profile) => (
                  <tr key={profile.id}>
                    <td>{profile.displayName}</td>
                    <td>{profile.email || '—'}</td>
                    <td>{formatDate(profile.createdAt)}</td>
                    <td>{formatDate(profile.updatedAt)}</td>
                    <td>{profile.studyStreakDays}</td>
                    <td>{profile.weeklyStudyMinutes}</td>
                    <td>{profile.dailyGoalMinutes} min</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card">
        <h3>Analytics coverage</h3>
        <p className="muted">This first owner view reports fields already stored in each user profile. Feature-by-feature usage, precise active time, crash reports, and admin action logs are not currently collected by the app, so they are not estimated or fabricated here.</p>
      </div>
    </section>
  );
}
