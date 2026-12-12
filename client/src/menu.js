export const menus = [
  {
    id: 'pelajaran',
    title: 'Pelajaran',
    hint: 'Kimia, Matematika, dan lainnya',
    emoji: '📚',
    tone: 'violet',
    children: [
      {
        id: 'kimia',
        title: 'Kimia',
        hint: 'Latihan dan simulasi rumus',
        emoji: '🧪',
        tone: 'mint',
        children: [
          { id: 'latihan', title: 'Latihan Soal', hint: 'Segera hadir', emoji: '📝', tone: 'sun', soon: true },
          { id: 'simulasi', title: 'Simulasi rumus', hint: 'Perhitungan kimia', emoji: '⚗️', tone: 'coral', soon: true },
        ],
      },
      { id: 'matematika', title: 'Matematika', hint: 'Segera hadir', emoji: '📐', tone: 'sky', soon: true },
    ],
  },
  {
    id: 'catatan',
    title: 'Catatan',
    hint: 'Tulis ide dan PR',
    emoji: '🗒️',
    tone: 'peach',
  },
];

export function findMenu(path, nodes = menus) {
  let current = nodes;
  let found = null;
  for (const id of path) {
    found = current.find((item) => item.id === id) || null;
    if (!found) return null;
    current = found.children || [];
  }
  return found;
}
