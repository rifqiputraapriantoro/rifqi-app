import { useEffect, useState } from 'react';

export default function App() {
  const [health, setHealth] = useState(null);
  const [notes, setNotes] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const h = await (await fetch('/api/health')).json();
      setHealth(h);
      if (h.db) setNotes(await (await fetch('/api/notes')).json());
    } catch { setError('API unreachable'); }
  };
  useEffect(() => { load(); }, []);

  const add = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    });
    setText('');
    load();
  };
  const remove = async (id) => { await fetch('/api/notes/' + id, { method: 'DELETE' }); load(); };

  return (
    <main>
      <h1>rifqiputra.com</h1>
      <p className="sub">React + Express + MySQL on shared hosting</p>
      {error && <p className="err">{error}</p>}
      {health && (
        <p>
          <span className="badge ok">API ok · Node {health.node}</span>{' '}
          <span className={'badge ' + (health.db ? 'ok' : 'bad')}>
            MySQL {health.db ? 'connected' : 'not connected'}
          </span>
        </p>
      )}
      {health?.db && (
        <>
          <form onSubmit={add}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a note…" maxLength={255} />
            <button>Add</button>
          </form>
          <ul>
            {notes.map((n) => (
              <li key={n.id}>
                <span>{n.text}</span>
                <button className="x" onClick={() => remove(n.id)} aria-label="delete">×</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
