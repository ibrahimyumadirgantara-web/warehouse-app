// core.js — logika murni (tanpa DOM / jaringan). Dipakai UI, store, dan sync.

export const MAP_W = 900, MAP_H = 560;
export const CELL_W = 70, CELL_H = 15, RACK_HEAD = 15, GRID = 5, MAX_DIM = 4;
// true: baris 1 di paling atas rak. Ubah ke false jika baris 1 = paling bawah.
export const ROW1_ON_TOP = true;

export const PATHS = {
  parts: 'data/parts.json',
  racks: 'data/racks.json',
  users: 'data/users.json',
  bom: 'data/bom.json',
  po: 'data/po.json',
  spk: 'data/spk.json',
};

export const ADMIN_PERMS = { dashboard: true, parts: true, users: true, report: true, stock: true };
export const DEFAULT_PERMS = { dashboard: true, parts: true, users: false, report: false, stock: true };

export const can = (u, k) => !!u && (u.role === 'admin' || !!(u.perms && u.perms[k]));
export const isAdmin = (u) => !!u && u.role === 'admin';

// ---------- Hak akses per area (Tahap 12) ----------
// perms[area] = 'edit' (ubah) | 'view' (lihat) | false. Akun lama (kunci belum ada) mengikuti izin lama:
// menu Part & BOM = boleh lihat, "ubah data" = boleh ubah. Admin selalu penuh. [key, label, punya level "Lihat"]
export const AREAS = [['part', 'Part: tambah/ubah, impor Excel', true], ['stock', 'Stok: masuk/keluar, opname', false], ['bom', 'BOM: ubah, impor', true],
  ['po', 'PO & penerimaan barang', true], ['spk', 'SPK assembly', true], ['mrp', 'MRP', true]];
export function level(u, area) {
  if (!u) return 0;
  if (u.role === 'admin') return 2;
  const p = u.perms || {}, v = p[area];
  if (v === 'edit' || v === true) return 2;
  if (v === 'view') return 1;
  if (v === false || v === 'none') return 0;
  return p.parts ? (p.stock ? 2 : 1) : 0; // akun lama
}
export const canView = (u, area) => level(u, area) >= 1;
export const canEdit = (u, area) => level(u, area) >= 2;
export const ROLE_PRESETS = {
  gudang: { label: 'Gudang', perms: { dashboard: true, parts: true, report: true, part: 'view', stock: 'edit', bom: 'view', po: 'edit', spk: 'view', mrp: 'view' } },
  purchasing: { label: 'Purchasing', perms: { dashboard: true, parts: true, report: false, part: 'view', stock: false, bom: 'view', po: 'edit', spk: 'view', mrp: 'view' } },
  produksi: { label: 'Produksi', perms: { dashboard: true, parts: true, report: false, part: 'view', stock: false, bom: 'view', po: 'view', spk: 'edit', mrp: 'view' } },
  viewer: { label: 'Hanya lihat', perms: { dashboard: true, parts: true, report: true, part: 'view', stock: false, bom: 'view', po: 'view', spk: 'view', mrp: 'view' } },
};

export const uid = () =>
  (globalThis.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

// ---------- Satuan ukur & qty desimal (maks. 3 angka di belakang koma) ----------
export const r3 = (n) => Math.round((Number(n) || 0) * 1000) / 1000;
export const isQty = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6;
export const uomOf = (p) => (p && String(p.uom || '').trim()) || 'pcs';

// ---------- Stok minimum ----------
// Part dianggap "stok rendah" bila stok minimum diisi (> 0) dan stok sekarang sama atau di bawahnya.
export const minOf = (p) => Math.max(0, r3(Number(p && p.min) || 0));
export const isLow = (p) => minOf(p) > 0 && (Number(p.qty) || 0) <= minOf(p);
export const lowParts = (parts) => parts.filter(isLow);

// ---------- Jenis item: Part (komponen) / WIP (setengah jadi) / Produk jadi ----------
// Item WIP & Produk jadi adalah hasil sebuah BOM: no itemnya = no item produk BOM-nya, dan punya stok + lokasi seperti part biasa.
export const kindOf = (p) => (p && (p.kind === 'wip' || p.kind === 'jadi') ? p.kind : '');
export const KIND_TAG = { wip: 'WIP', jadi: 'Jadi' };
export const KIND_LABEL = { '': 'Part (komponen)', wip: 'WIP (setengah jadi)', jadi: 'Produk jadi' };
export const bomKind = (b) => (b && b.kind === 'jadi' ? 'jadi' : 'wip'); // BOM lama tanpa jenis dianggap WIP
// Jumlah unit hasil BOM yang sedang dikerjakan di area assembly (belum kembali ke gudang).
export const inAsmOf = (p) => Math.max(0, Math.floor(Number(p && p.inAsm) || 0));

// ---------- Status pergerakan stok ----------
export const IN_REASONS = [['pembelian', 'Pembelian'], ['assembly', 'Dari proses assembly'], ['lain', 'Lainnya (retur / koreksi)']];
export const OUT_REASONS = [['assembly', 'Ke proses assembly'], ['customer', 'Ke customer'], ['lain', 'Lainnya (rusak / koreksi)']];
export const REASON_SHORT = {
  in: { pembelian: 'Pembelian', assembly: 'Dari assembly', lain: 'Lainnya' },
  out: { assembly: 'Ke assembly', customer: 'Ke customer', lain: 'Lainnya' },
};
// Arah & status sebuah entri riwayat. Entri lama tanpa status: pemakaian BOM dianggap "ke assembly".
export const reasonDir = (h) => (h.action === 'stock_in' || h.action === 'asm_return' ? 'in' : h.action === 'stock_out' || h.action === 'bom_use' ? 'out' : '');
export const reasonOf = (h) => h.reason || (h.action === 'bom_use' ? 'assembly' : '');
// Menerima hasil assembly (WIP / produk jadi) punya aksi sendiri di riwayat: asm_return (ASSEMBLY_RETURN).
export const isReturn = (h) => h.action === 'asm_return';
// Status "Dari proses assembly" hanya untuk WIP / produk jadi (part biasa tidak punya produksi yang bisa diterima kembali).
export const inReasonsFor = (p) => (kindOf(p) ? IN_REASONS : IN_REASONS.filter(([c]) => c !== 'assembly'));

// ---------- Status inventory (diturunkan dari jenis + jumlah; tidak disimpan di data) ----------
export const STATUS_TEXT = { AVAILABLE: 'AVAILABLE', OUT_OF_STOCK: 'HABIS', WIP: 'WIP', FINISHED_GOOD: 'FINISHED_GOOD', IN_ASSEMBLY: 'IN_ASSEMBLY', SOLD: 'SOLD', ADJUSTED: 'ADJUSTED' };
export function invStatus(p) {
  const k = kindOf(p), q = Number(p && p.qty) || 0;
  if (k && q <= 0 && inAsmOf(p) > 0) return 'IN_ASSEMBLY';
  if (k === 'wip') return 'WIP';
  if (k === 'jadi') return 'FINISHED_GOOD';
  return q > 0 ? 'AVAILABLE' : 'OUT_OF_STOCK';
}
// Status inventory sebuah barang SETELAH pergerakan di riwayat: keluar ke customer = SOLD, ke assembly = IN_ASSEMBLY, dst.
export function histStatus(h) {
  const d = reasonDir(h), r = reasonOf(h);
  if (h.action === 'asm_send') return 'IN_ASSEMBLY';
  if (!d || !r) return '';
  if (d === 'out') return r === 'customer' ? 'SOLD' : r === 'assembly' ? 'IN_ASSEMBLY' : 'ADJUSTED';
  return h.kind === 'wip' ? 'WIP' : h.kind === 'jadi' ? 'FINISHED_GOOD' : 'AVAILABLE';
}
// Asal → tujuan pergerakan. Selalu diturunkan dari aksi + status + lokasi, jadi entri lama pun tetap terbaca.
export function histEnds(h) {
  const d = reasonDir(h), r = reasonOf(h), here = h.loc || 'GUDANG';
  if (h.action === 'asm_send') return { from: 'GUDANG', to: 'ASSEMBLY' };
  if (!d || !r) return { from: '', to: '' };
  if (d === 'in') return { from: { pembelian: 'SUPPLIER', assembly: 'ASSEMBLY', lain: 'LAINNYA' }[r] || '', to: here };
  return { from: here, to: { assembly: 'ASSEMBLY', customer: 'CUSTOMER', lain: 'LAINNYA' }[r] || '' };
}

// ---------- Traceability: Produk jadi → BOM → WIP → BOM → Part ----------
export const bomOfItem = (boms, no) => boms.find((b) => String(b.product_no) === String(no)) || null;
export const whereUsed = (boms, no) => boms.filter((b) => b.lines.some((l) => l.no === no));
// Pohon "tersusun dari" untuk 1 unit item. per = jumlah kumulatif per 1 unit item akar. Aman dari siklus.
export function traceTree(no, boms, parts, per = 1, path = []) {
  const p = parts.find((x) => x.no === no), bom = bomOfItem(boms, no);
  const node = { no, name: p ? p.name : bom ? bom.product_name : '', kind: p ? kindOf(p) : bom ? bomKind(bom) : '', per, stock: p ? Number(p.qty) || 0 : null, children: [], cycle: false, hasBom: !!bom };
  if (!bom) return node;
  if (path.includes(no)) { node.cycle = true; node.children = []; return node; }
  if (path.length >= 8) return node;
  node.children = bom.lines.map((l) => traceTree(l.no, boms, parts, per * l.qty, [...path, no]));
  return node;
}
// Apakah `bom` (baru/diubah) membuat produk memakai dirinya sendiri, langsung atau lewat WIP lain? Hasil: jalur siklus atau null.
export function bomCycle(boms, bom) {
  const map = new Map(boms.filter((b) => b.id !== bom.id).map((b) => [String(b.product_no), b]));
  map.set(String(bom.product_no), bom);
  const dfs = (no, path) => {
    if (path.includes(no)) return [...path, no];
    const b = map.get(no);
    if (!b) return null;
    for (const l of b.lines) { const r = dfs(String(l.no), [...path, no]); if (r) return r; }
    return null;
  };
  return dfs(String(bom.product_no), []);
}

// ---------- BOM: kebutuhan vs stok untuk `units` unit produk ----------
export function bomCheck(bom, parts, units = 1) {
  const map = new Map(parts.map((p) => [p.no, p]));
  const lines = bom.lines.map((l) => {
    const part = map.get(l.no) || null, need = r3(l.qty * units), stock = part ? Number(part.qty) || 0 : null;
    return { no: l.no, name: part ? part.name : l.name || '', part, per: l.qty, need, stock, lack: part ? r3(Math.max(0, need - stock)) : need, missing: !part };
  });
  return { lines, short: lines.filter((l) => l.lack > 0).length, missing: lines.filter((l) => l.missing).length, ok: lines.every((l) => l.lack === 0) };
}

// ---------- Lokasi & rak ----------
export const codeOf = (p) => (p && p.rack ? `${String(p.rack).toUpperCase()}${p.col}${p.row}` : '');

export function rackSize(r) {
  return { w: r.cols * CELL_W, h: RACK_HEAD + r.rows * CELL_H };
}
export const snap = (v) => Math.round(v / GRID) * GRID;
export const clamp = (v, a, b) => Math.min(Math.max(v, a), b);

export function clampRack(r) {
  const { w, h } = rackSize(r);
  r.x = clamp(r.x, 0, MAP_W - w);
  r.y = clamp(r.y, 0, MAP_H - h);
  return r;
}

export function findFreeSpot(racks, cols, rows) {
  const w = cols * CELL_W, h = RACK_HEAD + rows * CELL_H, pad = 12;
  for (let y = 20; y <= MAP_H - h; y += GRID * 2) {
    for (let x = 20; x <= MAP_W - w; x += GRID * 2) {
      const clash = racks.some((r) => {
        const s = rackSize(r);
        return x < r.x + s.w + pad && x + w + pad > r.x && y < r.y + s.h + pad && y + h + pad > r.y;
      });
      if (!clash) return { x, y };
    }
  }
  return { x: 0, y: 0 };
}

export function nextRackId(racks) {
  const used = new Set(racks.map((r) => r.id));
  for (let i = 65; i <= 90; i++) if (!used.has(String.fromCharCode(i))) return String.fromCharCode(i);
  return '';
}

export const defaultRacks = () => [
  { id: 'A', x: 40, y: 40, cols: 4, rows: 4 },
  { id: 'B', x: 260, y: 40, cols: 4, rows: 4 },
  { id: 'C', x: 480, y: 40, cols: 3, rows: 5 },
];

// ---------- Operasi (dipakai lokal DAN saat sync ke GitHub) ----------
export const historyPath = (ts) => `data/history-${String(ts).slice(0, 7)}.json`;

export function kindOfPath(p) {
  if (p === PATHS.parts) return 'parts';
  if (p === PATHS.racks) return 'racks';
  if (p === PATHS.users) return 'users';
  if (p === PATHS.bom) return 'bom';
  if (p === PATHS.po) return 'po';
  if (p === PATHS.spk) return 'spk';
  if (String(p).startsWith('data/history-')) return 'history';
  return null;
}

export function targetsOf(op) {
  const t = [];
  const k = op.type.split('.')[0];
  if (k === 'part' || k === 'stock') t.push(PATHS.parts);
  if (k === 'rack') t.push(PATHS.racks);
  if (k === 'user') t.push(PATHS.users);
  if (k === 'po') { t.push(PATHS.po); if (op.type === 'po.receive') t.push(PATHS.parts); }
  if (k === 'spk') { t.push(PATHS.spk); if (op.type === 'spk.release' || op.type === 'spk.receive') t.push(PATHS.parts); }
  if (k === 'bom') {
    t.push(PATHS.bom);
    if (op.type === 'bom.upsert' && ((op.newParts && op.newParts.length) || op.output)) t.push(PATHS.parts);
  }
  if (op.type === 'stock.batch' && op.rackOpname) t.push(PATHS.racks);
  if (op.history) t.push(historyPath(op.history.ts));
  if (op.histories && op.histories.length) t.push(historyPath(op.histories[0].ts));
  return t;
}

// Pastikan item hasil BOM ada di daftar part (no item = no item produk). output: { no, name, kind }
function ensureOutput(items, o) {
  let cur = items.find((x) => x.no === o.no);
  if (!cur) {
    cur = { no: o.no, name: o.name, spec: '', qty: 0, rack: '', col: null, row: null, kind: o.kind };
    items.push(cur);
  } else {
    if (kindOf(cur)) cur.name = o.name; // sudah item hasil BOM: ikuti nama produk
    cur.kind = o.kind;
  }
  return cur;
}

// Mengubah `items` di tempat. Stok memakai selisih (delta) agar dua user
// yang mengubah stok bersamaan tidak saling menimpa.
export function applyOp(op, kind, items) {
  if (kind === 'history') {
    const list = op.histories || (op.history ? [op.history] : []);
    for (const h of list) if (!items.some((x) => x.id === h.id)) items.push(h);
    return items;
  }
  if (kind === 'parts') {
    if (op.type === 'part.upsert') {
      const p = op.part;
      const cur = items.find((x) => x.no === p.no);
      if (cur) Object.assign(cur, { name: p.name, spec: p.spec, rack: p.rack, col: p.col, row: p.row }, p.min !== undefined ? { min: p.min } : {}, p.kind !== undefined ? { kind: p.kind } : {}, ...['lead', 'moq', 'lot', 'uom'].map((k) => (p[k] !== undefined ? { [k]: p[k] } : {})));
      else if (op.isNew) items.push({ ...p });
    } else if (op.type === 'stock.adjust') {
      const cur = items.find((x) => x.no === op.no);
      if (cur) {
        cur.qty = Math.max(0, r3((Number(cur.qty) || 0) + op.delta));
        if (kindOf(cur) && op.reason === 'assembly') {
          // Hasil assembly (WIP / produk jadi) masuk gudang mengurangi jumlah yang masih di assembly;
          // dikirim lagi ke assembly (lanjutan / rework) menambah jumlah yang sedang dikerjakan.
          if (op.delta > 0) cur.inAsm = op.closeAsm ? 0 : Math.max(0, inAsmOf(cur) - op.delta);
          else cur.inAsm = inAsmOf(cur) - op.delta;
        }
        if (op.reason === 'customer' && op.delta < 0) cur.sold = (Number(cur.sold) || 0) - op.delta; // total terjual (SOLD)
      }
    } else if (op.type === 'stock.batch' || op.type === 'po.receive' || op.type === 'spk.release') {
      for (const a of op.adjusts) {
        const cur = items.find((x) => x.no === a.no);
        if (cur) cur.qty = Math.max(0, r3((Number(cur.qty) || 0) + a.delta));
      }
      if (op.asm) { // kirim ke assembly: hasilnya (WIP/produk jadi) ditandai "sedang di assembly"
        const o = ensureOutput(items, op.asm);
        o.inAsm = inAsmOf(o) + op.asm.units;
      }
    } else if (op.type === 'spk.receive') { // hasil baik masuk gudang; baik + scrap keluar dari "di assembly"
      const cur = items.find((x) => x.no === op.no);
      if (cur) { cur.qty = r3((Number(cur.qty) || 0) + op.good); cur.inAsm = Math.max(0, inAsmOf(cur) - op.good - op.scrap); }
    } else if (op.type === 'part.ensure') {
      ensureOutput(items, op.output);
    } else if (op.type === 'part.delete') {
      const i = items.findIndex((x) => x.no === op.no);
      if (i >= 0) items.splice(i, 1);
    } else if (op.type === 'part.import') {
      const idx = new Map(items.map((x) => [x.no, x]));
      for (const r of op.rows) {
        const cur = idx.get(r.no);
        if (!cur) { const n = { ...r }; items.push(n); idx.set(n.no, n); }
        else if (op.update) Object.assign(cur, r);
      }
    } else if (op.type === 'bom.upsert') {
      if (op.newParts) {
        const have = new Set(items.map((x) => x.no));
        for (const r of op.newParts) if (!have.has(r.no)) { items.push({ ...r, qty: 0 }); have.add(r.no); }
      }
      if (op.output) ensureOutput(items, op.output);
    }
  } else if (kind === 'bom') {
    if (op.type === 'bom.upsert') {
      const i = items.findIndex((x) => x.id === op.bom.id);
      if (i >= 0) items[i] = { ...op.bom }; else items.push({ ...op.bom });
    } else if (op.type === 'bom.delete') {
      const i = items.findIndex((x) => x.id === op.id);
      if (i >= 0) items.splice(i, 1);
    }
  } else if (kind === 'racks') {
    if (op.type === 'stock.batch' && op.rackOpname) {
      const r = items.find((x) => x.id === op.rackOpname.id);
      if (r) r.lastOpname = { ts: op.rackOpname.ts, by: op.rackOpname.by, counted: op.rackOpname.counted, diff: op.rackOpname.diff, skipped: op.rackOpname.skipped };
    } else if (op.type === 'rack.upsert') {
      const i = items.findIndex((x) => x.id === op.rack.id);
      if (i >= 0) items[i] = { ...items[i], ...op.rack };
      else items.push({ ...op.rack });
    } else if (op.type === 'rack.delete') {
      const i = items.findIndex((x) => x.id === op.id);
      if (i >= 0) items.splice(i, 1);
    }
  } else if (kind === 'po') {
    const po = items.find((x) => x.id === (op.po ? op.po.id : op.id));
    if (op.type === 'po.upsert') { if (po) Object.assign(po, op.po); else items.push({ ...op.po }); }
    else if (po && op.type === 'po.receive') {
      for (const r of op.recvs) { const l = po.lines.find((x) => x.no === r.no); if (l) l.recv = r3((Number(l.recv) || 0) + r.qty); }
      po.status = po.lines.every((l) => (Number(l.recv) || 0) >= l.qty) ? 'closed' : 'partial';
    } else if (po && op.type === 'po.close') po.status = po.lines.some((l) => (Number(l.recv) || 0) > 0) ? 'closed' : 'cancel';
  } else if (kind === 'spk') {
    const w = items.find((x) => x.id === (op.spk ? op.spk.id : op.id));
    if (op.type === 'spk.upsert') { if (w) Object.assign(w, op.spk); else items.push({ ...op.spk }); }
    else if (w && op.type === 'spk.release') { w.status = 'released'; w.run = op.run; w.releasedAt = op.ts; }
    else if (w && op.type === 'spk.receive') {
      w.good = (w.good || 0) + op.good; w.scrap = (w.scrap || 0) + op.scrap;
      w.status = w.good + w.scrap >= w.units ? 'done' : 'released';
    } else if (w && op.type === 'spk.cancel') w.status = 'cancel';
  } else if (kind === 'users') {
    if (op.type === 'user.upsert') {
      const i = items.findIndex((x) => x.username === op.user.username);
      if (i >= 0) items[i] = { ...items[i], ...op.user };
      else items.push({ ...op.user });
    }
  }
  return items;
}

// Satu record per baris → diff commit rapi dan file lebih kecil.
export function serialize(items) {
  return '{"version":1,"items":[\n' + items.map((i) => JSON.stringify(i)).join(',\n') + '\n]}\n';
}

// ---------- Password ----------
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export async function hashPassword(pw, salt) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${pw}`)));
}
export const randomSalt = () => hex(crypto.getRandomValues(new Uint8Array(12)));

export async function makeUser({ username, name, role = 'user', password, perms, mustChange = false }) {
  const salt = randomSalt();
  return {
    username: String(username).trim().toLowerCase(),
    name, role,
    perms: perms || { ...DEFAULT_PERMS },
    salt, hash: await hashPassword(password, salt),
    mustChange, active: true,
  };
}

// ---------- Barang yang sudah dipesan (PO terbuka / sebagian) tetapi belum diterima: Map no item → jumlah ----------
export function onOrderMap(pos) {
  const m = new Map();
  for (const po of pos) if (po.status === 'open' || po.status === 'partial') for (const l of po.lines) m.set(l.no, (m.get(l.no) || 0) + r3(Math.max(0, l.qty - (Number(l.recv) || 0))));
  return m;
}

// ---------- Bahan yang dicadangkan SPK berstatus Rencana (belum dipotong): Map no item → jumlah ----------
export function reservedMap(spks, boms) {
  const m = new Map();
  for (const w of spks) {
    if (w.status !== 'draft') continue;
    const b = boms.find((x) => String(x.product_no) === String(w.productNo));
    if (b) for (const l of b.lines) m.set(l.no, r3((m.get(l.no) || 0) + l.qty * w.units));
  }
  return m;
}

// ---------- Revisi BOM (Tahap 13) ----------
// Record BOM: rev (default 1), effective (berlaku sejak), revNote, revisions [{ rev, effective, until, by, note, name, kind, lines }] (arsip),
// draft (revisi menunggu terbit: { name, kind, lines, note, effective, by, date }). BOM aktif = field lines.
export const revOf = (b) => (b && b.rev) || 1;
export function bomDiff(a, b) { // a = daftar lama, b = daftar baru → ringkasan perubahan
  const A = new Map(a.map((l) => [l.no, l.qty])), B = new Map(b.map((l) => [l.no, l.qty])), out = [];
  for (const [no, q] of B) { if (!A.has(no)) out.push(`+${no} ${q}`); else if (A.get(no) !== q) out.push(`${no} ${A.get(no)}→${q}`); }
  for (const no of A.keys()) if (!B.has(no)) out.push(`−${no}`);
  return out;
}
