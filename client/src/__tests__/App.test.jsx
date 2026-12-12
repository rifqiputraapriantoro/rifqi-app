import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import App from '../App.jsx';

const json = (body, status = 200) => Promise.resolve({
  ok: status < 400,
  status,
  json: () => Promise.resolve(body),
});

function tapPin(digits) {
  for (const d of digits) fireEvent.click(screen.getByRole('button', { name: d }));
}

beforeEach(() => { globalThis.fetch = vi.fn(); });
afterEach(() => cleanup());

describe('App', () => {
  it('asks to create a PIN on first launch', async () => {
    fetch.mockImplementation((url) => {
      if (url === '/api/auth/status') return json({ db: true, needsSetup: true, authenticated: false });
      return json({});
    });
    render(<App />);
    expect(await screen.findByText('Buat PIN')).toBeTruthy();
  });

  it('logs in with a PIN and shows the home menus', async () => {
    let authenticated = false;
    fetch.mockImplementation((url, opts = {}) => {
      if (url === '/api/auth/status') return json({ db: true, needsSetup: false, authenticated });
      if (url === '/api/auth/login' && opts.method === 'POST') {
        authenticated = true;
        return json({ ok: true });
      }
      return json({});
    });
    render(<App />);
    expect(await screen.findByText('Masukkan PIN')).toBeTruthy();
    tapPin('2468');
    fireEvent.click(screen.getByText('Masuk'));
    expect(await screen.findByText('Hai, Rifqi')).toBeTruthy();
    expect(screen.getByText('Pelajaran')).toBeTruthy();
    expect(screen.getByText('Catatan')).toBeTruthy();
  });

  it('opens nested lesson menus', async () => {
    fetch.mockImplementation((url) => {
      if (url === '/api/auth/status') return json({ db: true, needsSetup: false, authenticated: true });
      return json({});
    });
    render(<App />);
    fireEvent.click(await screen.findByText('Pelajaran'));
    fireEvent.click(await screen.findByText('Kimia'));
    expect(await screen.findByText('Latihan Soal')).toBeTruthy();
    fireEvent.click(screen.getByText('Latihan Soal'));
    expect(await screen.findByText('Segera hadir')).toBeTruthy();
  });

  it('opens the periodic table and a memory trick', async () => {
    fetch.mockImplementation((url) => {
      if (url === '/api/auth/status') return json({ db: true, needsSetup: false, authenticated: true });
      return json({});
    });
    render(<App />);
    fireEvent.click(await screen.findByText('Pelajaran'));
    fireEvent.click(await screen.findByText('Kimia'));
    fireEvent.click(await screen.findByText('Materi'));
    fireEvent.click(await screen.findByRole('button', { name: /Tabel periodik/ }));
    expect(await screen.findByRole('tab', { name: 'Cara hafal' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '1 Hidrogen' }));
    expect(screen.getByText(/Nomor 1/)).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Cara hafal' }));
    expect(await screen.findByText(/Hari libur nanti kita robohkan cadas firaun/)).toBeTruthy();
    expect(screen.getByText(/Beli mangga campur srikaya banyak rasa/)).toBeTruthy();
  });

  it('lists notes and adds a new one', async () => {
    let notes = [{ id: 1, text: 'first' }];
    fetch.mockImplementation((url, opts = {}) => {
      if (url === '/api/auth/status') return json({ db: true, needsSetup: false, authenticated: true });
      if (url === '/api/notes' && opts.method === 'POST') {
        notes = [{ id: 2, text: JSON.parse(opts.body).text }, ...notes];
        return json({}, 201);
      }
      if (url === '/api/notes') return json(notes);
      return json({});
    });
    render(<App />);
    fireEvent.click(await screen.findByText('Catatan'));
    expect(await screen.findByText('first')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/catatan/i), { target: { value: 'second' } });
    fireEvent.click(screen.getByText('Tambah'));
    expect(await screen.findByText('second')).toBeTruthy();
  });

  it('deletes a note', async () => {
    let notes = [{ id: 1, text: 'gone' }];
    fetch.mockImplementation((url, opts = {}) => {
      if (url === '/api/auth/status') return json({ db: true, needsSetup: false, authenticated: true });
      if (opts.method === 'DELETE') { notes = []; return json({}, 204); }
      if (url === '/api/notes') return json(notes);
      return json({});
    });
    render(<App />);
    fireEvent.click(await screen.findByText('Catatan'));
    fireEvent.click(await screen.findByLabelText('hapus'));
    await waitFor(() => expect(screen.queryByText('gone')).toBeNull());
  });

  it('shows an error when the API is unreachable', async () => {
    fetch.mockRejectedValue(new Error('down'));
    render(<App />);
    expect(await screen.findByText(/API unreachable/)).toBeTruthy();
  });

  it('shows a database warning when MySQL is down', async () => {
    fetch.mockImplementation(() => json({ db: false, needsSetup: false, authenticated: false }));
    render(<App />);
    expect(await screen.findByText(/Database belum siap/)).toBeTruthy();
  });
});
