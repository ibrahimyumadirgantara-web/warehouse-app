// spk.js — Tahap 11: SPK (work order) assembly. Rencana → Rilis (bahan keluar ke assembly) → Terima hasil (baik + scrap) → Selesai.
import { S, onChange, saveSPK, releaseSPK, receiveSPK, cancelSPK } from './store.js';
import { $, esc, modal, toast, today, confirmDialog } from './ui.js';
import { canEdit as canEditArea, bomCheck, reservedMap, uomOf, r3 } from './core.js';

const ST = { draft: 'Rencana', released: 'Di assembly', done: 'Selesai', cancel: 'Dibatalkan' };
const isOpen = (w) => w.status === 'draft' || w.status === 'released';
const TBL = 'style="width:100%;border-collapse:collapse;font-size:14px"';

export function mountSpk(root) {
  const canEdit = canEditArea(S.user, 'spk');
  root.innerHTML = `<section class="pv"><div class="pv-top"><h2 class="ptitle">SPK Assembly</h2>
    <div class="pv-acts" style="justify-content:flex-end">${canEdit ? '<button class="btn small primary" id="newspk">SPK baru</button>' : ''}</div></div>
    <div class="pv-body panel" id="sbody"></div></section>`;
  const body = $('#sbody', root);

  function render() {
    const list = S.spk.slice().sort((a, b) => (isOpen(b) - isOpen(a)) || String(a.due || '9999').localeCompare(String(b.due || '9999')) || String(b.no).localeCompare(String(a.no)));
    body.innerHTML = `<div class="tcount">${list.length} SPK · ${list.filter(isOpen).length} masih berjalan</div><div class="tbl">` + (list.map((w) => {
      const late = isOpen(w) && w.due && w.due < today();
      return `<div class="urow" data-id="${esc(w.id)}" style="cursor:pointer"><div class="uinfo"><b>${esc(w.no)}</b><span class="muted">${esc(w.productName)} × ${w.units}${w.due ? ` · butuh ${esc(w.due)}` : ''}</span></div>
        <span class="muted uacc"${late ? ' style="color:#d33"' : ''}>${ST[w.status]}${late ? ' · terlambat' : ''}${w.status !== 'draft' && w.status !== 'cancel' ? ` · ${w.good || 0} baik / ${w.scrap || 0} scrap` : ''}</span></div>`;
    }).join('') || '<p class="muted">Belum ada SPK.</p>') + '</div>';
  }

  function form() {
    const m = modal({
      title: 'SPK baru',
      body: `<form class="form" id="sf" novalidate>
        <label>Produk / WIP yang dibuat<select name="no">${S.bom.map((b) => `<option value="${esc(b.product_no)}">${esc(b.product_no)} · ${esc(b.product_name)}</option>`).join('') || '<option value="">(belum ada BOM)</option>'}</select></label>
        <label>Jumlah unit<input name="units" type="number" min="1" step="1" value="1" inputmode="numeric"></label>
        <label>Butuh tanggal (opsional)<input name="due" type="date"></label>
        <label>Catatan<input name="note" autocomplete="off"></label>
        <p class="muted" style="margin:0;font-size:13px">SPK baru berstatus Rencana: bahannya dicadangkan (tidak bisa dipakai SPK lain) tetapi stok belum dipotong sampai SPK dirilis.</p>
        <p class="err" id="perr" role="alert"></p></form>`,
      footer: '<button class="btn" data-close>Batal</button><button class="btn primary" id="ssave">Simpan SPK</button>',
    });
    m.$('#ssave').onclick = async () => {
      const f = m.$('#sf').elements;
      const r = await saveSPK({ productNo: f.no.value, units: Number(f.units.value), due: f.due.value, note: f.note.value });
      if (!r.ok) { m.$('#perr').textContent = r.error; return; }
      m.close(); toast('SPK dibuat', 'ok');
    };
  }

  function detail(w) {
    const act = canEdit && isOpen(w), b = S.bom.find((x) => String(x.product_no) === String(w.productNo));
    let main = '', foot = '<button class="btn" data-close>Tutup</button>';
    if (w.status === 'draft' && b) {
      const res = reservedMap(S.spk.filter((x) => x.id !== w.id), S.bom), chk = bomCheck(b, S.parts, w.units);
      const rows = chk.lines.map((l) => { const other = res.get(l.no) || 0, lack = r3(Math.max(0, l.need + other - (l.stock || 0)));
        return `<tr><td><b>${esc(l.no)}</b> <span class="muted">${esc(l.name)}${l.part ? ' · ' + esc(uomOf(l.part)) : ' · belum di daftar Part'}</span></td><td>${l.need}</td><td>${l.stock ?? '–'}</td><td>${other || '-'}</td><td${lack ? ' style="color:#d33"' : ''}><b>${lack}</b></td></tr>`; }).join('');
      main = `<div style="overflow-x:auto"><table ${TBL}><thead><tr style="text-align:left"><th>Bahan</th><th>Perlu</th><th>Stok</th><th>Dicadangkan SPK lain</th><th>Kurang</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      if (act) foot = '<button class="btn danger" id="scancel">Batalkan SPK</button><button class="btn primary" id="srel">Rilis · kirim ke assembly</button>';
    } else if (w.status === 'released') {
      const rest = w.units - (w.good || 0) - (w.scrap || 0);
      main = `<p>Sisa di assembly: <b>${rest}</b> dari ${w.units} unit · baik ${w.good || 0} · scrap ${w.scrap || 0}</p>` + (act ? `<form class="form" novalidate style="flex-direction:row;gap:8px"><label style="flex:1;min-width:0">Hasil baik<input id="sgood" type="number" min="0" max="${rest}" step="1" inputmode="numeric" value="${rest}"></label><label style="flex:1;min-width:0">Scrap / gagal<input id="sscrap" type="number" min="0" max="${rest}" step="1" inputmode="numeric" value="0"></label></form><p class="muted" style="font-size:13px">Hasil baik masuk ke stok gudang. Scrap dicatat di riwayat dan tidak masuk stok.</p>` : '');
      if (act) foot = '<button class="btn" data-close>Tutup</button><button class="btn primary" id="srec">Terima hasil</button>';
    }
    const yieldTxt = w.status === 'done' && w.units ? ` · yield ${Math.round(((w.good || 0) / w.units) * 1000) / 10}%` : '';
    const m = modal({ title: `${w.no} · ${w.productName} × ${w.units}`, wide: true,
      body: `<p class="muted">${ST[w.status]}${w.due ? ' · butuh ' + esc(w.due) : ''}${w.run ? ' · run ' + esc(w.run) : ''}${esc(yieldTxt)}${w.note ? ' · ' + esc(w.note) : ''}</p>${main}<p class="err" id="perr" role="alert"></p>`, footer: foot });
    const run = async (fn, okMsg) => { const r = await fn(); if (!r.ok) { m.$('#perr').textContent = r.error; return; } m.close(); toast(okMsg(r), 'ok'); };
    if (m.$('#srel')) m.$('#srel').onclick = () => run(() => releaseSPK(w.id), (r) => (r.low && r.low.length ? `SPK dirilis · ${r.low.length} part kini di bawah stok minimum` : 'SPK dirilis, bahan dikirim ke assembly'));
    if (m.$('#scancel')) m.$('#scancel').onclick = async () => { if (await confirmDialog('Batalkan SPK ini? Cadangan bahan dilepas.', 'Batalkan SPK', true)) run(() => cancelSPK(w.id), () => 'SPK dibatalkan'); };
    if (m.$('#srec')) m.$('#srec').onclick = () => run(() => receiveSPK(w.id, Number(m.$('#sgood').value || 0), Number(m.$('#sscrap').value || 0)), () => 'Hasil SPK dicatat');
  }

  const nb = $('#newspk', root); if (nb) nb.onclick = form;
  body.addEventListener('click', (e) => {
    const row = e.target.closest('.urow'), w = row && S.spk.find((x) => x.id === row.dataset.id);
    if (w) detail(w);
  });
  const off = onChange(render);
  render();
  return { refresh: render, destroy() { off(); } };
}
