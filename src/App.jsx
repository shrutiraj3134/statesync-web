import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity, ArrowDownToLine, ArrowRight, Check, CheckCircle2, ChevronDown,
  Cloud, CloudOff, Command, Copy, FileText, History, Laptop, LayoutDashboard,
  LockKeyhole, Menu, MoreHorizontal, PanelLeft, RefreshCw, RotateCcw,
  Save, Search, Settings2, ShieldCheck, Smartphone, Sparkles, Wifi, WifiOff,
  X, Zap, Clock3, GitCompareArrows, AlertTriangle
} from 'lucide-react';

const SESSION_KEY = 'statesync-demo-session-v1';
const DEVICE_KEY = 'statesync-device-id';
const now = () => new Date().toISOString();
const seedState = () => ({
  document: {
    title: 'Q4 Product Research',
    content: `Executive summary\\n\\nThe fourth-quarter review highlights three opportunities to improve activation and reduce friction in the onboarding journey. Early user interviews point to a clear pattern: people want to reach their first meaningful result faster, without learning a new workflow.\\n\\nKey findings\\n\\n1. Guided setup reduces uncertainty during the first session.\\n2. Returning users need a reliable way to resume unfinished work.\\n3. Lightweight progress indicators make complex tasks feel manageable.\\n\\nNext steps\\n\\nValidate the onboarding hypothesis with a small cohort, review the activation funnel, and prepare a prioritised experiment plan for the next sprint.`,
    updatedAt: now()
  },
  workflowStep: 3,
  selectedSection: 'Key findings',
  scrollY: 0,
  calculation: '18.4% → 23.1% (+4.7 pp)',
  completedActions: ['Research brief created', 'Interview notes reviewed'],
  deviceId: 'Laptop A',
  baseVersion: 0,
  version: 0,
  updatedAt: now()
});

function getDeviceId() {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = `Device ${Math.floor(100 + Math.random() * 900)}`;
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}
function readLocal() {
  try {
    const value = localStorage.getItem(SESSION_KEY);
    return value ? JSON.parse(value) : null;
  } catch { return null; }
}
function fmtTime(value) {
  if (!value) return 'Not yet';
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
function ago(value) {
  if (!value) return 'No sync yet';
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 10) return 'Just now';
  if (seconds < 60) return `${seconds}s ago`;
  return `${Math.floor(seconds / 60)}m ago`;
}

export default function App() {
  const [deviceId] = useState(getDeviceId);
  const [state, setState] = useState(() => readLocal() || seedState());
  const [online, setOnline] = useState(navigator.onLine);
  const [syncStatus, setSyncStatus] = useState('saved');
  const [lastSynced, setLastSynced] = useState(null);
  const [serverVersion, setServerVersion] = useState(0);
  const [history, setHistory] = useState([]);
  const [toast, setToast] = useState('');
  const [showRecovery, setShowRecovery] = useState(false);
  const [showConflict, setShowConflict] = useState(false);
  const [serverConflict, setServerConflict] = useState(null);
  const [activeNav, setActiveNav] = useState('workspace');
  const [showSettings, setShowSettings] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showDeviceMenu, setShowDeviceMenu] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [lastEdit, setLastEdit] = useState(Date.now());
  const editorRef = useRef(null);
  const scrollRef = useRef(null);
  const stateRef = useRef(state);
  useEffect(() => { stateRef.current = state; }, [state]);
  const syncTimer = useRef(null);
  const sessionId = 'q4-product-research-demo';

  const notify = useCallback((message) => {
    setToast(message);
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => setToast(''), 2800);
  }, []);

  useEffect(() => {
    const up = () => { setOnline(true); notify('Connection restored · checking for updates'); };
    const down = () => { setOnline(false); setSyncStatus('pending'); notify('You are offline · edits are saved on this device'); };
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, [notify]);

  useEffect(() => {
    const local = { ...state, deviceId, localSavedAt: now() };
    localStorage.setItem(SESSION_KEY, JSON.stringify(local));
  }, [state, deviceId]);

  const pushHistory = useCallback((entry) => {
    setHistory(prev => [{ id: `${Date.now()}-${Math.random()}`, ...entry }, ...prev].slice(0, 8));
  }, []);

  const syncNow = useCallback(async (currentState = stateRef.current, silent = false) => {
    if (!navigator.onLine) {
      setSyncStatus('pending');
      return false;
    }
    setSyncStatus('syncing');
    try {
      const payload = {
        ...currentState,
        deviceId,
        baseVersion: currentState.baseVersion ?? serverVersion,
        document: { ...currentState.document, updatedAt: now() }
      };
      const response = await fetch(`/api/state/${sessionId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (response.status === 409) {
        setServerConflict(data);
        setShowConflict(true);
        setSyncStatus('conflict');
        pushHistory({ title: 'Sync conflict detected', detail: 'A newer server version needs your review', time: now(), type: 'warning' });
        return false;
      }
      if (!response.ok) throw new Error(data.error || 'Sync failed');
      const saved = data.state;
      setServerVersion(saved.version);
      setLastSynced(saved.updatedAt);
      setSyncStatus('saved');
      setState(prev => ({ ...prev, baseVersion: saved.version, version: saved.version, updatedAt: saved.updatedAt }));
      if (!silent) {
        pushHistory({ title: 'Workspace synced', detail: `Version ${saved.version} saved to server`, time: saved.updatedAt, type: 'success' });
        notify('All changes synced');
      }
      return true;
    } catch (error) {
      setSyncStatus('pending');
      if (!silent) notify('Sync unavailable · your local copy is safe');
      return false;
    }
  }, [deviceId, notify, pushHistory, serverVersion, sessionId]);

  useEffect(() => {
    // Debounced autosync; the local copy is written immediately by the effect above.
    window.clearTimeout(syncTimer.current);
    if (syncStatus === 'conflict') return;
    syncTimer.current = window.setTimeout(() => {
      if (navigator.onLine) syncNow(state, true);
      else setSyncStatus('pending');
    }, 1200);
    return () => window.clearTimeout(syncTimer.current);
  }, [state.document.title, state.document.content, state.workflowStep, state.selectedSection, state.calculation, state.completedActions, syncNow, online]);

  useEffect(() => {
    fetch(`/api/state/${sessionId}`)
      .then(r => r.ok ? r.json() : null)
      .then(server => {
        if (!server) return;
        setServerVersion(server.version || 0);
        setLastSynced(server.updatedAt);
        // First visit: hydrate from server if local state has no server version.
        const local = readLocal();
        if (!local || (!local.version && server.version > 0)) {
          setState({ ...server, deviceId });
          setSyncStatus('saved');
          notify('Previous workspace restored from server');
        }
      }).catch(() => {});
  }, []); // intentionally run once on startup

  const updateState = (patch) => {
    setState(prev => ({ ...prev, ...patch, deviceId, localSavedAt: now() }));
    setLastEdit(Date.now());
    setSyncStatus(navigator.onLine ? 'syncing' : 'pending');
  };
  const updateDocument = (patch) => {
    setState(prev => ({ ...prev, document: { ...prev.document, ...patch, updatedAt: now() }, deviceId, localSavedAt: now() }));
    setLastEdit(Date.now());
    setSyncStatus(navigator.onLine ? 'syncing' : 'pending');
  };

  const startFresh = () => {
    const fresh = { ...seedState(), deviceId, baseVersion: serverVersion };
    setState(fresh);
    setSyncStatus('syncing');
    pushHistory({ title: 'Workspace reset', detail: 'Started a fresh demo session', time: now(), type: 'info' });
    notify('Fresh workspace created');
  };
  const simulateCrash = () => {
    const local = readLocal();
    if (local) setState(local);
    setShowRecovery(true);
    pushHistory({ title: 'Recovery test completed', detail: 'Restored the last local snapshot', time: now(), type: 'success' });
    notify('Workspace recovered from local snapshot');
  };
  const simulateRemoteEdit = () => {
    // Demo conflict: save a competing server-side version using the next expected version.
    const next = {
      ...state,
      document: { ...state.document, content: state.document.content + '\\n\\n[Concurrent edit from Tablet B] New feedback arrived while this workspace was offline.' },
      deviceId: 'Tablet B',
      baseVersion: serverVersion,
      updatedAt: now()
    };
    fetch(`/api/state/${sessionId}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next)
    }).then(async response => {
      const data = await response.json();
      if (response.ok) {
        setServerVersion(data.state.version);
        setServerConflict({ current: data.state, attempted: state, message: 'A newer version was saved from Tablet B.' });
        setShowConflict(true);
        setSyncStatus('conflict');
        pushHistory({ title: 'Concurrent edit detected', detail: 'Tablet B saved a newer version', time: now(), type: 'warning' });
      } else {
        notify('Could not simulate remote edit. Sync your workspace first.');
      }
    }).catch(() => notify('API is not reachable'));
  };
  const resolveConflict = (choice) => {
    const current = serverConflict?.current;
    if (choice === 'remote' && current) {
      setState({ ...current, deviceId, baseVersion: current.version, version: current.version });
      setServerVersion(current.version);
      setSyncStatus('saved');
      setShowConflict(false);
      setServerConflict(null);
      pushHistory({ title: 'Remote version restored', detail: 'Accepted the latest server version', time: now(), type: 'success' });
      notify('Latest version restored');
      return;
    }
    // Keep local version and append remote content if it is not already present.
    const remoteContent = current?.document?.content || '';
    const localContent = state.document.content;
    const mergedContent = remoteContent && !localContent.includes('[Concurrent edit from Tablet B]')
      ? `${localContent}\\n\\n--- Merged update from Tablet B ---\\n${remoteContent.slice(remoteContent.indexOf('[Concurrent edit from Tablet B]'))}`
      : localContent;
    const merged = { ...state, document: { ...state.document, content: mergedContent }, baseVersion: current?.version || serverVersion, deviceId };
    setState(merged);
    setSyncStatus('syncing');
    setShowConflict(false);
    setServerConflict(null);
    pushHistory({ title: 'Versions merged', detail: 'Kept local work and included remote changes', time: now(), type: 'success' });
    notify('Merged changes ready to sync');
    window.setTimeout(() => syncNow(merged), 250);
  };

  const workflow = [
    { title: 'Research brief', sub: 'Define the problem' },
    { title: 'Collect evidence', sub: 'Gather the signals' },
    { title: 'Key findings', sub: 'Connect the insights' },
    { title: 'Action plan', sub: 'Turn insight into action' },
    { title: 'Share report', sub: 'Review and publish' }
  ];
  const completed = state.workflowStep - 1;
  const syncLabel = syncStatus === 'saved' ? 'All changes saved' : syncStatus === 'syncing' ? 'Syncing changes…' : syncStatus === 'conflict' ? 'Conflict needs review' : 'Saved locally · waiting to sync';
  const syncIcon = syncStatus === 'saved' ? <CheckCircle2 size={15}/> : syncStatus === 'syncing' ? <RefreshCw size={15} className="spin"/> : syncStatus === 'conflict' ? <AlertTriangle size={15}/> : <CloudOff size={15}/>;

  const handleStep = (index) => {
    updateState({ workflowStep: index + 1, selectedSection: workflow[index].title });
    pushHistory({ title: `Moved to ${workflow[index].title}`, detail: `Workflow step ${index + 1} of ${workflow.length}`, time: now(), type: 'info' });
  };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><RefreshCw size={20}/></div><div><b>statesync</b><span>WORKSPACE RECOVERY</span></div></div>
        <div className="workspace-switch"><div className="workspace-icon"><LayoutDashboard size={16}/></div><div><b>Research workspace</b><small>Personal space</small></div><ChevronDown size={15}/></div>
        <div className="nav-label">WORKSPACE</div>
        <button className={`nav-item ${activeNav === 'workspace' ? 'active' : ''}`} onClick={() => setActiveNav('workspace')}><FileText size={17}/> My workspace <span className="nav-dot"/></button>
        <button className={`nav-item ${activeNav === 'history' ? 'active' : ''}`} onClick={() => {setActiveNav('history'); setShowRecovery(true);}}><History size={17}/> Recovery history</button>
        <button className={`nav-item ${activeNav === 'devices' ? 'active' : ''}`} onClick={() => {setActiveNav('devices'); setShowDeviceMenu(true);}}><Laptop size={17}/> Connected devices <span className="count-pill">2</span></button>
        <div className="nav-label second">TOOLS</div>
        <button className="nav-item" onClick={() => setShowSettings(true)}><Settings2 size={17}/> Preferences</button>
        <div className="sidebar-bottom">
          <div className="storage-card">
            <div className="storage-icon"><ShieldCheck size={17}/></div>
            <div><b>Your work is protected</b><p>Local snapshots keep your latest edits safe while offline.</p></div>
          </div>
          <div className="profile"><div className="avatar">SR</div><div className="profile-meta"><b>Workspace owner</b><small>Personal account</small></div><MoreHorizontal size={18}/></div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><b>{state.document.title}</b><span className="draft-tag">DRAFT</span></div>
          <div className="top-actions">
            <button className="icon-button search-btn" title="Search" onClick={() => setSearchOpen(!searchOpen)}><Search size={17}/></button>
            <div className={`connection-pill ${online ? 'online' : 'offline'}`}>{online ? <Wifi size={14}/> : <WifiOff size={14}/>}<span>{online ? 'Online' : 'Offline mode'}</span></div>
            <button className="avatar small-avatar" onClick={() => setShowDeviceMenu(!showDeviceMenu)} title="Device options">{deviceId.slice(-2)}</button>
          </div>
        </header>

        {searchOpen && <div className="search-pop"><Search size={16}/><input autoFocus placeholder="Search this workspace…" onChange={e => { if (e.target.value) notify('Search is limited to the current document in this MVP'); }}/><button onClick={() => setSearchOpen(false)}><X size={15}/></button></div>}

        <section className="welcome-row">
          <div><div className="eyebrow"><span className="eyebrow-dot"/> YOUR WORKSPACE IS READY</div><h1>Pick up where <em>you left off.</em></h1><p>Your context is saved, synced, and ready whenever you are.</p></div>
          <button className="secondary-button" onClick={simulateCrash}><RotateCcw size={15}/> Test recovery</button>
        </section>

        <section className="status-grid">
          <div className="status-card"><div className="status-card-top"><span>SYNC STATUS</span><div className={`status-icon ${syncStatus}`} >{syncIcon}</div></div><div className="status-value">{syncStatus === 'saved' ? 'Up to date' : syncStatus === 'syncing' ? 'Syncing…' : syncStatus === 'conflict' ? 'Review needed' : 'On this device'}</div><div className="status-foot"><span className={syncStatus === 'saved' ? 'green-text' : 'muted-text'}>{syncLabel}</span></div></div>
          <div className="status-card"><div className="status-card-top"><span>LAST SYNC</span><div className="status-icon neutral"><Clock3 size={15}/></div></div><div className="status-value">{lastSynced ? fmtTime(lastSynced) : 'Not yet'}</div><div className="status-foot"><span className="muted-text">{lastSynced ? ago(lastSynced) : 'Waiting for first sync'}</span></div></div>
          <div className="status-card"><div className="status-card-top"><span>WORKFLOW PROGRESS</span><div className="status-icon purple"><Activity size={15}/></div></div><div className="status-value">{Math.round((state.workflowStep / workflow.length) * 100)}% <span className="small-value">complete</span></div><div className="mini-progress"><span style={{width: `${(state.workflowStep / workflow.length) * 100}%`}}/></div></div>
          <div className="status-card"><div className="status-card-top"><span>ACTIVE SNAPSHOT</span><div className="status-icon blue"><LockKeyhole size={15}/></div></div><div className="status-value">v{state.version || serverVersion || 1}.0</div><div className="status-foot"><span className="muted-text">Local + server copy</span><span className="snapshot-dot"/></div></div>
        </section>

        <section className="content-grid">
          <div className="editor-card">
            <div className="card-heading"><div className="heading-icon"><FileText size={17}/></div><div className="heading-title"><h2>Continue your work</h2><p>Your document and workflow are restored</p></div><button className="more-button" onClick={() => setShowSettings(true)}><MoreHorizontal size={20}/></button></div>
            <div className="document-title-row"><div><div className="doc-kicker">RESEARCH REPORT <span>·</span> UPDATED {fmtTime(state.document.updatedAt)}</div><input className="doc-title-input" value={state.document.title} onChange={e => updateDocument({title: e.target.value})} aria-label="Document title"/></div><div className="doc-actions"><button className="icon-button" title="Restore last local snapshot" onClick={simulateCrash}><History size={16}/></button><button className="icon-button" title="Sync now" onClick={() => syncNow(state)}><RefreshCw size={16}/></button></div></div>
            <div className="editor-toolbar"><span className="tool-select">Paragraph <ChevronDown size={13}/></span><span className="toolbar-divider"/><button className="tool-btn bold-tool" onClick={() => editorRef.current?.focus()}>B</button><button className="tool-btn italic-tool" onClick={() => editorRef.current?.focus()}>I</button><button className="tool-btn underline-tool" onClick={() => editorRef.current?.focus()}>U</button><span className="toolbar-divider"/><button className="tool-btn" onClick={() => updateState({selectedSection: 'Key findings'})}>≡</button><button className="tool-btn" onClick={() => notify('Link controls are available in the full editor version')}>↗</button><div className="toolbar-spacer"/><span className="word-count">{state.document.content.trim().split(/\s+/).filter(Boolean).length} words</span></div>
            <textarea ref={editorRef} className="document-editor" value={state.document.content} onChange={e => updateDocument({content: e.target.value})} aria-label="Report editor" spellCheck="false"/>
            <div className="editor-footer"><div className="save-indicator">{syncStatus === 'saved' ? <Check size={14}/> : syncStatus === 'conflict' ? <AlertTriangle size={14}/> : <RefreshCw size={13} className="spin"/>}<span>{syncStatus === 'saved' ? 'Saved automatically' : syncStatus === 'conflict' ? 'Resolve version conflict' : 'Saving changes…'}</span></div><span className="footer-separator"/><span className="footer-meta">Last edit {Math.max(0, Math.floor((Date.now() - lastEdit)/60000)) === 0 ? 'just now' : `${Math.floor((Date.now() - lastEdit)/60000)}m ago`}</span><div className="toolbar-spacer"/><span className="local-badge"><LockKeyhole size={12}/> Local backup on</span></div>
          </div>

          <aside className="right-column">
            <div className="workflow-card">
              <div className="side-card-heading"><div><h3>Workflow progress</h3><p>Step {state.workflowStep} of {workflow.length}</p></div><span className="progress-percent">{Math.round((state.workflowStep / workflow.length) * 100)}%</span></div>
              <div className="workflow-line">
                {workflow.map((step, i) => {
                  const isDone = i < state.workflowStep - 1;
                  const isCurrent = i === state.workflowStep - 1;
                  return <button key={step.title} className={`workflow-step ${isCurrent ? 'current' : ''} ${isDone ? 'done' : ''}`} onClick={() => handleStep(i)}>
                    <span className="step-marker">{isDone ? <Check size={13}/> : i + 1}</span><span className="step-copy"><b>{step.title}</b><small>{step.sub}</small></span>{isCurrent && <span className="now-tag">YOU ARE HERE</span>}
                  </button>
                })}
              </div>
              <button className="continue-button" onClick={() => handleStep(Math.min(workflow.length - 1, state.workflowStep))}>{state.workflowStep === workflow.length ? 'Workflow complete' : 'Continue workflow'} <ArrowRight size={16}/></button>
            </div>

            <div className="context-card">
              <div className="side-card-heading"><div><h3>Recovered context</h3><p>What StateSync remembers</p></div><div className="context-shield"><ShieldCheck size={17}/></div></div>
              <div className="context-row"><span className="context-icon"><PanelLeft size={15}/></span><div><b>Selected section</b><small>{state.selectedSection}</small></div><CheckCircle2 size={15} className="context-check"/></div>
              <div className="context-row"><span className="context-icon"><Zap size={15}/></span><div><b>Temporary calculation</b><small>{state.calculation}</small></div><CheckCircle2 size={15} className="context-check"/></div>
              <div className="context-row"><span className="context-icon"><CheckCircle2 size={15}/></span><div><b>Completed actions</b><small>{state.completedActions?.length || 0} actions recorded</small></div><CheckCircle2 size={15} className="context-check"/></div>
              <button className="text-button" onClick={() => setShowRecovery(true)}>View recovery details <ArrowRight size={14}/></button>
            </div>
          </aside>
        </section>

        <section className="bottom-grid">
          <div className="activity-card">
            <div className="bottom-heading"><div><h3>Recent activity</h3><p>A transparent trail of your workspace changes</p></div><button className="text-button" onClick={() => setShowRecovery(true)}>View history <ArrowRight size={14}/></button></div>
            <div className="activity-list">
              {(history.length ? history.slice(0,3) : [
                {title:'Workspace ready to resume', detail:'Document, workflow and context loaded', time:state.updatedAt, type:'success'},
                {title:'Local backup available', detail:'A copy is stored in this browser', time:state.localSavedAt || now(), type:'info'},
                {title:'Cross-device sync enabled', detail:'Changes sync when a connection is available', time:lastSynced, type:'info'}
              ]).map(item => <div className="activity-item" key={item.id || item.title}><span className={`activity-marker ${item.type}`}>{item.type === 'warning' ? <AlertTriangle size={13}/> : item.type === 'success' ? <Check size={13}/> : <Activity size={13}/>}</span><div className="activity-copy"><b>{item.title}</b><small>{item.detail}</small></div><time>{fmtTime(item.time)}</time></div>)}
            </div>
          </div>
          <div className="device-card">
            <div className="bottom-heading"><div><h3>Your devices</h3><p>Resume from another screen</p></div><button className="more-button" onClick={() => setShowDeviceMenu(!showDeviceMenu)}><MoreHorizontal size={19}/></button></div>
            <div className="device-row"><div className="device-icon"><Laptop size={18}/></div><div className="device-copy"><b>This browser <span className="this-device">THIS DEVICE</span></b><small>{deviceId} · Active now</small></div><span className="device-status active-status">Active</span></div>
            <div className="device-row"><div className="device-icon tablet"><Smartphone size={18}/></div><div className="device-copy"><b>Tablet B</b><small>Demo device · Last seen recently</small></div><span className="device-status">Available</span></div>
            <button className="text-button device-action" onClick={() => {setShowDeviceMenu(true); notify('Use this same session in a second browser to test recovery.')}}>Manage devices <ArrowRight size={14}/></button>
          </div>
        </section>

        <footer className="page-footer"><span>© 2026 StateSync</span><span className="footer-bullet">·</span><span>Built for uninterrupted work</span><div className="toolbar-spacer"/><span className="footer-live"><span/> {online ? 'Systems operational' : 'Offline · local mode active'}</span><button onClick={() => setShowSettings(true)}>Preferences</button></footer>
      </main>

      {showRecovery && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowRecovery(false)}><div className="modal recovery-modal">
        <div className="modal-head"><div className="modal-icon green-modal"><History size={19}/></div><div><h2>Recovery centre</h2><p>Your workspace state and recent snapshots</p></div><button className="icon-button" onClick={() => setShowRecovery(false)}><X size={18}/></button></div>
        <div className="recovery-success"><CheckCircle2 size={20}/><div><b>Local snapshot is available</b><p>Your latest browser copy can be restored even when you're offline.</p></div></div>
        <div className="recovery-stats"><div><small>Workflow step</small><b>{state.workflowStep} / 5</b></div><div><small>Document words</small><b>{state.document.content.trim().split(/\s+/).filter(Boolean).length}</b></div><div><small>Server version</small><b>{serverVersion || 'Not synced'}</b></div></div>
        <div className="snapshot-row"><div className="snapshot-file"><FileText size={18}/></div><div className="snapshot-info"><b>{state.document.title}</b><small>Browser snapshot · {fmtTime(state.localSavedAt || state.updatedAt)}</small></div><span className="snapshot-state">Available</span></div>
        <div className="modal-section-title">RECENT EVENTS</div>
        {(history.length ? history : [{title:'Workspace loaded',detail:'Saved context was restored',time:now(),type:'success'}]).slice(0,5).map(item => <div className="history-row" key={item.id || item.title}><span className={`history-dot ${item.type}`}/><div><b>{item.title}</b><small>{item.detail}</small></div><time>{fmtTime(item.time)}</time></div>)}
        <div className="modal-actions"><button className="secondary-button" onClick={() => {setShowRecovery(false); startFresh();}}>Start fresh</button><button className="primary-button" onClick={() => {simulateCrash(); setShowRecovery(false);}}>Restore this snapshot <ArrowDownToLine size={15}/></button></div>
      </div></div>}

      {showConflict && <div className="modal-backdrop"><div className="modal conflict-modal">
        <div className="modal-head"><div className="modal-icon amber-modal"><GitCompareArrows size={19}/></div><div><h2>Two versions need your attention</h2><p>StateSync detected a newer version from another device.</p></div><button className="icon-button" onClick={() => setShowConflict(false)}><X size={18}/></button></div>
        <div className="conflict-warning"><AlertTriangle size={17}/><span>We haven't overwritten your local changes. Choose how to continue.</span></div>
        <div className="compare-grid"><div><div className="compare-label">THIS DEVICE <span>LOCAL</span></div><div className="compare-box"><b>{state.document.title}</b><p>{state.document.content.slice(-230)}</p><small>Local edits · pending review</small></div></div><div><div className="compare-label">TABLET B <span>SERVER</span></div><div className="compare-box remote"><b>{serverConflict?.current?.document?.title || state.document.title}</b><p>{(serverConflict?.current?.document?.content || '').slice(-230) || 'A newer server version is available.'}</p><small>Server version {serverConflict?.current?.version || serverVersion}</small></div></div></div>
        <div className="modal-actions"><button className="secondary-button" onClick={() => resolveConflict('remote')}>Use server version</button><button className="primary-button" onClick={() => resolveConflict('merge')}>Merge and keep my work <GitCompareArrows size={15}/></button></div>
        <p className="modal-footnote">StateSync uses version checks to prevent silent overwrites. Review both versions before continuing.</p>
      </div></div>}

      {showSettings && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowSettings(false)}><div className="modal settings-modal">
        <div className="modal-head"><div className="modal-icon"><Settings2 size={19}/></div><div><h2>Workspace preferences</h2><p>Demo controls for testing recovery behaviour</p></div><button className="icon-button" onClick={() => setShowSettings(false)}><X size={18}/></button></div>
        <div className="settings-row"><div><b>Simulate another device edit</b><small>Creates a competing server version to test conflict detection.</small></div><button className="secondary-button compact" onClick={() => {setShowSettings(false); simulateRemoteEdit();}}>Run test</button></div>
        <div className="settings-row"><div><b>Manual sync</b><small>Send your current state to the server now.</small></div><button className="secondary-button compact" onClick={() => syncNow(state)}>Sync now</button></div>
        <div className="settings-row"><div><b>Reset demo workspace</b><small>Start over with the sample research report.</small></div><button className="secondary-button compact" onClick={() => {setShowSettings(false); startFresh();}}>Reset</button></div>
        <div className="settings-note"><ShieldCheck size={16}/><span>This MVP stores the browser snapshot locally and uses an in-memory API store. Restarting the server clears demo server state.</span></div>
      </div></div>}

      {showDeviceMenu && <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setShowDeviceMenu(false)}><div className="modal device-modal">
        <div className="modal-head"><div className="modal-icon"><Laptop size={19}/></div><div><h2>Connected devices</h2><p>Use the same session ID to test cross-browser recovery.</p></div><button className="icon-button" onClick={() => setShowDeviceMenu(false)}><X size={18}/></button></div>
        <div className="device-detail"><div className="device-icon"><Laptop size={18}/></div><div><b>{deviceId}</b><small>Current browser · local snapshot enabled</small></div><span className="device-status active-status">Active</span></div>
        <div className="device-detail"><div className="device-icon tablet"><Smartphone size={18}/></div><div><b>Tablet B (simulated)</b><small>Use another browser profile and open this app</small></div><span className="device-status">Ready</span></div>
        <div className="session-id-box"><small>DEMO SESSION ID</small><code>{sessionId}</code><button className="icon-button" onClick={() => {navigator.clipboard?.writeText(sessionId); notify('Session ID copied');}}><Copy size={15}/></button></div>
        <p className="modal-footnote">For a real multi-user release, add authentication and persistent database storage before sharing the app publicly.</p>
      </div></div>}

      {toast && <div className="toast"><CheckCircle2 size={16}/>{toast}</div>}
    </div>
  );
}