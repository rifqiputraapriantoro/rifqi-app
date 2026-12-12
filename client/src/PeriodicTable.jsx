import { useState } from 'react';
import { categories, cellsFor, elements, hafalan } from './periodic.js';

function ElementButton({ el, selected, onPick }) {
  return (
    <button
      type="button"
      className={'el cat-' + el.cat + (selected ? ' on' : '')}
      aria-label={el.z + ' ' + el.name}
      aria-pressed={selected}
      onClick={() => onPick(el)}
    >
      <small>{el.z}</small>
      <b>{el.sym}</b>
    </button>
  );
}

function Grid({ period, selected, onPick }) {
  return cellsFor(period).map((cell, index) => {
    if (!cell) return <span key={period + '-' + index} className="el empty" />;
    if (cell.marker) {
      return (
        <a key={cell.marker} className="el marker" href={'#' + cell.marker}>
          {cell.label}
        </a>
      );
    }
    return (
      <ElementButton
        key={cell.z}
        el={cell}
        selected={selected && selected.z === cell.z}
        onPick={onPick}
      />
    );
  });
}

function TableView({ selected, onPick }) {
  return (
    <>
      {selected && (
        <div className="el-detail">
          <b>{selected.sym}</b>
          <div>
            <strong>{selected.name}</strong>
            <small>
              Nomor {selected.z} · massa {selected.mass} · {categories[selected.cat]}
            </small>
          </div>
        </div>
      )}
      <div className="ptable-scroll">
        <div className="ptable" role="grid" aria-label="Tabel periodik">
          {[1, 2, 3, 4, 5, 6, 7].map((period) => (
            <Grid key={period} period={period} selected={selected} onPick={onPick} />
          ))}
        </div>
        <p id="lantanida" className="row-label">Lantanida</p>
        <div className="ptable fblock">
          <Grid period={8} selected={selected} onPick={onPick} />
        </div>
        <p id="aktinida" className="row-label">Aktinida</p>
        <div className="ptable fblock">
          <Grid period={9} selected={selected} onPick={onPick} />
        </div>
      </div>
      <p className="fine">Geser ke samping. Ketuk unsur untuk lihat namanya.</p>
    </>
  );
}

function MemoryView() {
  return (
    <>
      <ol className="steps">
        <li>Ucapkan kalimatnya. Satu kata sama dengan satu lambang unsur.</li>
        <li>Hafal ke bawah dulu: golongan 1A sampai 8A. Jangan hafal 118 sekaligus.</li>
        <li>Ke kanan: periode 2 dan 3. Baris = jumlah kulit. Angka golongan A = elektron valensi.</li>
      </ol>
      {hafalan.map((item) => (
        <article key={item.title} className="hafal">
          <h2>{item.title}</h2>
          <p>{item.sentence}</p>
          <div className="chips">
            {item.words.map(([word, sym, name]) => (
              <span key={sym + word} className="chip">{word} = {sym} {name}</span>
            ))}
          </div>
        </article>
      ))}
    </>
  );
}

export default function PeriodicTable() {
  const [tab, setTab] = useState('table');
  const [selected, setSelected] = useState(elements[0]);

  return (
    <div className="periodic">
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'table'} className={tab === 'table' ? 'on' : ''} onClick={() => setTab('table')}>
          Tabel
        </button>
        <button type="button" role="tab" aria-selected={tab === 'memory'} className={tab === 'memory' ? 'on' : ''} onClick={() => setTab('memory')}>
          Cara hafal
        </button>
      </div>
      {tab === 'table' ? <TableView selected={selected} onPick={setSelected} /> : <MemoryView />}
    </div>
  );
}
