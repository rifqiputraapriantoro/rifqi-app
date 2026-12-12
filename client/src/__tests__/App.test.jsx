import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import App from '../App.jsx';

const json = (body, status = 200) => Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });

beforeEach(() => { globalThis.fetch = vi.fn(); });
afterEach(() => cleanup());

describe('App', () => {
  it('shows MySQL not connected and hides the form when db is false', async () => {
    fetch.mockImplementation(() => json({ ok: true, node: 'v22', db: false }));
    render(<App />);
    expect(await screen.findByText(/MySQL not connected/)).toBeTruthy();
    expect(screen.queryByPlaceholderText(/note/i)).toBeNull();
  });

  it('lists notes and adds a new one', async () => {
    let notes = [{ id: 1, text: 'first' }];
    fetch.mockImplementation((url, opts = {}) => {
      if (url === '/api/health') return json({ ok: true, node: 'v22', db: true });
      if (url === '/api/notes' && opts.method === 'POST') {
        notes = [{ id: 2, text: JSON.parse(opts.body).text }, ...notes];
        return json({}, 201);
      }
      return json(notes);
    });
    render(<App />);
    expect(await screen.findByText('first')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText(/note/i), { target: { value: 'second' } });
    fireEvent.click(screen.getByText('Add'));
    expect(await screen.findByText('second')).toBeTruthy();
  });

  it('deletes a note', async () => {
    let notes = [{ id: 1, text: 'gone' }];
    fetch.mockImplementation((url, opts = {}) => {
      if (url === '/api/health') return json({ ok: true, node: 'v22', db: true });
      if (opts.method === 'DELETE') { notes = []; return json({}, 204); }
      return json(notes);
    });
    render(<App />);
    fireEvent.click(await screen.findByLabelText('delete'));
    await waitFor(() => expect(screen.queryByText('gone')).toBeNull());
  });

  it('shows an error when the API is unreachable', async () => {
    fetch.mockRejectedValue(new Error('down'));
    render(<App />);
    expect(await screen.findByText(/API unreachable/)).toBeTruthy();
  });
});
