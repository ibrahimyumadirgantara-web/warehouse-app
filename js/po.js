// po.js — Tahap 8: Purchase Order (PO) dan penerimaan barang. PO terbuka dihitung sebagai "dipesan" di menu MRP.
import { S, onChange, savePO, receivePO, closePO } from './store.js';
import { $, esc, modal, toast, today, confirmDialog } from './ui.js';
import { canEdit as canEditArea, uomOf } from './core.js';

const ST = { open: 'Terbuka', partial: 'Sebagian diterima', closed: 'Selesai', cancel: 'Dibatalkan' };
const tot = (po, k) => po.lines.reduce((a, l) => a + (Number(l[k]) || 0), 0);
const TBL = 'style="width:100%;border-collapse:collapse;font-size:14px"';

export function mountPo(root) {
  const canEdit = canEditArea(S.user, 'po');
  root.innerHTML = `<section class="pv"><div class="pv-top"><h2 class="ptitle">Purchase Order</h2>
    <div class="pv-acts" style="justify-content:flex-end">${canEdit ? '<button class="btn small primary" id="newpo">PO baru</button>' : ''}</div></div>
    <div class="pv-body panel" id="pbody"></div></section>`;
  const body = $('#pbody', root);

  function render() {
    const list = S.po.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.no).localeCompare(String(a.no)));
    const run = list.filter((p) => p.status === 'open' || p.status === 'partial').length;
    body.innerHTML = `<div class="tcount">${list.length} PO · ${run} masih berjalan</div><div class="tbl">` + (list.map((p) => `
      <div class="urow" data-id="${esc(p.id)}" style="cursor:pointer"><div class="uinfo"><b>${esc(p.no)}</b><span class="muted">${esc(p.supplier)} · ${esc(p.date)}</span></div>
      <span class="muted uacc">${ST[p.status] || p.status} · ${tot(p, 'recv')}/${tot(p, 'qty')}</span></div>`).join('') || '<p class="muted">Belum ada PO.</p>') + '</div>';
  }

  function form() {
    const n = S.po.filter((p) => p.date === today()).length + 1;
    const row = () => '<div class="prow" style="display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:6px;margin-bottom:6px"><input list="plist" placeholder="No item" style="min-width:0;width:100%;box-sizing:border-box"><input type="number" min="0" step="any" inputmode="decimal" placeholder="Qty" style="min-width:0;width:100%;box-sizing:border-box"></div>';
    const m = modal({
      title: 'PO baru',
      body: `<form class="form" id="pf" novalidate>
        <label>No PO<input name="pono" value="PO-${today().replaceAll('-', '')}-${n}" autocomplete="off"></label>
        <label>Pemasok<input name="sup" list="slist" autocomplete="off"></label>
        <datalist id="slist">${[...new Set(S.po.map((p) => p.supplier))].map((s) => `<option value="${esc(s)}">`).join('')}</datalist>
        <datalist id="plist">${S.parts.map((p) => `<option value="${esc(p.no)}">${esc(p.name)}</option>`).join('')}</datalist>
        <div id="lines">${row()}${row()}${row()}</div><button class="btn small" type="button" id="more">+ Baris</button>
        <label>Catatan<input name="note" autocomplete="off"></label><p class="err" id="perr" role="alert"></p></form>`,
      footer: '<button class="btn" data-close>Batal</button><button class="btn primary" id="psave">Simpan PO</button>',
    });
    m.$('#more').onclick = () => m.$('#lines').insertAdjacentHTML('beforeend', row());
    m.$('#psave').onclick = async () => {
      const f = m.$('#pf').elements;
      const lines = [...m.$('#lines').querySelectorAll('.prow')].map((r) => ({ no: r.children[0].value.trim(), qty: Number(r.children[1].value) })).filter((l) => l.no);
      const r = await savePO({ no: f.pono.value, supplier: f.sup.value, note: f.note.value, lines });
      if (!r.ok) { m.$('#perr').textContent = r.error; return; }
      m.close(); toast('PO dibuat', 'ok');
    };
  }

  function detail(po) {
    const act = canEdit && (po.status === 'open' || po.status === 'partial');
    const rows = po.lines.map((l) => {
      const p = S.parts.find((x) => x.no === l.no), rest = Math.max(0, l.qty - (Number(l.recv) || 0));
      return `<tr><td><b>${esc(l.no)}</b> <span class="muted">${esc(p ? p.name + ' · ' + uomOf(p) : '')}</span></td><td>${l.qty}</td><td>${Number(l.recv) || 0}</td><td>${rest}</td>${act ? `<td><input type="number" min="0" max="${rest}" step="any" data-no="${esc(l.no)}" style="width:80px"${rest ? '' : ' disabled'}></td>` : ''}</tr>`;
    }).join('');
    const m = modal({
      title: `${po.no} · ${po.supplier}`, wide: true,
      body: `<p class="muted">${esc(po.date)} · ${ST[po.status] || po.status}${po.note ? ' · ' + esc(po.note) : ''}</p>
        <div style="overflow-x:auto"><table ${TBL}><thead><tr style="text-align:left"><th>Item</th><th>Dipesan</th><th>Diterima</th><th>Sisa</th>${act ? '<th>Terima</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div><p class="err" id="perr" role="alert"></p>`,
      footer: act ? '<button class="btn danger" id="pclose">Tutup / batalkan sisa</button><button class="btn primary" id="prec">Terima barang</button>' : '<button class="btn" data-close>Tutup</button>',
    });
    if (!act) return;
    m.$('#prec').onclick = async () => {
      const recvs = [...m.el.querySelectorAll('[data-no]')].map((i) => ({ no: i.dataset.no, qty: Number(i.value || 0) })).filter((x) => x.qty > 0);
      const r = await receivePO(po.id, recvs);
      if (!r.ok) { m.$('#perr').textContent = r.error; return; }
      m.close(); toast(`${recvs.length} item diterima`, 'ok');
    };
    m.$('#pclose').onclick = async () => {
      if (!(await confirmDialog('Sisa yang belum diterima tidak akan dihitung sebagai "dipesan" lagi. Lanjutkan?', 'Tutup PO', true))) return;
      const r = await closePO(po.id);
      if (!r.ok) { m.$('#perr').textContent = r.error; return; }
      m.close(); toast('PO ditutup', 'ok');
    };
  }

  const nb = $('#newpo', root); if (nb) nb.onclick = form;
  body.addEventListener('click', (e) => {
    const row = e.target.closest('.urow'), po = row && S.po.find((x) => x.id === row.dataset.id);
    if (po) detail(po);
  });
  const off = onChange(render);
  render();
  return { refresh: render, destroy() { off(); } };
}
