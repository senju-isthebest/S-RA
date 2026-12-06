import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import type { AuthSession, AppLanguage } from '../types/sora';
import type { FirebaseWebEnv } from '../sync/firebaseBridge';

type OwnerProfile = {
  id: string; displayName: string; email: string; studyStreakDays: number;
  weeklyStudyMinutes: number; dailyGoalMinutes: number; lastStudyDateKey: string;
  createdAt: string; updatedAt: string;
};
type SortMode = 'recent' | 'minutes' | 'streak';

function decodeValue(value: unknown): unknown {
  if (!value || typeof value !== 'object') return undefined;
  const field = value as Record<string, unknown>;
  if ('stringValue' in field) return field.stringValue;
  if ('integerValue' in field) return Number(field.integerValue);
  if ('doubleValue' in field) return field.doubleValue;
  if ('booleanValue' in field) return field.booleanValue;
  if ('timestampValue' in field) return field.timestampValue;
  return undefined;
}
function decodeOwnerClaim(token: string): boolean {
  try {
    const part = token.split('.')[1];
    if (!part) return false;
    const normalized = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')));
    return payload.owner === true;
  } catch { return false; }
}
function formatDate(value: string, locale: string): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}
function initials(name: string): string {
  return name.trim().split(/\\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'S';
}
function relativeDate(value: string, ar: boolean): string {
  if (!value) return ar ? 'غير متوفر' : 'Not available';
  const date = new Date(value).getTime();
  if (!Number.isFinite(date)) return ar ? 'غير متوفر' : 'Not available';
  const days = Math.floor((Date.now() - date) / 86400000);
  if (days < 0) return ar ? 'حديثاً' : 'Just now';
  if (days === 0) return ar ? 'اليوم' : 'Today';
  if (days === 1) return ar ? 'أمس' : 'Yesterday';
  return ar ? `منذ ${days} أيام` : `${days} days ago`;
}

export function OwnerDashboard({ session, config, lang = 'en', gatewayBaseUrl = '' }: {
  session: AuthSession; config: FirebaseWebEnv; lang?: AppLanguage; gatewayBaseUrl?: string;
}) {
  const ar = lang === 'ar';
  const locale = ar ? 'ar-JO' : 'en-US';
  const [profiles, setProfiles] = useState<OwnerProfile[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [gwBusy, setGwBusy] = useState(false);
  const [gwSaving, setGwSaving] = useState(false);
  const [gwError, setGwError] = useState('');
  const [gwMetrics, setGwMetrics] = useState<any>(null);
  const [gwConfigDraft, setGwConfigDraft] = useState<any>(null);
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('recent');
  const isOwner = useMemo(() => decodeOwnerClaim(session.idToken), [session.idToken]);

  const loadGateway = useCallback(async () => {
    const base = gatewayBaseUrl.trim();
    if (!base) { setGwMetrics(null); setGwConfigDraft(null); setGwError(''); return; }
    setGwBusy(true); setGwError('');
    try {
      const headers = { Authorization: `Bearer ${session.idToken}` };
      const [mRes, cRes] = await Promise.all([
        fetch(`${base.replace(/\/+$/, '')}/v1/admin/metrics`, { headers }),
        fetch(`${base.replace(/\/+$/, '')}/v1/admin/config`, { headers })
      ]);
      const m = await mRes.json().catch(() => ({}));
      const c = await cRes.json().catch(() => ({}));
      if (!mRes.ok) throw new Error(m?.error || `Metrics HTTP ${mRes.status}`);
      if (!cRes.ok) throw new Error(c?.error || `Config HTTP ${cRes.status}`);
      setGwMetrics(m);
      setGwConfigDraft(c?.config ?? m?.config ?? null);
    } catch (e) {
      setGwError(e instanceof Error ? e.message : 'Gateway unavailable');
      setGwMetrics(null);
    } finally { setGwBusy(false); }
  }, [gatewayBaseUrl, session.idToken]);

  const saveGatewayConfig = useCallback(async () => {
    const base = gatewayBaseUrl.trim();
    if (!base || !gwConfigDraft) return;
    setGwSaving(true); setGwError('');
    try {
      const res = await fetch(`${base.replace(/\/+$/, '')}/v1/admin/config`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.idToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(gwConfigDraft)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || `Config HTTP ${res.status}`);
      setGwConfigDraft(data?.config ?? gwConfigDraft);
      await loadGateway();
    } catch (e) {
      setGwError(e instanceof Error ? e.message : 'Could not save config');
    } finally { setGwSaving(false); }
  }, [gatewayBaseUrl, gwConfigDraft, loadGateway, session.idToken]);

  const loadProfiles = useCallback(async () => {
    if (!isOwner) {
      setProfiles([]);
      setError(ar ? 'هذا الحساب لا يملك صلاحية المالك.' : 'This account does not have the SŌRA owner role.');
      return;
    }
    setBusy(true); setError('');
    try {
      const base = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/databases/${encodeURIComponent(config.databaseId)}/documents/users`;
      const all: OwnerProfile[] = [];
      let pageToken = '';
      do {
        const query = new URLSearchParams({ pageSize: '300' });
        if (pageToken) query.set('pageToken', pageToken);
        const response = await fetch(`${base}?${query.toString()}`, {
          method: 'GET', redirect: 'error',
          headers: { Authorization: `Bearer ${session.idToken}` }
        });
        if (!response.ok) {
          const detail = await response.text().catch(() => '');
          throw new Error(`HTTP ${response.status}: ${detail.slice(0, 180)}`);
        }
        const data = await response.json() as {
          documents?: Array<{ name: string; fields?: Record<string, unknown> }>;
          nextPageToken?: string;
        };
        for (const doc of data.documents ?? []) {
          const fields = doc.fields ?? {};
          const read = (key: string) => decodeValue(fields[key]);
          all.push({
            id: doc.name.split('/').pop() ?? '',
            displayName: String(read('displayName') ?? 'Student'),
            email: String(read('email') ?? ''),
            studyStreakDays: Number(read('studyStreakDays') ?? 0),
            weeklyStudyMinutes: Number(read('weeklyStudyMinutes') ?? 0),
            dailyGoalMinutes: Number(read('dailyGoalMinutes') ?? 60),
            lastStudyDateKey: String(read('lastStudyDateKey') ?? ''),
            createdAt: String(read('createdAt') ?? ''),
            updatedAt: String(read('updatedAt') ?? '')
          });
        }
        pageToken = data.nextPageToken ?? '';
      } while (pageToken);
      all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setProfiles(all);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load owner data.');
    } finally { setBusy(false); }
  }, [ar, config.databaseId, config.projectId, isOwner, session.idToken]);

  useEffect(() => { void loadProfiles(); }, [loadProfiles]);
  useEffect(() => { void loadGateway(); }, [loadGateway]);

  const totalMinutes = profiles.reduce((sum, p) => sum + Math.max(0, p.weeklyStudyMinutes), 0);
  const averageStreak = profiles.length
    ? Math.round(profiles.reduce((sum, p) => sum + Math.max(0, p.studyStreakDays), 0) / profiles.length) : 0;
  const newThisWeek = profiles.filter((p) => {
    const created = new Date(p.createdAt).getTime();
    const age = Date.now() - created;
    return Number.isFinite(created) && age >= 0 && age <= 7 * 86400000;
  }).length;
  const activeProfiles = profiles.filter((p) => p.weeklyStudyMinutes > 0 || p.studyStreakDays > 0).length;
  const topLearners = [...profiles].filter((p) => p.weeklyStudyMinutes > 0)
    .sort((a, b) => b.weeklyStudyMinutes - a.weeklyStudyMinutes).slice(0, 6);
  const maxMinutes = Math.max(1, ...topLearners.map((p) => p.weeklyStudyMinutes));
  const visibleProfiles = useMemo(() => {
    const term = search.trim().toLocaleLowerCase();
    return profiles.filter((p) => !term || p.displayName.toLocaleLowerCase().includes(term) || p.email.toLocaleLowerCase().includes(term))
      .sort((a, b) => sortMode === 'minutes' ? b.weeklyStudyMinutes - a.weeklyStudyMinutes
        : sortMode === 'streak' ? b.studyStreakDays - a.studyStreakDays : b.createdAt.localeCompare(a.createdAt));
  }, [profiles, search, sortMode]);

  if (!isOwner) return (
    <section className="owner-access-denied">
      <div className="owner-lock-icon">⌑</div>
      <h2>{ar ? 'لوحة المالك' : 'Owner workspace'}</h2>
      <p>{ar ? 'هذا الحساب لا يملك صلاحية المالك. اطلب منح الحساب صلاحية Owner من مسؤول موثوق.' : 'This account has no owner permissions. A trusted administrator must grant the Owner claim.'}</p>
    </section>
  );

  return (
    <section className="owner-dashboard" dir={ar ? 'rtl' : 'ltr'}>
      <header className="owner-hero">
        <div className="owner-hero-glow owner-hero-glow-one" /><div className="owner-hero-glow owner-hero-glow-two" />
        <div className="owner-hero-content">
          <div className="owner-eyebrow"><span className="owner-live-dot" /> {ar ? 'مركز التحكم' : 'CONTROL CENTER'} <span className="owner-eyebrow-line" /></div>
          <h1>{ar ? 'مرحباً بك في مركز SŌRA' : 'Your SŌRA command center.'}</h1>
          <p>{ar ? 'نظرة واضحة على مجتمعك التعليمي ونشاط الحسابات.' : 'A clear view of your learning community, accounts, and momentum.'}</p>
          <div className="owner-hero-meta"><span className="owner-role-pill">✦ {ar ? 'صلاحية المالك' : 'OWNER ACCESS'}</span><span className="owner-hero-email">{session.email}</span></div>
        </div>
        <div className="owner-orbit-art" aria-hidden="true"><div className="owner-orbit owner-orbit-a" /><div className="owner-orbit owner-orbit-b" /><div className="owner-orbit-core">SŌRA<span>✦</span></div><i className="owner-orbit-star star-a">✦</i><i className="owner-orbit-star star-b">✧</i><i className="owner-orbit-star star-c">·</i></div>
        <button className="owner-refresh" type="button" onClick={() => void loadProfiles()} disabled={busy}><span className={busy ? 'owner-spin' : ''}>↻</span> {busy ? (ar ? 'جارٍ التحديث' : 'Refreshing') : (ar ? 'تحديث البيانات' : 'Refresh data')}</button>
      </header>

      {error && <div className="owner-error"><strong>!</strong><span>{error}</span></div>}
      <div className="owner-section-heading"><div><span className="owner-section-kicker">{ar ? 'الصورة العامة' : 'AT A GLANCE'}</span><h2>{ar ? 'مؤشرات المنصة' : 'Platform overview'}</h2></div><span className="owner-updated-label"><span className="owner-live-dot" /> {ar ? 'لقطة من ملفات الحسابات عند التحديث' : 'Account profile snapshot on refresh'}</span></div>

      <div className="card" style={{ marginBottom: 16, borderColor: 'rgba(255,120,80,0.2)', background: 'linear-gradient(180deg, rgba(36,18,18,0.72), rgba(16,12,14,0.82))' }}>
        <div style={{ display:'flex', justifyContent:'space-between', gap:12, alignItems:'center', flexWrap:'wrap' }}>
          <div>
            <h3 style={{ margin: 0, color: '#fff3ee' }}>{ar ? 'بوابة الذكاء الاصطناعي المُدارة' : 'Managed AI Gateway'}</h3>
            <p className="muted" style={{ margin: '4px 0 0' }}>{ar ? 'مقاييس وتحكم من الخادم. لا أسرار ولا مفاتيح في الواجهة.' : 'Server-side metrics and controls. No provider secrets are exposed to the client.'}</p>
          </div>
          <button type="button" className="btn secondary" onClick={() => void loadGateway()} disabled={gwBusy || !gatewayBaseUrl.trim()}>{gwBusy ? (ar ? 'جارٍ التحميل...' : 'Loading…') : (ar ? 'تحديث' : 'Refresh')}</button>
        </div>
        {!gatewayBaseUrl.trim() && <p className="muted" style={{ marginTop: 10 }}>{ar ? 'غير مُهيأ. اضبط VITE_SORA_AI_GATEWAY_URL وانشر العامل.' : 'Not configured. Set VITE_SORA_AI_GATEWAY_URL and deploy the Worker to enable managed AI.'}</p>}
        {gwError && <p role="alert" style={{ color: 'var(--danger)', marginTop: 10 }}>Gateway: {gwError}</p>}
        {gwMetrics && (
          <>
            <div className="kpi-grid" style={{ marginTop: 12 }}>
              <div className="kpi-box"><span>{ar ? 'مستخدمو AI النشطون' : 'Active AI users'}</span><strong>{String(gwMetrics.activeUsers ?? 0)}</strong></div>
              <div className="kpi-box"><span>{ar ? 'الرموز المستخدمة (شهر)' : 'Month used (tokens)'}</span><strong>{String(gwMetrics.monthUsedTokens ?? 0)}</strong></div>
              <div className="kpi-box"><span>{ar ? 'الرموز المحجوزة' : 'Reserved (tokens)'}</span><strong>{String(gwMetrics.monthReservedTokens ?? 0)}</strong></div>
              <div className="kpi-box"><span>{ar ? 'المتبقي العالمي' : 'Global remaining'}</span><strong>{String(gwMetrics.globalRemainingTokens ?? 0)}</strong></div>
              <div className="kpi-box"><span>{ar ? 'الطلبات المرفوضة' : 'Denied requests'}</span><strong>{String(gwMetrics.counters?.denials ?? 0)}</strong></div>
              <div className="kpi-box"><span>{ar ? 'مكتمل / مسترد' : 'Settled / Refunded'}</span><strong>{String(gwMetrics.counters?.settles ?? 0)} / {String(gwMetrics.counters?.refunds ?? 0)}</strong></div>
            </div>
            <p className="muted" style={{ marginTop: 10 }}>
              {ar ? 'ملاحظة: الحصص بالرموز (tokens) وليست تكلفة مالية مباشرة. التكلفة الفعلية تعتمد على تسعير المزود.' : 'Note: quotas are token-based, not direct monetary cost. Actual cost depends on provider pricing and reported usage.'}
              {' '}{ar ? 'صحة المزود:' : 'Provider health:'} {gwMetrics.provider?.configured ? (ar ? 'مُهيأ' : 'configured') : (ar ? 'غير مُهيأ' : 'not configured')} ({String(gwMetrics.provider?.model ?? 'n/a')}).
            </p>
          </>
        )}
        {gwConfigDraft && (
          <div style={{ marginTop: 14 }}>
            <h4 style={{ margin: '0 0 8px', color: '#ffe9e2' }}>{ar ? 'حدود التحكم (خادم)' : 'Server limits (owner-controlled)'}</h4>
            <div className="grid-2" style={{ gap: 10 }}>
              {[
                ['dailyLimitTokens', ar ? 'حد يومي (رموز)' : 'Daily limit (tokens)'],
                ['weeklyLimitTokens', ar ? 'حد أسبوعي (رموز)' : 'Weekly limit (tokens)'],
                ['monthlyLimitTokens', ar ? 'حد شهري/مستخدم (رموز)' : 'Monthly/user limit (tokens)'],
                ['globalMonthlyBudgetTokens', ar ? 'ميزانية شهرية عالمية (رموز)' : 'Global monthly budget (tokens)'],
                ['reservedCapacityTokens', ar ? 'سعة محجوزة (رموز)' : 'Reserved capacity (tokens)'],
                ['minUserAllocationTokens', ar ? 'أدنى تخصيص/مستخدم' : 'Min per-user allocation'],
                ['maxRequestTokens', ar ? 'حد الطلب الأقصى' : 'Max request tokens'],
                ['requestsPerMinute', ar ? 'طلبات/دقيقة' : 'Requests/minute'],
                ['maxConcurrentPerUser', ar ? 'طلبات متزامنة/مستخدم' : 'Concurrent/user'],
                ['allocationPeriodDays', ar ? 'فترة النشاط (أيام)' : 'Active-user period (days)'],
              ].map(([key,label]) => (
                <label key={key} style={{ display:'grid', gap:4 }}>
                  <span className="muted">{label}</span>
                  <input type="number" min={0} value={Number((gwConfigDraft as any)[key] ?? 0)} onChange={(e) => setGwConfigDraft((p: any) => ({ ...(p||{}), [key]: Number(e.target.value) }))} />
                </label>
              ))}
            </div>
            <div className="row-wrap" style={{ marginTop: 10 }}>
              <button type="button" className="btn" onClick={() => void saveGatewayConfig()} disabled={gwSaving || gwBusy || !isOwner}>{gwSaving ? (ar ? 'جارٍ الحفظ...' : 'Saving…') : (ar ? 'حفظ إعدادات الخادم' : 'Save server config')}</button>
              <span className="muted">{ar ? 'يُطبّق على الطلبات الجديدة بعد الحفظ. القيم رموز/طلبات وليست مبالغ مالية.' : 'Applies to new requests after save. Values are tokens/requests, not currency.'}</span>
            </div>
          </div>
        )}
      </div>

      <div className="owner-stat-grid">
        <article className="owner-stat-card owner-stat-violet"><div className="owner-stat-top"><span className="owner-stat-icon">♙</span><span className="owner-stat-caption">{ar ? 'إجمالي الحسابات' : 'TOTAL ACCOUNTS'}</span></div><strong>{busy && profiles.length === 0 ? '—' : profiles.length.toLocaleString(locale)}</strong><div className="owner-stat-foot"><span className="owner-stat-trend">↗ {newThisWeek}</span><span>{ar ? 'حساب جديد خلال 7 أيام' : 'new in the last 7 days'}</span></div><div className="owner-stat-decoration">01</div></article>
        <article className="owner-stat-card owner-stat-blue"><div className="owner-stat-top"><span className="owner-stat-icon">◉</span><span className="owner-stat-caption">{ar ? 'حسابات لديها دراسة' : 'STUDYING PROFILES'}</span></div><strong>{activeProfiles.toLocaleString(locale)}</strong><div className="owner-stat-foot"><span>{profiles.length ? Math.round(activeProfiles / profiles.length * 100) : 0}%</span><span>{ar ? 'من إجمالي الحسابات' : 'of all profiles'}</span></div><div className="owner-stat-decoration">02</div></article>
        <article className="owner-stat-card owner-stat-cyan"><div className="owner-stat-top"><span className="owner-stat-icon">◷</span><span className="owner-stat-caption">{ar ? 'وقت الدراسة الأسبوعي' : 'WEEKLY STUDY TIME'}</span></div><strong>{Math.floor(totalMinutes / 60).toLocaleString(locale)}<small>{ar ? ' س' : 'h'}</small> {totalMinutes % 60}<small>{ar ? ' د' : 'm'}</small></strong><div className="owner-stat-foot"><span>{totalMinutes.toLocaleString(locale)} {ar ? 'دقيقة مسجلة' : 'minutes recorded'}</span></div><div className="owner-stat-decoration">03</div></article>
        <article className="owner-stat-card owner-stat-rose"><div className="owner-stat-top"><span className="owner-stat-icon">✧</span><span className="owner-stat-caption">{ar ? 'متوسط الاستمرارية' : 'AVG. STUDY STREAK'}</span></div><strong>{averageStreak}<small> {ar ? 'يوم' : 'days'}</small></strong><div className="owner-stat-foot"><span>{ar ? 'حسب بيانات الملفات الشخصية' : 'Based on profile data'}</span></div><div className="owner-stat-decoration">04</div></article>
      </div>

      <div className="owner-content-grid">
        <article className="owner-panel owner-chart-panel">
          <div className="owner-panel-heading"><div><span className="owner-section-kicker">{ar ? 'نشاط المجتمع' : 'COMMUNITY MOMENTUM'}</span><h3>{ar ? 'أعلى وقت دراسة أسبوعي' : 'Weekly study leaders'}</h3></div><span className="owner-panel-icon">⌁</span></div>
          {topLearners.length === 0 ? <div className="owner-empty-chart"><span>⌁</span><strong>{ar ? 'بانتظار أول جلسة دراسة' : 'Waiting for study activity'}</strong><p>{ar ? 'ستظهر هنا الحسابات التي لديها دقائق دراسة مسجلة.' : 'Profiles with recorded weekly study minutes will appear here.'}</p></div> :
            <div className="owner-leader-list">{topLearners.map((p, i) => <div className="owner-leader-row" key={p.id}><span className="owner-leader-rank">{String(i + 1).padStart(2, '0')}</span><span className="owner-avatar">{initials(p.displayName)}</span><div className="owner-leader-info"><strong>{p.displayName}</strong><div className="owner-leader-track"><span style={{ width: `${Math.max(4, p.weeklyStudyMinutes / maxMinutes * 100)}%` }} /></div></div><strong className="owner-leader-value">{p.weeklyStudyMinutes.toLocaleString(locale)}<small> {ar ? 'د' : 'min'}</small></strong></div>)}</div>}
          <p className="owner-chart-footnote">{ar ? 'يعرض هذا الترتيب دقائق الدراسة الأسبوعية المخزنة في ملفات الحسابات، وليس تتبعاً لحظياً.' : 'Ranked from weekly study minutes stored in account profiles, not real-time tracking.'}</p>
        </article>
        <article className="owner-panel owner-health-panel">
          <div className="owner-panel-heading"><div><span className="owner-section-kicker">{ar ? 'حالة البيانات' : 'DATA SNAPSHOT'}</span><h3>{ar ? 'نظرة على الحسابات' : 'Account snapshot'}</h3></div><span className="owner-panel-icon">◈</span></div>
          <div className="owner-health-ring-wrap"><div className="owner-health-ring" style={{ '--ring-value': `${profiles.length ? activeProfiles / profiles.length * 100 : 0}%` } as CSSProperties}><div><strong>{profiles.length ? Math.round(activeProfiles / profiles.length * 100) : 0}%</strong><span>{ar ? 'لديها دراسة' : 'with study data'}</span></div></div></div>
          <div className="owner-health-legend"><div><span className="owner-legend-dot violet" /><span>{ar ? 'لديها دقائق أو سلسلة دراسة' : 'With study minutes or streak'}</span><strong>{activeProfiles}</strong></div><div><span className="owner-legend-dot muted-dot" /><span>{ar ? 'لا توجد بيانات دراسة مسجلة' : 'No study data recorded'}</span><strong>{Math.max(0, profiles.length - activeProfiles)}</strong></div></div>
        </article>
      </div>

      <article className="owner-panel owner-users-panel">
        <div className="owner-users-heading"><div><span className="owner-section-kicker">{ar ? 'إدارة المجتمع' : 'COMMUNITY DIRECTORY'}</span><h3>{ar ? 'حسابات المستخدمين' : 'Student accounts'}</h3><p>{ar ? 'استعرض بيانات الحسابات ومؤشرات الدراسة.' : 'Browse account profiles and their study indicators.'}</p></div><span className="owner-count-pill">{visibleProfiles.length.toLocaleString(locale)} {ar ? 'حساب' : 'accounts'}</span></div>
        <div className="owner-table-toolbar"><label className="owner-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={ar ? 'ابحث بالاسم أو البريد الإلكتروني...' : 'Search name or email...'} /></label><select className="owner-sort" value={sortMode} onChange={(event) => setSortMode(event.target.value as SortMode)} aria-label={ar ? 'ترتيب الحسابات' : 'Sort accounts'}><option value="recent">{ar ? 'الأحدث تسجيلاً' : 'Recently joined'}</option><option value="minutes">{ar ? 'الأكثر دراسة' : 'Most study time'}</option><option value="streak">{ar ? 'أعلى استمرارية' : 'Longest streak'}</option></select></div>
        {busy && profiles.length === 0 ? <div className="owner-loading"><span /><span /><span /></div> : visibleProfiles.length === 0 ? <div className="owner-empty-table"><span>⌕</span><strong>{ar ? 'ما لقينا حسابات مطابقة' : 'No matching accounts'}</strong><p>{ar ? 'جرّب البحث باسم مختلف.' : 'Try a different name or email.'}</p></div> :
          <div className="owner-table-wrap"><table className="owner-table owner-table-premium"><thead><tr><th>{ar ? 'المستخدم' : 'STUDENT'}</th><th>{ar ? 'تاريخ الانضمام' : 'JOINED'}</th><th>{ar ? 'آخر تحديث للملف' : 'LAST PROFILE UPDATE'}</th><th>{ar ? 'الاستمرارية' : 'STREAK'}</th><th>{ar ? 'الدراسة الأسبوعية' : 'WEEKLY STUDY'}</th><th>{ar ? 'الهدف اليومي' : 'DAILY GOAL'}</th></tr></thead><tbody>{visibleProfiles.map((p) => <tr key={p.id}><td><div className="owner-user-cell"><span className="owner-avatar">{initials(p.displayName)}</span><span><strong>{p.displayName}</strong><small>{p.email || p.id}</small></span></div></td><td>{formatDate(p.createdAt, locale)}</td><td><span className="owner-last-seen">{relativeDate(p.updatedAt, ar)}</span></td><td><span className="owner-streak-chip">✧ {p.studyStreakDays} {ar ? 'يوم' : 'days'}</span></td><td><strong>{p.weeklyStudyMinutes.toLocaleString(locale)} <small>{ar ? 'دقيقة' : 'min'}</small></strong></td><td>{p.dailyGoalMinutes} {ar ? 'د' : 'min'}</td></tr>)}</tbody></table></div>}
      </article>
      <footer className="owner-privacy-note"><span>◇</span><div><strong>{ar ? 'خصوصية الطلاب محفوظة' : 'Student privacy stays protected'}</strong><p>{ar ? 'تعرض هذه اللوحة بيانات الحسابات ومؤشرات الدراسة المجمعة فقط. الملاحظات والكتب والمحادثات الخاصة ومفاتيح الدخول لا تظهر هنا.' : 'This dashboard shows account metadata and study aggregates only. Private notes, books, conversations, and login credentials are not exposed here.'}</p></div><span className="owner-privacy-shield">✓</span></footer>
    </section>
  );
}
