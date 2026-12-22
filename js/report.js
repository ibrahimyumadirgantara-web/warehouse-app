// report.js — riwayat aksi per user (dibaca dari data/history-YYYY-MM.json di GitHub).
import { S } from './store.js';
import { reasonDir, reasonOf, REASON_SHORT, histEnds, histStatus, KIND_TAG } from './core.js';
import * as sync from './sync.js';
import { writeWorkbook, downloadBytes } from './xlsx.js';
import { $, esc, icon, toast } from './ui.js';

export const LABEL = {
  asm_return: ['Terima assembly', 'in'], stock_in: ['Stok masuk', 'in'], stock_out: ['Stok keluar', 'out'], part_add: ['Part baru', 'chg'], part_edit: ['Ubah part', 'chg'],
  part_delete: ['Hapus part', 'out'], import_parts: ['Impor part', 'chg'], bom_import: ['Impor BOM', 'chg'], bom_delete: ['Hapus BOM', 'out'],
  rack_add: ['Rak baru', 'chg'], rack_move: ['Geser rak', 'chg'], rack_edit: ['Ubah rak', 'chg'], rack_delete: ['Hapus rak', 'out'],
  bom_use: ['Produksi', 'out'], asm_send: ['Kirim assembly', 'chg'], bom_edit: ['Ubah BOM', 'chg'], bom_draft: ['Draf revisi BOM', 'chg'], bom_draft_discard: ['Buang draf BOM', 'chg'], po_add: ['PO baru', 'chg'], spk_add: ['SPK baru', 'chg'], spk_cancel: ['Batal SPK', 'chg'], asm_scrap: ['Scrap assembly', 'out'], po_close: ['Tutup PO', 'chg'], opname_adjust: ['Opname: selisih', 'chg'], opname_done: ['Opname selesai', 'chg'],
  user_add: ['User baru', 'chg'], user_edit: ['Ubah user', 'chg'], user_password: ['Ganti password', 'chg'], user_reset: ['Reset password', 'chg'],
};
const STATUS_OPTS = [['', 'Semua status'], ['in:pembelian', 'Masuk · Pembelian'], ['in:assembly', 'Masuk · Dari assembly'], ['out:assembly', 'Keluar · Ke assembly'],
  ['out:customer', 'Keluar · Ke customer'], ['in:lain', 'Masuk · Lainnya'], ['out:lain', 'Keluar · Lainnya'], ['none', 'Tanpa status (data lama)']];
// Label status sebuah entri riwayat, mis. "Masuk · Pembelian".
export const statusText = (h) => { const d = reasonDir(h), r = reasonOf(h); return d && r ? `${d === 'in' ? 'Masuk' : 'Keluar'} · ${REASON_SHORT[d][r]}` : ''; };
const statusMatch = (h, f) => !f || (f === 'none' ? (h.action === 'stock_in' || h.action === 'stock_out') && !reasonOf(h) : `${reasonDir(h)}:${reasonOf(h)}` === f);
const GROUPS = [['', 'Semua aksi'], ['stock', 'Stok masuk/keluar'], ['part', 'Part & impor'], ['bom', 'BOM'], ['opname', 'Opname'], ['rack', 'Rak'], ['user', 'User']];
const inGroup = (a, g) => !g || (g === 'stock' ? a.startsWith('stock_') || a === 'asm_return' : g === 'part' ? a.startsWith('part_') || a === 'import_parts' : a.startsWith(g + '_'));
const monthNow = () => new Date().toISOString().slice(0, 7);
const fmt = (ts) => new Date(ts).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
const userName = (u) => (S.users.find((x) => x.username === u) || {}).name || u;
// Nama aksi. Untuk pemakaian BOM, tampilkan nama produknya (data lama: diambil dari catatan "N × Nama (NO)").
const actLabel = (h) => {
  if (h.action !== 'bom_use') return (LABEL[h.action] || [h.action])[0];
  if (h.product) return h.product;
  const m = /^\d+ × (.+) \([^)]*\)$/.exec(h.note || '');
  return m ? m[1] : 'Produksi';
};
const isQty = (a) => a === 'stock_in' || a === 'stock_out' || a === 'asm_return' || a === 'bom_use' || a === 'opname_adjust';
// Teks asal → tujuan dan status inventory (selalu diturunkan, jadi entri lama ikut terbaca).
const movePath = (h) => { const e = histEnds(h); return e.from || e.to ? `${e.from || '–'} → ${e.to || '–'}` : ''; };
const invText = (h) => h.status || histStatus(h) || '';
const change = (h) => (isQty(h.action) ? `${h.delta > 0 ? '+' : ''}${h.delta}` : h.note || '');

export function mountReport(root) {
  let month = monthNow(), months = [], data = { items: [], error: '', offline: false }, f = { user: '', group: '', status: '', q: '' }, loading = false, alive = true;
  root.innerHTML = `<section class="pv"><div class="pv-top">
      <select id="rmonth" aria-label="Bulan"></select>
      <select id="ruser" aria-label="Filter user"></select>
      <select id="rgroup" aria-label="Filter jenis aksi">${GROUPS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
      <select id="rstatus" aria-label="Filter status masuk/keluar">${STATUS_OPTS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
      <div class="filter"><input id="rq" type="search" placeholder="Cari no item / nama / catatan…" autocomplete="off" aria-label="Cari riwayat"></div>
      <button class="btn small" id="rexp">${icon('download')}Ekspor</button></div>
    <div class="pv-body panel" id="rbody"></div></section>`;
  const body = $('#rbody', root);

  function fillMonths() {
    const set = new Set([...months, monthNow(), month]);
    const list = [...set].sort().reverse();
    const sel = $('#rmonth', root);
    sel.innerHTML = list.map((m) => `<option value="${m}"${m === month ? ' selected' : ''}>${new Date(m + '-15').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</option>`).join('');
  }
  function fillUsers() {
    const names = new Set([...S.users.map((u) => u.username), ...data.items.map((h) => h.by)]);
    $('#ruser', root).innerHTML = '<option value="">Semua user</option>' + [...names].sort().map((u) => `<option value="${esc(u)}"${u === f.user ? ' selected' : ''}>${esc(userName(u))}</option>`).join('');
  }

  const filtered = () => {
    const q = f.q.toLowerCase();
    return data.items.filter((h) => (!f.user || h.by === f.user) && inGroup(h.action, f.group) && statusMatch(h, f.status) &&
      (!q || `${statusText(h)} ${h.no || ''} ${h.name || ''} ${h.note || ''} ${h.product || ''} ${h.loc || ''} ${userName(h.by)}`.toLowerCase().includes(q)))
      .sort((a, b) => (a.ts < b.ts ? 1 : -1));
  };

  function render() {
    if (loading) { body.innerHTML = '<div class="empty"><span>Memuat riwayat…</span></div>'; return; }
    const list = filtered();
    const inn = list.filter((h) => h.action === 'stock_in' || h.action === 'asm_return').reduce((s, h) => s + h.delta, 0);
    const out = list.filter((h) => h.action === 'stock_out' || h.action === 'bom_use').reduce((s, h) => s - h.delta, 0);
    const notice = data.error ? `<div class="notice">${data.offline ? 'Offline — menampilkan data tersimpan terakhir.' : esc(data.error)}</div>` : '';
    if (!list.length) { body.innerHTML = `${notice}<div class="empty"><b>Tidak ada aksi</b><span>${data.items.length ? 'Tidak ada yang cocok dengan filter.' : 'Belum ada aksi tercatat pada bulan ini.'}</span></div>`; return; }
    body.innerHTML = `${notice}<div class="tcount" aria-live="polite">${list.length} aksi · <span class="okc">masuk ${inn}</span> · <span class="badc">keluar ${out}</span></div>
      <div class="tbl"><div class="hrow thead"><span>Waktu / User</span><span>Aksi</span><span>Part / Objek</span><span class="r">Perubahan</span><span class="r hide-m">Stok akhir</span></div>` +
      list.slice(0, 500).map((h) => {
        const lab = actLabel(h), kind = (LABEL[h.action] || [0, 'chg'])[1];
        const noteLine = isQty(h.action) && h.note ? `<span class="hnote">${esc(h.note)}</span>` : '';
        return `<div class="hrow"><span class="hwho"><b>${fmt(h.ts)}</b><span class="muted">${esc(userName(h.by))}</span></span>
          <span><span class="act ${kind}">${esc(lab)}</span>${statusText(h) ? `<span class="hstat">${esc(statusText(h))}</span>` : ''}</span>
          <span class="hitem">${h.kind ? `<span class="ktag ${h.kind}">${KIND_TAG[h.kind]}</span> ` : ''}<b>${esc(h.no && h.no !== '-' ? h.no : '')}</b> <span class="muted">${h.name && h.name !== h.no ? esc(h.name) : ''}</span>${h.loc ? ` <span class="loc">${esc(h.loc)}</span>` : ''}
            ${movePath(h) ? `<span class="hnote">${esc(movePath(h))}${invText(h) ? ` · ${esc(invText(h))}` : ''}${h.run ? ` · run ${esc(h.run)}` : ''}</span>` : ''}${noteLine}</span>
          <span class="r hchg ${kind}">${esc(change(h))}</span><span class="r hide-m mono">${h.after === undefined || h.after === null ? '' : h.after}</span></div>`;
      }).join('') + (list.length > 500 ? `<div class="more muted">Menampilkan 500 dari ${list.length}. Persempit filter atau ekspor ke Excel.</div>` : '') + '</div>';
  }

  async function load() {
    loading = true; render();
    const mine = month;
    const res = await sync.loadHistory(month);
    if (!alive || mine !== month) return;
    data = res; loading = false; fillUsers(); render();
  }

  $('#rmonth', root).addEventListener('change', (e) => { month = e.target.value; load(); });
  $('#ruser', root).addEventListener('change', (e) => { f.user = e.target.value; render(); });
  $('#rgroup', root).addEventListener('change', (e) => { f.group = e.target.value; render(); });
  $('#rstatus', root).addEventListener('change', (e) => { f.status = e.target.value; render(); });
  $('#rq', root).addEventListener('input', (e) => { f.q = e.target.value.trim(); render(); });
  $('#rexp', root).onclick = () => {
    const list = filtered();
    if (!list.length) return toast('Tidak ada data untuk diekspor.', 'warn');
    const H = ['Waktu', 'User', 'Aksi', 'Status', 'Status Inventory', 'No Item', 'Nama', 'Jenis', 'Perubahan', 'Stok Akhir', 'Asal', 'Tujuan', 'Lokasi', 'Run', 'Catatan'].map((v) => ({ v, s: 'h' }));
    const rows = list.map((h) => [new Date(h.ts).toLocaleString('id-ID', { hour12: false }), userName(h.by), actLabel(h), statusText(h), invText(h), h.no || '', h.name || '', h.kind ? KIND_TAG[h.kind] : '',
      isQty(h.action) ? h.delta : '', h.after ?? '', histEnds(h).from, histEnds(h).to, h.loc || '', h.run || '', h.note || '']);
    downloadBytes(writeWorkbook([{ name: 'Riwayat', freeze: 1, widths: [20, 22, 16, 22, 16, 18, 30, 8, 12, 12, 12, 12, 10, 10, 40], rows: [H, ...rows] }]), `riwayat-${month}.xlsx`);
  };

  fillMonths(); fillUsers();
  load();
  sync.historyMonths().then((m) => { if (alive) { months = m; fillMonths(); } });
  return { refresh() {}, destroy() { alive = false; } };
}
