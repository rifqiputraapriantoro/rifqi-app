import { useEffect, useMemo, useState } from 'react';
import { findMenu, menus } from './menu.js';
import PeriodicTable from './PeriodicTable.jsx';

const api = (url, opts) => fetch(url, { credentials: 'same-origin', ...opts });

function PinDots({ length, filled }) {
  return (
    <div className="dots" aria-hidden="true">
      {Array.from({ length }, (_, i) => (
        <span key={i} className={i < filled ? 'dot on' : 'dot'} />
      ))}
    </div>
  );
}

function PinPad({ value, onChange, disabled }) {
  const press = (digit) => {
    if (disabled || value.length >= 6) return;
    onChange(value + digit);
  };
  return (
    <div className="pad">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((key) => (
        key === '' ? <span key="blank" /> : (
          <button
            key={key}
            type="button"
            className="key"
            disabled={disabled}
            onClick={() => (key === '⌫' ? onChange(value.slice(0, -1)) : press(key))}
            aria-label={key === '⌫' ? 'hapus' : key}
          >
            {key}
          </button>
        )
      ))}
    </div>
  );
}

function PinScreen({ mode, onDone }) {
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [step, setStep] = useState('enter');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const current = mode === 'setup' && step === 'confirm' ? confirm : pin;

  const submit = async (nextPin, nextConfirm) => {
    setBusy(true);
    setError('');
    try {
      const url = mode === 'setup' ? '/api/auth/setup' : '/api/auth/login';
      const body = mode === 'setup' ? { pin: nextPin, confirm: nextConfirm } : { pin: nextPin };
      const res = await api(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error === 'Wrong PIN' ? 'PIN salah, coba lagi.' : 'PIN belum bisa dipakai.');
        setPin('');
        setConfirm('');
        setStep('enter');
        return;
      }
      onDone();
    } catch {
      setError('Tidak bisa terhubung ke server.');
    } finally {
      setBusy(false);
    }
  };

  const go = () => {
    if (current.length < 4) return;
    if (mode === 'setup' && step === 'enter') {
      setStep('confirm');
      return;
    }
    if (mode === 'setup') submit(pin, confirm);
    else submit(pin);
  };

  return (
    <section className="screen pin-screen">
      <p className="eyebrow">Aplikasi pribadi</p>
      <h1>{mode === 'setup' ? (step === 'enter' ? 'Buat PIN' : 'Ulangi PIN') : 'Masukkan PIN'}</h1>
      <p className="lead">
        {mode === 'setup'
          ? 'PIN 4 sampai 6 angka. Dipakai setiap kali membuka aplikasi.'
          : 'Halo, Rifqi. Ketuk angka untuk masuk.'}
      </p>
      <PinDots length={6} filled={current.length} />
      {error && <p className="err">{error}</p>}
      <PinPad
        value={current}
        disabled={busy}
        onChange={(next) => {
          setError('');
          if (mode === 'setup' && step === 'confirm') setConfirm(next);
          else setPin(next);
        }}
      />
      <button className="primary" type="button" disabled={busy || current.length < 4} onClick={go}>
        {mode === 'setup' && step === 'enter' ? 'Lanjut' : mode === 'setup' ? 'Simpan PIN' : 'Masuk'}
      </button>
    </section>
  );
}

function MenuCard({ item, onOpen }) {
  return (
    <button type="button" className={'card tone-' + item.tone} onClick={() => onOpen(item)}>
      <span className="emoji">{item.emoji}</span>
      <span className="card-copy">
        <strong>{item.title}</strong>
        <small>{item.hint}</small>
      </span>
      <span className="chevron">›</span>
    </button>
  );
}

function NotesScreen() {
  const [notes, setNotes] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const res = await api('/api/notes');
      if (!res.ok) throw new Error('notes');
      setNotes(await res.json());
    } catch {
      setError('Catatan belum bisa dimuat.');
    }
  };
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    await api('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    setText('');
    load();
  };
  const remove = async (id) => {
    await api('/api/notes/' + id, { method: 'DELETE' });
    load();
  };

  return (
    <>
      <form className="note-form" onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Tulis catatan…" maxLength={255} />
        <button type="submit">Tambah</button>
      </form>
      {error && <p className="err">{error}</p>}
      {notes.length === 0 && !error && <p className="empty">Belum ada catatan.</p>}
      <ul className="notes">
        {notes.map((n) => (
          <li key={n.id}>
            <span>{n.text}</span>
            <button className="x" type="button" onClick={() => remove(n.id)} aria-label="hapus">×</button>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function App() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [path, setPath] = useState([]);

  const loadStatus = async () => {
    try {
      const res = await api('/api/auth/status');
      setStatus(await res.json());
      setError('');
    } catch {
      setError('API unreachable');
    }
  };
  useEffect(() => { loadStatus(); }, []);

  const current = useMemo(() => findMenu(path), [path]);
  const items = path.length === 0 ? menus : (current && current.children) || [];

  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' });
    setPath([]);
    loadStatus();
  };

  if (error) {
    return (
      <main className="app">
        <section className="screen">
          <h1>Tidak terhubung</h1>
          <p className="err">{error}</p>
        </section>
      </main>
    );
  }

  if (!status) {
    return (
      <main className="app">
        <section className="screen"><p className="lead">Memuat…</p></section>
      </main>
    );
  }

  if (!status.db) {
    return (
      <main className="app">
        <section className="screen">
          <h1>Database belum siap</h1>
          <p className="lead">Nyalakan MySQL dulu, lalu muat ulang halaman ini.</p>
        </section>
      </main>
    );
  }

  if (status.needsSetup || !status.authenticated) {
    return (
      <main className="app">
        <PinScreen mode={status.needsSetup ? 'setup' : 'login'} onDone={loadStatus} />
      </main>
    );
  }

  const title = path.length === 0 ? 'Hai, Rifqi' : current.title;
  const showNotes = current && current.id === 'catatan';
  const showTable = current && current.screen === 'periodic';
  const showSoon = current && current.soon;

  return (
    <main className="app">
      <header className="top">
        {path.length > 0 ? (
          <button type="button" className="ghost" onClick={() => setPath(path.slice(0, -1))}>Kembali</button>
        ) : (
          <span className="eyebrow">Menu utama</span>
        )}
        <button type="button" className="ghost" onClick={logout}>Keluar</button>
      </header>
      <section className="screen">
        <h1>{title}</h1>
        <p className="lead">
          {path.length === 0 ? 'Pilih menu di bawah.' : showSoon ? 'Fitur ini sedang disiapkan.' : current.hint}
        </p>
        {showNotes ? <NotesScreen /> : showTable ? <PeriodicTable /> : showSoon ? (
          <div className="soon">
            <span>{current.emoji}</span>
            <p>Segera hadir</p>
          </div>
        ) : (
          <div className="cards">
            {items.map((item) => (
              <MenuCard key={item.id} item={item} onOpen={(next) => setPath([...path, next.id])} />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
