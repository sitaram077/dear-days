import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { firebaseConfigured, firebaseMissing } from './firebase';
import { watchAuth, signInGoogle, signOutUser } from './services/auth';
import { deleteEntry, getEntry, importLegacy, listMonth, saveEntry } from './services/journal';
import { registerSW } from 'virtual:pwa-register';
import './style.css';

const pad = n => String(n).padStart(2, '0');
const dateKey = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const todayKolkata = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const labelDate = key => new Date(`${key}T12:00:00+05:30`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
const initialEntry = date => ({ date, title: '', content: '', mood: '', tags: [], images: [], createdAt: null, exists: false });

function App() {
  const [user, setUser] = useState(null), [authReady, setAuthReady] = useState(!firebaseConfigured), [authError, setAuthError] = useState('');
  const [date, setDate] = useState(todayKolkata()), [entry, setEntry] = useState(initialEntry(todayKolkata()));
  const [dark, setDark] = useState(() => { try { return localStorage.getItem('journal:dark') === '1'; } catch { return false; } });
  const [calendar, setCalendar] = useState(false), [month, setMonth] = useState(() => { const d = new Date(`${todayKolkata()}T12:00:00+05:30`); return { year: d.getFullYear(), month: d.getMonth() }; });
  const [marked, setMarked] = useState(new Set()), [loading, setLoading] = useState(false), [saveStatus, setSaveStatus] = useState('');
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [tagText, setTagText] = useState('');
  const [migrationMessage, setMigrationMessage] = useState('');
  const [installPrompt, setInstallPrompt] = useState(null), [installed, setInstalled] = useState(false);
  const [pwaUpdateReady, setPwaUpdateReady] = useState(false), [offlineShellReady, setOfflineShellReady] = useState(false);
  const saveTimer = useRef(null), pendingSave = useRef(null), loadedRef = useRef(false), updateServiceWorker = useRef(null);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    updateServiceWorker.current = registerSW({ immediate: true, onNeedRefresh: () => setPwaUpdateReady(true), onOfflineReady: () => setOfflineShellReady(true) });
  }, []);

  useEffect(() => {
    const displayMode = window.matchMedia('(display-mode: standalone)');
    const checkInstalled = () => setInstalled(displayMode.matches || navigator.standalone === true);
    const onInstallPrompt = event => { event.preventDefault(); if (!displayMode.matches && navigator.standalone !== true) setInstallPrompt(event); };
    const onAppInstalled = () => { setInstalled(true); setInstallPrompt(null); };
    checkInstalled();
    displayMode.addEventListener?.('change', checkInstalled);
    window.addEventListener('beforeinstallprompt', onInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      displayMode.removeEventListener?.('change', checkInstalled);
      window.removeEventListener('beforeinstallprompt', onInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#35271a' : '#e6d2a3');
  }, [dark]);

  useEffect(() => {
    if (!firebaseConfigured) return;
    return watchAuth(next => { setUser(next); setAuthReady(true); setAuthError(''); }, e => { setAuthError(e.message); setAuthReady(true); });
  }, []);

  const persist = useCallback(async task => {
    const hasContent = task.fields.title.trim() || task.fields.content.trim() || task.fields.mood || task.fields.tags.length || task.fields.images.length;
    setEntry(current => current.date === task.date ? { ...current, exists: true, createdAt: current.createdAt || 'pending' } : current);
    try { await saveEntry(task.uid, task.date, task.fields, task.createdAt); setSaveStatus('Saved'); setMarked(old => { const next = new Set(old); if (hasContent) next.add(task.date); else next.delete(task.date); return next; }); setError(''); }
    catch (e) { setSaveStatus('Not saved'); setError(`Could not save: ${e.message}`); }
  }, []);
  const flushPending = useCallback(async () => {
    if (!pendingSave.current) return;
    const task = pendingSave.current; pendingSave.current = null; clearTimeout(saveTimer.current); await persist(task);
  }, [persist]);
  const loadDate = useCallback(async (nextDate, nextMonth) => {
    setLoading(true);
    await flushPending();
    setDate(nextDate); setCalendar(false); setError(''); setSaveStatus(''); loadedRef.current = false;
    const d = new Date(`${nextDate}T12:00:00+05:30`);
    setMonth(nextMonth || { year: d.getFullYear(), month: d.getMonth() });
    try {
      const doc = await getEntry(user.uid, nextDate);
      setEntry(doc ? { ...initialEntry(nextDate), ...doc, exists: true, tags: doc.tags || [], images: doc.images || [] } : initialEntry(nextDate));
    } catch (e) { setError(`Could not load this page: ${e.message}`); setEntry(initialEntry(nextDate)); }
    finally { loadedRef.current = true; setLoading(false); }
  }, [user, flushPending]);

  useEffect(() => { if (user) loadDate(date); else { setEntry(initialEntry(date)); loadedRef.current = false; } }, [user?.uid]);
  useEffect(() => {
    if (!user) return;
    let live = true;
    listMonth(user.uid, month.year, month.month).then(set => live && setMarked(set)).catch(e => live && setError(`Calendar could not load: ${e.message}`));
    return () => { live = false; };
  }, [user?.uid, month.year, month.month]);

  useEffect(() => {
    if (!user || !loadedRef.current || loading) return;
    const fields = { title: entry.title || '', content: entry.content || '', mood: entry.mood || '', tags: entry.tags || [], images: entry.images || [] };
    const hasData = fields.title.trim() || fields.content.trim() || fields.mood || fields.tags.length || fields.images.length || entry.exists;
    if (!hasData) { setSaveStatus(''); return; }
    setSaveStatus('Saving…'); clearTimeout(saveTimer.current);
    const task = { uid: user.uid, date, fields, createdAt: entry.exists && !entry.createdAt ? 'pending' : entry.createdAt };
    pendingSave.current = task;
    saveTimer.current = setTimeout(() => { if (pendingSave.current === task) pendingSave.current = null; void persist(task); }, 800);
    return () => clearTimeout(saveTimer.current);
  }, [user?.uid, date, entry.title, entry.content, entry.mood, entry.tags, entry.images, entry.exists, loading, persist]);

  useEffect(() => {
    const warn = event => { if (pendingSave.current) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  useEffect(() => {
    if (!user) return;
    const legacy = [];
    try { for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key?.startsWith('journal:') && /^journal:\d{4}-\d{2}-\d{2}$/.test(key)) { const content = localStorage.getItem(key); if (content?.trim()) legacy.push([key.slice(8), content]); } } } catch { return; }
    if (!legacy.length) return;
    let cancelled = false;
    (async () => { let imported = 0; for (const [key, content] of legacy) { try { if (await importLegacy(user.uid, key, content)) imported++; } catch (e) { if (!cancelled) setMigrationMessage(`Some local pages could not be imported: ${e.message}`); return; } } if (!cancelled && imported) { setMigrationMessage(`Imported ${imported} local ${imported === 1 ? 'page' : 'pages'} without replacing cloud entries.`); const d = new Date(`${date}T12:00:00+05:30`); if (d.getFullYear() === month.year && d.getMonth() === month.month) listMonth(user.uid, month.year, month.month).then(setMarked).catch(() => {}); } })();
    return () => { cancelled = true; };
  }, [user?.uid]);

  const update = (key, value) => setEntry(current => ({ ...current, [key]: value }));
  const changeMonth = by => { const d = new Date(month.year, month.month + by, 1); setMonth({ year: d.getFullYear(), month: d.getMonth() }); };
  const cells = useMemo(() => { const lead = (new Date(month.year, month.month, 1).getDay() + 6) % 7; const days = new Date(month.year, month.month + 1, 0).getDate(); return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]; }, [month]);
  const flip = () => { const value = !dark; setDark(value); try { localStorage.setItem('journal:dark', value ? '1' : '0'); } catch {} };
  const installApp = async () => {
    if (!installPrompt || installed) return;
    try { await installPrompt.prompt(); await installPrompt.userChoice; }
    finally { setInstallPrompt(null); }
  };
  const applyPwaUpdate = async () => { await flushPending(); await updateServiceWorker.current?.(true); };
  const addTag = e => { if ((e.key === 'Enter' || e.key === ',') && tagText.trim()) { e.preventDefault(); const next = tagText.trim().replace(/,$/, ''); if (next && !entry.tags.includes(next)) update('tags', [...entry.tags, next]); setTagText(''); } };
  const erase = async () => { if (!window.confirm('Delete this entire day’s entry and its images? This cannot be undone.')) return; setBusy(true); try { clearTimeout(saveTimer.current); pendingSave.current = null; await deleteEntry(user.uid, date); setEntry(initialEntry(date)); setMarked(old => { const next = new Set(old); next.delete(date); return next; }); setSaveStatus(''); setError(''); } catch (e) { setError(`Could not delete: ${e.message}`); } finally { setBusy(false); } };

  const installButton = installPrompt && !installed && <button className="icon-button pwa-install" onClick={installApp}>Install</button>;
  const updateNotice = pwaUpdateReady ? <aside className={`pwa-notice ${dark ? 'dark' : ''}`} role="status"><span>A fresh page is ready.</span><button onClick={() => void applyPwaUpdate()}>Update journal</button><button className="notice-dismiss" onClick={() => setPwaUpdateReady(false)}>Later</button></aside> : offlineShellReady ? <aside className={`pwa-notice ${dark ? 'dark' : ''}`} role="status"><span>Journal shell ready for offline use.</span><button className="notice-dismiss" onClick={() => setOfflineShellReady(false)}>Dismiss</button></aside> : null;
  if (!firebaseConfigured) return <><div className={`setup-screen ${dark ? 'dark' : ''}`}><PaperDecor dark={dark}/><section className="setup-card"><h1>Before the first page…</h1><p>Connect this journal to your Firebase project by copying <code>.env.example</code> to <code>.env.local</code> and filling in the web app settings.</p><p className="muted">Missing: {firebaseMissing.map(k => k.replace('VITE_FIREBASE_', '').toLowerCase().replaceAll('_', ' ')).join(', ')}</p>{installButton}</section></div>{updateNotice}</>;
  if (!authReady) return <><div className={`setup-screen ${dark ? 'dark' : ''}`}><PaperDecor dark={dark}/><p className="auth-message">Opening your journal…</p>{installButton}</div>{updateNotice}</>;
  if (!user) return <><div className={`setup-screen ${dark ? 'dark' : ''}`}><PaperDecor dark={dark}/><section className="setup-card"><div className="auth-mark">✦</div><h1>My Journal</h1><p>A private place for the days you want to remember.</p><button className="ink-button" onClick={() => signInGoogle().catch(e => setAuthError(e.message))}>Continue with Google</button>{authError && <p className="error">{authError}</p>}<p className="muted">Your pages are private to your account.</p>{installButton}</section></div>{updateNotice}</>;

  return <><main className={`journal ${dark ? 'dark' : ''}`}><PaperDecor dark={dark}/><header className="toolbar"><span className="signed-in">{user.displayName || user.email}</span><div className="tools">{installButton}<button className="icon-button" aria-label="Open calendar" aria-expanded={calendar} onClick={() => setCalendar(!calendar)}><CalendarIcon/></button><button className="icon-button theme-button" onClick={flip}>{dark ? 'Light' : 'Dark'}</button><button className="icon-button signout" onClick={async () => { try { await flushPending(); await signOutUser(); } catch (e) { setAuthError(e.message); } }}>Sign out</button></div></header>
    {calendar && <section className="calendar" aria-label="Calendar"><div className="calendar-head"><button aria-label="Previous month" onClick={() => changeMonth(-1)}>‹</button><span>{new Date(month.year, month.month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span><button aria-label="Next month" onClick={() => changeMonth(1)}>›</button></div><div className="calendar-grid weekdays">{'MTWTFSS'.split('').map((d, i) => <span key={i}>{d}</span>)}</div><div className="calendar-grid">{cells.map((day, i) => day ? <button key={i} aria-label={dateKey(month.year, month.month, day)} className={`${date === dateKey(month.year, month.month, day) ? 'selected' : ''} ${marked.has(dateKey(month.year, month.month, day)) ? 'has-entry' : ''}`} onClick={() => loadDate(dateKey(month.year, month.month, day))}>{day}</button> : <span key={i}/>)}</div></section>}
    <h1 className="date-heading">{labelDate(date)}</h1><section className="editor">
      {loading ? <div className="loading">Turning to that page…</div> : <><div className="entry-meta"><input aria-label="Entry title" placeholder="A title for today…" value={entry.title} onChange={e => update('title', e.target.value)}/><input aria-label="Mood" placeholder="Mood" value={entry.mood} onChange={e => update('mood', e.target.value)}/></div>
      <div className="tag-row">{entry.tags.map(tag => <button key={tag} className="tag" onClick={() => update('tags', entry.tags.filter(t => t !== tag))} aria-label={`Remove tag ${tag}`}>{tag} ×</button>)}<input aria-label="Add a tag" placeholder="Add tag, press Enter" value={tagText} onChange={e => setTagText(e.target.value)} onKeyDown={addTag}/></div>
      <textarea aria-label="Journal entry" placeholder="Here begins today’s log…" value={entry.content} onChange={e => update('content', e.target.value)}/>
      {entry.images.length > 0 && <div className="images">{entry.images.map(image => <figure className="image-unavailable" key={image.path || image.name}><span>Image sync unavailable</span><small>{image.name || 'Journal image'}</small></figure>)}</div>}
      <div className="editor-actions"><button type="button" disabled title="Image synchronization is unavailable on this Spark setup">Add image</button><span className="image-note">Cloud image sync isn’t configured.</span><button className="delete-button" onClick={erase} disabled={busy || !(entry.title || entry.content || entry.mood || entry.tags.length || entry.images.length)}>Tear out page</button></div></>}
    </section><footer className="status" role="status">{busy ? 'Working…' : saveStatus}{error && <span className="error">{error}</span>}{migrationMessage && <span>{migrationMessage}</span>}</footer>
  </main>{updateNotice}</>;
}

function PaperDecor({ dark }) { return <><svg className="grain" aria-hidden="true"><filter id="grain-filter"><feTurbulence type="fractalNoise" baseFrequency=".012 .018" numOctaves="5" seed="7"/><feColorMatrix values="0 0 0 0 .42 0 0 0 0 .25 0 0 0 0 .08 0 0 0 2.2 -.8"/></filter><rect width="100%" height="100%" filter="url(#grain-filter)"/></svg><div className="burn" aria-hidden="true"/><div className="border" aria-hidden="true"/><div className="margin-line" aria-hidden="true"/></>; }
function CalendarIcon() { return <svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10H21M8 3V7M16 3V7M7 14H9M11 14H13M15 14H17M7 17H9M11 17H13"/></svg>; }

createRoot(document.getElementById('root')).render(<App/>);
