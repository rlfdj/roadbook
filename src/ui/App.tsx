import { Component, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { state, toast, useApp } from '../store/app';
import { makeBackup } from '../store/backup';
import { startReminders, type Reminder } from '../io/reminders';
import { current } from '../track/live';
import { today } from '../engine/dates';
import { Icon, Logo } from './icons';
import { download, Empty, Note } from './kit';
import { useRoute, type Route } from './router';
import { Today } from './screens/Today';
import { Setup } from './screens/Setup';
import { Blocks, Plan, TrainingDays } from './screens/Plan';
import { CheckInView, SessionView } from './screens/Session';
import { LiveScreen, Record } from './screens/Live';
import { ActivityEdit, ActivityView } from './screens/Log';
import { DailyActivity, Progress } from './screens/Progress';
import { Learn, Safety } from './screens/Learn';
import { RaceScreen } from './screens/Race';
import { Tools } from './screens/Tools';
import { About, DataScreen, Gear, MoreMenu, SettingsScreen, WeatherScreen } from './screens/More';

const TABS: [string, string, string][] = [['', 'Today', 'today'], ['plan', 'Plan', 'plan'], ['progress', 'Progress', 'progress'], ['learn', 'Learn', 'learn'], ['more', 'More', 'more']];
const OWNER: Record<string, string> = { session: 'plan', 'activity-log': 'progress', 'activity-edit': 'progress', race: 'more', gear: 'more', tools: 'more', data: 'more', settings: 'more', about: 'more', safety: 'learn', activity: 'more', weather: '', checkin: '', record: '' };
class Boundary extends Component<{ k: string; children: ComponentChildren }, { e?: Error; k?: string }> {
  static getDerivedStateFromError(e: Error) { return { e }; } componentDidUpdate(p: { k: string }) { if (p.k !== this.props.k && this.state.e) this.setState({ e: undefined }); }
  render() { if (!this.state.e) return this.props.children; return <main class="main" style={{ paddingTop: 'calc(var(--safeT) + 24px)' }}><section class="sheet"><Empty title="This screen stopped working" text="Your data is safe. Go back to Today, or reload. If it keeps happening, make a backup first."><div class="rowx wrap"><button class="btn" onClick={() => { location.hash = '/'; this.setState({ e: undefined }); }}>Go to Today</button><button class="btn sec" onClick={() => location.reload()}>Reload</button><button class="btn sec" onClick={async () => download(`roadbook-backup-${today()}.json`, JSON.stringify(await makeBackup()), 'application/json')}>Make a backup</button></div></Empty><p class="tiny dim" style={{ padding: '0 16px' }}>{String(this.state.e.message)}</p></section></main>; }
}
function Screen({ r }: { r: Route }) {
  switch (r.path[0] ?? '') {
    case '': return <Today />; case 'plan': return r.path[1] === 'blocks' ? <Blocks /> : r.path[1] === 'days' ? <TrainingDays /> : <Plan key={r.q.get('d') ?? ''} r={r} />; case 'session': return <SessionView key={r.path[1]} id={r.path[1]} />; case 'checkin': return <CheckInView then={r.q.get('then') ?? undefined} />; case 'live': return <LiveScreen key={r.path.join('/')} r={r} />; case 'record': return <Record />;
    case 'progress': return <Progress r={r} />; case 'activity': return <DailyActivity />; case 'activity-log': return r.path[1] === 'new' ? <ActivityEdit key={r.raw} r={r} /> : <ActivityView key={r.path[1]} r={r} />; case 'activity-edit': return <ActivityEdit key={r.path[1]} r={r} />; case 'learn': return <Learn key={r.raw} r={r} />; case 'safety': return <Safety key={r.raw} r={r} />; case 'race': return <RaceScreen key={r.raw} r={r} />; case 'tools': return <Tools key={r.raw} r={r} />; case 'gear': return <Gear />; case 'weather': return <WeatherScreen />; case 'data': return <DataScreen r={r} />; case 'settings': return <SettingsScreen r={r} />; case 'about': return <About />; case 'more': return <MoreMenu />; case 'reassess': return <Setup again />;
    default: return <main class="main"><Empty title="There is nothing at this address" text="Check the link, or start from Today."><a class="btn" href="#/">Go to Today</a></Empty></main>;
  }
}
export function App() {
  const s = useApp(); const r = useRoute(); const [upd, setUpd] = useState<ServiceWorker>(); const [rem, setRem] = useState<Reminder>(); const top = r.path[0] ?? ''; const tab = OWNER[top] ?? top; const full = top === 'live' || top === 'reassess';
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'); const f = () => { const d = s.settings.theme === 'dark' || (s.settings.theme === 'system' && m.matches); document.documentElement.dataset.theme = d ? 'dark' : 'light'; document.querySelector('meta[name=theme-color]')?.setAttribute('content', d ? '#101513' : '#E9EDEA'); }; f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [s.settings.theme]);
  useEffect(() => { const f = (e: Event) => setUpd((e as CustomEvent).detail); addEventListener('rb-update', f); return () => removeEventListener('rb-update', f); }, []); useEffect(() => { if (!s.profile) return; const i = startReminders(setRem); return () => clearInterval(i); }, [!!s.profile]);
  if (!s.ready) return <div class="app" aria-busy="true" />; if (s.error) return <main class="main" style={{ padding: 24 }}><h1>Storage is not available</h1><p class="mt">{s.error}</p><p class="mt dim">Roadbook keeps everything on this device, so it needs website storage. Leave private browsing, or allow cookies and website data for this page, then reload.</p><button class="btn mt2" onClick={() => location.reload()}>Reload</button></main>;
  if (!s.profile || !s.plan) return top === 'data' && r.path[1] === 'restore' ? <><DataScreen r={r} /><Toast /></> : <><Setup /><Toast /></>;
  return <div class={`app ${full ? 'immersive' : ''}`}><nav class="tabs" aria-label="Main"><div class="brand"><Logo />Roadbook</div>{TABS.map(([p, l, i]) => <a href={`#/${p}`} aria-current={tab === p ? 'page' : undefined}><Icon n={i} />{l}</a>)}<div class="sub">{[['record', 'Start or record'], ['activity-log/new', 'Enter a workout'], ['data/import', 'Import'], ['race', 'Races'], ['tools', 'Calculators']].map(([p, l]) => <a href={`#/${p}`}>{l}</a>)}</div></nav>
    <div class="grow">{!full && (upd || rem) && <div style={{ padding: 'calc(var(--safeT) + 8px) 12px 0', maxWidth: 1080 }}>{upd && !current && <Note icon="redo" title="A new version is ready"><button class="btn sm mt" onClick={() => { upd.postMessage('skipWaiting'); }}>Reload to update</button> <button class="txt small" onClick={() => setUpd(undefined)}>Later</button></Note>}{rem && <Note icon="info" title={rem.title}><p>{rem.text}</p><div class="rowx mt"><a class="btn sm" href={rem.href} onClick={() => setRem(undefined)}>Open</a><button class="txt small" onClick={() => setRem(undefined)}>Dismiss</button></div></Note>}</div>}<Boundary k={r.raw}><Screen r={r} /></Boundary></div><Toast /></div>;
}
function Toast() { const s = useApp(); const t = s.toast; return <div aria-live="polite" role="status">{t && <div class={`toast ${t.bad ? 'isbad' : ''}`}><span class="grow">{t.text}</span>{t.undo && <button onClick={() => { t.undo!(); state.toast = undefined; toast('Undone'); }}>Undo</button>}</div>}</div>; }
