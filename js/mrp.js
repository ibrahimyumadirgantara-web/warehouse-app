// mrp.js — Tahap 7: perhitungan kebutuhan bahan (MRP) multi-level. Hanya membaca data, tidak mengubah apa pun.
import { S, onChange } from './store.js';
import { $, esc, toast } from './ui.js';
import { kindOf, inAsmOf, minOf, onOrderMap, KIND_TAG } from './core.js';

// demands: [{ no, qty }]. Hasil: { rows, cyclic }.
// Per item: kebutuhan kotor + stok pengaman (Stok Min) − stok gudang − yang di assembly − yang sudah dipesan (PO) = kurang.
// Item yang punya BOM → perlu diproduksi, lalu diledakkan ke bawah; item tanpa BOM → perlu dibeli.
export function mrpRun(demands, boms, parts, onOrder = new Map()) {
  const pm = new Map(parts.map((p) => [String(p.no), p]));
  const bm = new Map(boms.map((b) => [String(b.product_no), b]));
  const gross = new Map(), level = new Map(), indeg = new Map(), reach = new Set(), rows = [];
  const walk = (no) => {
    if (reach.has(no)) return;
    reach.add(no);
    const b = bm.get(no);
    if (b) for (const l of b.lines) { const c = String(l.no); indeg.set(c, (indeg.get(c) || 0) + 1); walk(c); }
  };
  for (const d of demands) { const no = String(d.no); gross.set(no, (gross.get(no) || 0) + d.qty); walk(no); }
  const q = [...reach].filter((n) => !indeg.get(n)); // urut level: induk diproses sebelum anak
  while (q.length) {
    const no = q.shift(), b = bm.get(no), p = pm.get(no), lv = level.get(no) || 0;
    const g = gross.get(no) || 0, stock = p ? Number(p.qty) || 0 : 0, asm = p && b ? inAsmOf(p) : 0, safety = p ? minOf(p) : 0;
    const oo = b ? 0 : onOrder.get(no) || 0, net = Math.max(0, g + safety - stock - asm - oo);
    rows.push({ no, name: p ? p.name : b ? b.product_name : '', kind: p ? kindOf(p) : b ? 'wip' : '', level: lv, gross: g, stock, asm, safety, oo, net, action: b ? 'produksi' : 'beli', unknown: !p });
    if (b) for (const l of b.lines) {
      const c = String(l.no);
      gross.set(c, (gross.get(c) || 0) + net * l.qty);
      level.set(c, Math.max(level.get(c) || 0, lv + 1));
      indeg.set(c, indeg.get(c) - 1);
      if (!indeg.get(c)) q.push(c);
    }
  }
  const done = new Set(rows.map((r) => r.no));
  return { rows, cyclic: [...reach].filter((n) => !done.has(n)) };
}

let demands = []; // disimpan selama aplikasi terbuka

export function mountMrp(root) {
  root.innerHTML = `<section class="pv"><div class="pv-top"><h2 class="ptitle">Perhitungan MRP</h2></div>
    <div class="pv-body panel" id="mbody"></div></section>`;
  const body = $('#mbody', root);

  function render() {
    const opts = S.bom.map((b) => `<option value="${esc(b.product_no)}">${esc(b.product_no)} · ${esc(b.product_name)}</option>`).join('');
    const { rows, cyclic } = mrpRun(demands, S.bom, S.parts, onOrderMap(S.po));
    const act = rows.filter((r) => r.net > 0), ok = rows.length - act.length;
    const tr = (r) => `<tr><td>${'— '.repeat(r.level)}<b>${esc(r.no)}</b> <span class="muted">${esc(r.name)}${KIND_TAG[r.kind] ? ' · ' + KIND_TAG[r.kind] : ''}${r.unknown ? ' · belum di daftar Part' : ''}</span></td>
      <td>${r.gross}</td><td>${r.stock}${r.asm ? ` <span class="muted">(+${r.asm} di assembly)</span>` : ''}</td><td>${r.oo || '-'}</td><td>${r.safety || '-'}</td><td><b>${r.net}</b></td><td>${r.action === 'produksi' ? 'Produksi' : 'Beli'}</td></tr>`;
    body.innerHTML = `<form class="form" id="mf" novalidate style="flex-direction:row;flex-wrap:wrap;align-items:flex-end;gap:8px">
        <label style="flex:2 1 220px">Produk / WIP<select name="no">${opts || '<option value="">(belum ada BOM)</option>'}</select></label>
        <label style="flex:1 1 90px">Jumlah<input name="qty" type="number" min="1" step="1" value="1"></label>
        <button class="btn primary" type="submit">Tambah kebutuhan</button></form>
      ${demands.length ? `<p>${demands.map((d, i) => `<span class="chip">${esc(d.no)} × ${d.qty} <a href="#" data-del="${i}" aria-label="Hapus">✕</a></span>`).join(' ')}</p>` : '<p class="muted">Tambahkan produk dan jumlah yang ingin dibuat. Sistem meledakkan BOM sampai level part dan menghitung kekurangannya.</p>'}
      ${cyclic.length ? `<p class="err">BOM melingkar, tidak dihitung: ${esc(cyclic.join(', '))}</p>` : ''}
      ${rows.length ? `<div class="tcount">${act.length} item perlu tindakan · ${ok} sudah tercukupi</div>
      <div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr style="text-align:left"><th>Item</th><th>Kebutuhan</th><th>Stok</th><th>Dipesan</th><th>Stok min</th><th>Kurang</th><th>Tindakan</th></tr></thead>
      <tbody>${(act.length ? act : rows).map(tr).join('')}</tbody></table></div>
      ${act.length ? '' : '<p class="muted">Semua kebutuhan tercukupi dari stok. Daftar di atas hanya menampilkan rinciannya.</p>'}` : ''}`;
    $('#mf', body).addEventListener('submit', (e) => {
      e.preventDefault();
      const no = e.currentTarget.elements.no.value, qty = Number(e.currentTarget.elements.qty.value);
      if (!no) return toast('Belum ada BOM.', 'warn');
      if (!Number.isInteger(qty) || qty < 1) return toast('Jumlah harus bilangan bulat, minimal 1.', 'warn');
      const cur = demands.find((d) => d.no === no);
      if (cur) cur.qty += qty; else demands.push({ no, qty });
      render();
    });
    body.querySelectorAll('[data-del]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); demands.splice(Number(a.dataset.del), 1); render(); }));
  }
  const off = onChange(render);
  render();
  return { refresh: render, destroy() { off(); } };
}
