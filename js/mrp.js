// mrp.js — Tahap 7–9: perhitungan kebutuhan bahan (MRP) multi-level + ekspor Excel. Hanya membaca data, tidak mengubah apa pun.
import { S, onChange } from './store.js';
import { $, esc, toast, today } from './ui.js';
import { kindOf, inAsmOf, minOf, onOrderMap, reservedMap, r3, uomOf, KIND_TAG } from './core.js';
import { writeWorkbook, downloadBytes } from './xlsx.js';

const int = (v) => Math.max(0, Math.floor(Number(v) || 0));
const num = (v) => Math.max(0, r3(v));
const minDate = (a, b) => (!a ? b : !b ? a : a < b ? a : b);
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') - n * 86400000).toISOString().slice(0, 10);

// demands: [{ no, qty, due? }]. Hasil: { rows, cyclic }. Satu baris per item: kebutuhan dari semua produk/BOM dijumlahkan.
// Kurang = kebutuhan kotor + stok pengaman (Stok Min) − stok gudang − yang di assembly − yang sudah dipesan (PO).
// Item ber-BOM → Produksi (diledakkan ke bawah); item tanpa BOM → Beli, jumlah pesan dibulatkan ke MOQ lalu kelipatan order.
// Tanggal butuh diteruskan ke bawah (paling awal menang); "pesan sebelum" = tanggal butuh − lead time.
export function mrpRun(demands, boms, parts, onOrder = new Map(), reserved = new Map()) {
  const pm = new Map(parts.map((p) => [String(p.no), p]));
  const bm = new Map(boms.map((b) => [String(b.product_no), b]));
  const gross = new Map(), level = new Map(), indeg = new Map(), due = new Map(), reach = new Set(), rows = [];
  const walk = (no) => {
    if (reach.has(no)) return;
    reach.add(no);
    const b = bm.get(no);
    if (b) for (const l of b.lines) { const c = String(l.no); indeg.set(c, (indeg.get(c) || 0) + 1); walk(c); }
  };
  for (const d of demands) {
    const no = String(d.no);
    gross.set(no, (gross.get(no) || 0) + d.qty);
    due.set(no, minDate(due.get(no) || '', d.due || ''));
    walk(no);
  }
  for (const no of reserved.keys()) walk(String(no)); // bahan SPK Rencana ikut dihitung walau tanpa kebutuhan lain
  const q = [...reach].filter((n) => !indeg.get(n)); // urut level: induk diproses sebelum anak
  while (q.length) {
    const no = q.shift(), b = bm.get(no), p = pm.get(no), lv = level.get(no) || 0, dd = due.get(no) || '';
    const res = reserved.get(no) || 0, g = r3((gross.get(no) || 0) + res), stock = p ? Number(p.qty) || 0 : 0, asm = p && b ? inAsmOf(p) : 0, safety = p ? minOf(p) : 0;
    const oo = b ? 0 : onOrder.get(no) || 0, net = r3(Math.max(0, g + safety - stock - asm - oo));
    const lead = p ? int(p.lead) : 0, moq = p ? num(p.moq) : 0, lot = p ? num(p.lot) : 0;
    let order = net;
    if (!b && net > 0) { if (moq && order < moq) order = moq; if (lot > 0) order = r3(Math.ceil(order / lot - 1e-9) * lot); }
    rows.push({ no, name: p ? p.name : b ? b.product_name : '', spec: p ? p.spec || '' : '', uom: p ? uomOf(p) : 'pcs', kind: p ? kindOf(p) : b ? 'wip' : '', level: lv, gross: g, res, stock, asm, safety, oo, net,
      action: b ? 'produksi' : 'beli', unknown: !p, due: dd, lead, moq, lot, order, by: !b && net > 0 && dd ? addDays(dd, lead) : '' });
    if (b) for (const l of b.lines) {
      const c = String(l.no);
      gross.set(c, r3((gross.get(c) || 0) + net * l.qty));
      level.set(c, Math.max(level.get(c) || 0, lv + 1));
      due.set(c, minDate(due.get(c) || '', dd));
      indeg.set(c, indeg.get(c) - 1);
      if (!indeg.get(c)) q.push(c);
    }
  }
  const done = new Set(rows.map((r) => r.no));
  return { rows, cyclic: [...reach].filter((n) => !done.has(n)) };
}

let demands = []; // disimpan selama aplikasi terbuka

// Ekspor: lembar Pembelian (siap cetak / kirim ke purchasing), Produksi, dan Rincian (semua item).
function exportXlsx(rows) {
  const h = (a) => a.map((v) => ({ v, s: 'h' }));
  const buy = rows.filter((r) => r.action === 'beli' && r.net > 0), mk = rows.filter((r) => r.action === 'produksi' && r.net > 0);
  const info = [['PERMINTAAN PEMBELIAN (hasil MRP)'], ['Tanggal', today()], ['Dibuat oleh', S.user.name],
    ['Kebutuhan', demands.map((d) => `${d.no} × ${d.qty}${d.due ? ' (butuh ' + d.due + ')' : ''}`).join('; ')], []];
  const sheets = [
    { name: 'Pembelian', freeze: info.length + 1, widths: [14, 28, 30, 9, 11, 9, 11, 9, 14, 14, 10, 20, 24], rows: [...info,
      h(['No Item', 'Nama Part', 'Spesifikasi', 'Satuan', 'Kebutuhan', 'Stok', 'Dipesan (PO)', 'Kurang', 'Jumlah dipesan', 'Pesan sebelum', 'Lead (hari)', 'Pemasok', 'Catatan']),
      ...(buy.length ? buy.map((r) => [r.no, r.name, r.spec, r.uom, r.gross, r.stock, r.oo, r.net, r.order, r.by, r.lead || '', '', ''])
        : [['Tidak ada item yang perlu dibeli.']])] },
    { name: 'Produksi', freeze: 1, widths: [14, 28, 10, 11, 9, 12, 16, 14], rows: [
      h(['No Item', 'Nama', 'Jenis', 'Kebutuhan', 'Stok', 'Di assembly', 'Perlu diproduksi', 'Butuh tanggal']),
      ...mk.map((r) => [r.no, r.name, KIND_TAG[r.kind] || 'WIP', r.gross, r.stock, r.asm, r.net, r.due])] },
    { name: 'Rincian', freeze: 1, widths: [7, 14, 28, 9, 10, 10, 11, 9, 11, 11, 10, 9], rows: [
      h(['Level', 'No Item', 'Nama', 'Satuan', 'Jenis', 'Tindakan', 'Kebutuhan', 'Stok', 'Di assembly', 'Dipesan (PO)', 'Stok min', 'Kurang']),
      ...rows.map((r) => [r.level, r.no, r.name, r.uom, KIND_TAG[r.kind] || 'Part', r.action === 'beli' ? 'Beli' : 'Produksi', r.gross, r.stock, r.asm, r.oo, r.safety, r.net])] },
  ];
  downloadBytes(writeWorkbook(sheets), `mrp-${today()}.xlsx`);
}

export function mountMrp(root) {
  root.innerHTML = `<section class="pv"><div class="pv-top"><h2 class="ptitle">Perhitungan MRP</h2>
    <div class="pv-acts" style="justify-content:flex-end"><button class="btn small" id="mexp">Ekspor Excel</button></div></div>
    <div class="pv-body panel" id="mbody"></div></section>`;
  const body = $('#mbody', root), expBtn = $('#mexp', root);
  let last = [];
  expBtn.onclick = () => (last.length ? exportXlsx(last) : toast('Tambahkan kebutuhan dulu.', 'warn'));

  function render() {
    const opts = S.bom.map((b) => `<option value="${esc(b.product_no)}">${esc(b.product_no)} · ${esc(b.product_name)}</option>`).join('');
    const { rows, cyclic } = mrpRun(demands, S.bom, S.parts, onOrderMap(S.po), reservedMap(S.spk, S.bom));
    last = rows;
    const act = rows.filter((r) => r.net > 0), ok = rows.length - act.length;
    const actCell = (r) => (r.action === 'produksi' ? 'Produksi'
      : r.net ? `Beli <b>${r.order}</b>${r.order !== r.net ? ` <span class="muted">(kurang ${r.net})</span>` : ''}${r.by ? `<br><span class="muted" style="${r.by < today() ? 'color:#d33' : ''}">sebelum ${esc(r.by)}${r.by < today() ? ' · terlambat' : ''}</span>` : ''}` : 'Cukup');
    const tr = (r) => `<tr><td>${'— '.repeat(r.level)}<b>${esc(r.no)}</b> <span class="muted">${esc(r.name)} · ${esc(r.uom)}${KIND_TAG[r.kind] ? ' · ' + KIND_TAG[r.kind] : ''}${r.unknown ? ' · belum di daftar Part' : ''}</span></td>
      <td>${r.gross}${r.res ? ` <span class="muted">(${r.res} untuk SPK)</span>` : ''}</td><td>${r.stock}${r.asm ? ` <span class="muted">(+${r.asm} di assembly)</span>` : ''}</td><td>${r.oo || '-'}</td><td>${r.safety || '-'}</td><td><b>${r.net}</b></td><td>${actCell(r)}</td></tr>`;
    body.innerHTML = `<form class="form" id="mf" novalidate style="flex-direction:row;flex-wrap:wrap;align-items:flex-end;gap:8px">
        <label style="flex:2 1 200px;min-width:0">Produk / WIP<select name="no">${opts || '<option value="">(belum ada BOM)</option>'}</select></label>
        <label style="flex:1 1 80px;min-width:0">Jumlah<input name="qty" type="number" min="1" step="1" value="1"></label>
        <label style="flex:1 1 140px;min-width:0">Butuh tanggal (opsional)<input name="due" type="date"></label>
        <button class="btn primary" type="submit">Tambah kebutuhan</button></form>
      ${demands.length ? `<p>${demands.map((d, i) => `<span class="chip">${esc(d.no)} × ${d.qty}${d.due ? ' · ' + esc(d.due) : ''} <a href="#" data-del="${i}" aria-label="Hapus">✕</a></span>`).join(' ')}</p>` : '<p class="muted">Tambahkan produk dan jumlah yang ingin dibuat. Sistem meledakkan BOM sampai level part dan menghitung kekurangannya.</p>'}
      ${cyclic.length ? `<p class="err">BOM melingkar, tidak dihitung: ${esc(cyclic.join(', '))}</p>` : ''}
      ${rows.length ? `<div class="tcount">${act.length} item perlu tindakan · ${ok} sudah tercukupi</div>
      <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="text-align:left"><th>Item</th><th>Kebutuhan</th><th>Stok</th><th>Dipesan</th><th>Stok min</th><th>Kurang</th><th>Tindakan</th></tr></thead>
      <tbody>${(act.length ? act : rows).map(tr).join('')}</tbody></table></div>
      <p class="muted" style="font-size:13px">Item yang sama dari beberapa produk atau BOM digabung menjadi satu baris (kebutuhannya dijumlahkan). Jumlah beli sudah mengikuti MOQ dan kelipatan order di data part.</p>
      ${act.length ? '' : '<p class="muted">Semua kebutuhan tercukupi dari stok. Daftar di atas hanya menampilkan rinciannya.</p>'}` : ''}`;
    $('#mf', body).addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.currentTarget.elements, no = f.no.value, qty = Number(f.qty.value), due = f.due.value;
      if (!no) return toast('Belum ada BOM.', 'warn');
      if (!Number.isInteger(qty) || qty < 1) return toast('Jumlah harus bilangan bulat, minimal 1.', 'warn');
      const cur = demands.find((d) => d.no === no);
      if (cur) { cur.qty += qty; cur.due = minDate(cur.due || '', due); } else demands.push({ no, qty, due });
      render();
    });
    body.querySelectorAll('[data-del]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); demands.splice(Number(a.dataset.del), 1); render(); }));
  }
  const off = onChange(render);
  render();
  return { refresh: render, destroy() { off(); } };
}
