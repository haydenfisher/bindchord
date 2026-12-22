/* BindChord: contact tables, PISA and PLIP reports, comparison of two tables, and checking of loaded settings.
   No page access here, so everything can be tested outside the browser. Exposes window.ChordTable. */
(function () {
  'use strict';
  const DEFAULT_TARGET = 'Target protein';
  const isNum = s => s !== '' && s != null && !isNaN(+s);
  const uniq = a => [...new Set(a)];

  // ---------- contact tables ----------
  function splitCSV(line, d) {
    if (line.indexOf('"') < 0) return line.split(d);
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === d) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur); return out;
  }
  const count = (s, c) => s.split(c).length - 1;
  function delimiter(line) {
    if (line.includes('\t')) return '\t';
    const c = count(line, ','), s = count(line, ';');
    return s && s >= c ? ';' : c ? ',' : null; // with semicolons between columns, commas are decimal commas
  }
  // number in a cell; decimal commas are accepted when the comma does not separate columns
  function number(v, comma) {
    if (isNum(v)) return +v;
    if (comma && /^[-+]?\d+,\d+$/.test(v)) return +v.replace(',', '.');
    if (comma && /^[-+]?\d{1,3}(\.\d{3})+,\d+$/.test(v)) return +v.replace(/\./g, '').replace(',', '.');
    return NaN;
  }
  // opt.area: take the weight from the buried_area column when there is one
  function parse(text, opt) {
    const src = String(text || '').split(/\r?\n/).map((l, i) => [l.trim(), i + 1]).filter(([l]) => l && l[0] !== '#');
    if (!src.length) return { error: 'No data yet: drop a structure file or paste a contact table.' };
    const d = delimiter(src[0][0]), comma = d !== ',';
    const rows = src.map(([l]) => (d ? splitCSV(l, d) : l.split(/\s+/)).map(s => s.trim())), line = src.map(x => x[1]);
    const h = rows[0].map(x => x.toLowerCase().replace(/[\s-]+/g, '_'));
    const col = re => h.findIndex(x => re.test(x));
    const ci = { a: col(/^(binder|source|partner|ligand|antibody|fab|nanobody|molecule_?a|chain_?a|entity_?a)$/), ar: col(/^(binder_?res(idue)?|paratope|res(idue)?_?a)$/),
      b: col(/^(target|target_?protein|antigen|protein|receptor|molecule_?b|chain_?b|entity_?b)$/), br: col(/^(residue|res|target_?res(idue)?|epitope|position|res(idue)?_?b)$/),
      w: col(/^(weight|value|count|contacts?|n_?contacts|atoms|bsa|area|score|n)$/), t: col(/^(type|interaction|class|kind)$/) };
    const hasArea = h.includes('buried_area');
    if (hasArea && ((opt && opt.area) || ci.w < 0)) ci.w = h.indexOf('buried_area');
    const out = [], skipped = [], unread = [];
    const W = (v, i) => { if (v === undefined || v === '') return 1; const n = number(v, comma); if (isNaN(n)) { unread.push(line[i]); return 1; } return n; };
    if (ci.a >= 0 && (ci.br >= 0 || ci.b >= 0)) {
      rows.forEach((r, i) => {
        if (!i) return;
        const a = r[ci.a], br = ci.br >= 0 ? r[ci.br] || '' : '', b = ci.b >= 0 ? r[ci.b] || DEFAULT_TARGET : DEFAULT_TARGET;
        if (!a || (!br && ci.b < 0)) { skipped.push(line[i]); return; }
        out.push({ a, ar: ci.ar >= 0 ? r[ci.ar] || '' : '', b, br, w: ci.w >= 0 ? W(r[ci.w], i) : 1, t: ci.t >= 0 ? r[ci.t] || '' : '', x: r });
      });
    } else if (rows.length > 1 && rows[0].length > 2 && rows.slice(1).every(r => r.slice(1).every(c => c === '' || !isNaN(number(c, comma))))) {
      const cols = rows[0].slice(1), rl = rows.slice(1).map(r => r[0]), down = rl.length >= cols.length;
      rows.slice(1).forEach((r, i) => r.slice(1).forEach((c, j) => {
        const v = number(c, comma);
        if (v > 0) out.push(down ? { a: cols[j], ar: '', b: DEFAULT_TARGET, br: rl[i], w: v, t: '' } : { a: rl[i], ar: '', b: DEFAULT_TARGET, br: cols[j], w: v, t: '' });
      }));
    } else {
      const head = /^(binder|residue)/.test(h[0]);
      rows.forEach((r, i) => {
        if (!i && head) return;
        if (r.length >= 2 && r[0] && r[1]) out.push({ a: r[0], ar: '', b: DEFAULT_TARGET, br: r[1], w: W(r[2], i), t: r[3] || '' }); else skipped.push(line[i]);
      });
    }
    if (!out.length) return { error: 'Could not read any contacts. Expected columns: binder, residue (and optional target, binder_residue, weight, type).' };
    const at = l => (l.length > 4 ? l.slice(0, 4).join(', ') + '…' : l.join(', ')), pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, warn = [];
    if (skipped.length) warn.push(`${pl(skipped.length, 'row')} skipped, without a binder or residue (line ${at(skipped)})`);
    if (unread.length) warn.push(`${pl(unread.length, 'weight')} not a number, counted as 1 (line ${at(unread)})`);
    return { rows: out, h, warn, hasArea };
  }
  // does the new text look like an edit of the old one (rather than another table)?
  function sameTable(oldText, newText) {
    const L = t => uniq(String(t || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean)).slice(1);
    const o = new Set(L(oldText)), n = L(newText);
    if (!n.length) return true;
    return n.filter(l => o.has(l)).length >= n.length / 2;
  }

  // ---------- residue labels ----------
  const RE_RES = /^(?:([^:]+):)?(.*?)(-?\d+)([A-Za-z]?)$/;
  // In ARG-52 the hyphen separates name and number; in G-1 it is a minus sign
  const RE_AA3 = /^(?:([^:]+):)?(ALA|ARG|ASN|ASP|CYS|GLN|GLU|GLY|HIS|ILE|LEU|LYS|MET|PHE|PRO|SER|THR|TRP|TYR|VAL|MSE|SEC|PYL)-(\d+)([A-Za-z]?)$/i;
  function resInfo(lab) { const m = RE_AA3.exec(lab) || RE_RES.exec(lab); return m ? { ch: m[1] || '', num: +m[3], ins: m[4] || '' } : { ch: '', num: NaN, ins: '' }; }

  // ---------- PISA and PLIP reports ----------
  // small XML reader: { tag, text, kids }
  function xml(text) {
    const root = { tag: '', text: '', kids: [] }, stack = [root];
    const dec = s => s.replace(/&(lt|gt|quot|apos|amp);/g, (_, e) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e]));
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<![^>]*>|<(\/?)([\w:.-]+)(?:"[^"]*"|'[^']*'|[^>"'])*?(\/?)>|([^<]+)/g; let m;
    while ((m = re.exec(text))) {
      const top = stack[stack.length - 1];
      if (m[4] !== undefined) top.text += dec(m[4]);
      else if (m[2] && m[1]) { if (stack.length > 1) stack.pop(); }
      else if (m[2]) { const n = { tag: m[2].toLowerCase(), text: '', kids: [] }; top.kids.push(n); if (!m[3]) stack.push(n); }
    }
    return root;
  }
  const kid = (n, t) => n && n.kids.find(k => k.tag === t), kidsOf = (n, t) => (n ? n.kids.filter(k => k.tag === t) : []);
  const txt = (n, ...t) => { for (const x of t) { const k = kid(n, x); if (k && k.text.trim()) return k.text.trim(); } return ''; };
  function all(n, t, out = []) { n.kids.forEach(k => { if (k.tag === t) out.push(k); else all(k, t, out); }); return out; }

  const RANK = ['Covalent', 'Disulfide', 'Salt bridge', 'H-bond', 'Metal', 'Halogen bond', 'Pi-cation', 'Pi-stacking', 'Water bridge', 'Hydrophobic', 'Other'];
  function Report(kind) { this.kind = kind; this.map = new Map(); this.chains = new Map(); this.links = new Map(); }
  Report.prototype.add = function (p, q, type, d, atoms) {
    if (!isFinite(p.num) || !isFinite(q.num) || p.chain === q.chain) return;
    const id = r => r.chain + '|' + r.num + r.ins + '|' + r.comp;
    if (id(p) > id(q)) { [p, q] = [q, p]; atoms = atoms && [atoms[1], atoms[0]]; }
    [p, q].forEach(r => { const c = this.chains.get(r.chain) || this.chains.set(r.chain, new Set()).get(r.chain); c.add(id(r)); });
    const k = id(p) + '~' + id(q), e = this.map.get(k) || this.map.set(k, { p, q, n: 0, types: new Set(), d: Infinity, at: new Set() }).get(k);
    // PISA lists an atom pair again under each kind of bond it takes part in: count it once
    const ak = atoms && atoms.every(Boolean) ? atoms.join('~') : '#' + e.at.size;
    if (!e.at.has(ak)) { e.at.add(ak); e.n++; }
    e.types.add(type); if (d > 0) e.d = Math.min(e.d, d);
  };
  Report.prototype.done = function (areas) {
    const pairs = [...this.map.values()].map(e => ({ p: e.p, q: e.q, n: e.n, d: isFinite(e.d) ? e.d : undefined, types: RANK.filter(t => e.types.has(t)) }));
    if (!pairs.length) throw new Error(`no contacts between chains in this ${this.kind} report`);
    pairs.sort((a, b) => a.p.num - b.p.num || a.q.num - b.q.num);
    return { kind: this.kind, pairs, chains: [...this.chains].map(([id, set]) => ({ id, nres: set.size })), areas: areas || [] };
  };
  const residue = (chain, num, ins, comp) => ({ chain: String(chain || '_').trim(), num: parseInt(num, 10), ins: /^[A-Za-z]$/.test(String(ins || '').trim()) ? String(ins).trim() : '', comp: String(comp || '').trim().toUpperCase() });

  // PISA from PDBe: its JSON service, or the XML of the older server and of CCP4
  const isPisa = o => !!o && typeof o === 'object' && Object.values(o).some(e => e && e.assembly && Array.isArray(e.assembly.interfaces));
  function pisaJSON(o) {
    const R = new Report('PISA'), areas = [];
    const KIND = { other_bonds: 'Other', hydrogen_bonds: 'H-bond', salt_bridges: 'Salt bridge', disulfide_bonds: 'Disulfide', covalent_bonds: 'Covalent' };
    Object.values(o).filter(e => e && e.assembly && Array.isArray(e.assembly.interfaces)).forEach(e => e.assembly.interfaces.forEach(f => {
      if (f.molecules && f.molecules.length === 2) areas.push([f.molecules[0].chain_id, f.molecules[1].chain_id, +f.interface_area]);
      for (const k in KIND) {
        const b = f[k]; if (!b || !Array.isArray(b.atom_site_1_chains)) continue;
        const r = (s, i) => residue(b[`atom_site_${s}_chains`][i], b[`atom_site_${s}_seq_nums`][i], (b[`atom_site_${s}_inscodes`] || [])[i], b[`atom_site_${s}_residues`][i]);
        const at = (s, i) => String((b[`atom_site_${s}_label_atom_ids`] || [])[i] || '').trim();
        b.atom_site_1_chains.forEach((_, i) => R.add(r(1, i), r(2, i), KIND[k], +(b.bond_distances || [])[i], [at(1, i), at(2, i)]));
      }
    }));
    return R.done(areas);
  }
  function pisaXML(doc) {
    const R = new Report('PISA'), areas = [];
    all(doc, 'interface').forEach(f => {
      const mol = kidsOf(f, 'molecule').map(m => txt(m, 'chain_id'));
      if (mol.length === 2) areas.push([mol[0], mol[1], +txt(f, 'int_area')]);
      [['h-bonds', 'H-bond'], ['salt-bridges', 'Salt bridge'], ['ss-bonds', 'Disulfide'], ['cov-bonds', 'Covalent']].forEach(([tag, type]) => kidsOf(kid(f, tag), 'bond').forEach(b => {
        const r = s => residue(txt(b, 'chain-' + s), txt(b, 'seqnum-' + s), txt(b, 'inscode-' + s), txt(b, 'res-' + s));
        R.add(r(1), r(2), type, +txt(b, 'dist'), [txt(b, 'atname-1'), txt(b, 'atname-2')]);
      }));
    });
    return R.done(areas);
  }
  function plipXML(doc) {
    const R = new Report('PLIP');
    const KIND = { hydrophobic_interaction: 'Hydrophobic', hydrogen_bond: 'H-bond', water_bridge: 'Water bridge', salt_bridge: 'Salt bridge', pi_stack: 'Pi-stacking', pi_cation_interaction: 'Pi-cation', halogen_bond: 'Halogen bond', metal_complex: 'Metal' };
    const POLYMER = /^(PEPTIDE|RNA|DNA|DNA\/RNA|INTRA|POLYMER)/i;
    all(doc, 'bindingsite').forEach(s => {
      const type = txt(kid(s, 'identifiers'), 'ligtype');
      for (const k in KIND) all(s, k).forEach(b => {
        const comp = txt(b, 'restype_lig'), ch = txt(b, 'reschain_lig') || '_';
        // small molecules become units of their own (chain·code), as when a structure is read
        const lig = residue(POLYMER.test(type) ? ch : ch + '\u00b7' + comp, txt(b, 'resnr_lig'), '', comp);
        R.add(residue(txt(b, 'reschain'), txt(b, 'resnr'), '', txt(b, 'restype')), lig, KIND[k], +txt(b, 'dist', 'dist_d-a', 'centdist'));
      });
    });
    return R.done();
  }
  function report(text) {
    if (/^\s*\{/.test(text)) { const o = JSON.parse(text); if (isPisa(o)) return pisaJSON(o); throw new Error('not a PISA report'); }
    if (/<bindingsite[\s>]/i.test(text)) return plipXML(xml(text));
    if (/<(pdb_|pisa_)?interfaces?>/i.test(text)) return pisaXML(xml(text));
    throw new Error('not a PISA or PLIP report');
  }
  // roles for a report read on its own: the ligand with most contacts, or the two chains of the largest interface
  function reportRoles(rep) {
    const n = new Map(); rep.pairs.forEach(x => { const k = [x.p.chain, x.q.chain].sort().join('\u0001'); n.set(k, (n.get(k) || 0) + x.n); });
    const isLig = c => c.includes('\u00b7'), size = ([k, v]) => { const [a, b] = k.split('\u0001'), f = rep.areas.find(x => (x[0] === a && x[1] === b) || (x[0] === b && x[1] === a)); return f && f[2] > 0 ? f[2] : v; };
    const best = [...n].sort((x, y) => size(y) - size(x))[0][0].split('\u0001');
    const lig = best.find(isLig), role = new Map();
    if (lig) { role.set(lig, 'binder'); n.forEach((_, k) => { const [a, b] = k.split('\u0001'); if (a === lig) role.set(b, 'target'); if (b === lig) role.set(a, 'target'); }); }
    else { const nr = id => rep.chains.find(c => c.id === id).nres, [a, b] = nr(best[0]) >= nr(best[1]) ? best : [best[1], best[0]]; role.set(a, 'target'); role.set(b, 'binder'); }
    return rep.chains.map(c => ({ id: c.id, nres: c.nres, desc: '', seq: '', role: role.get(c.id) || 'ignore', name: isLig(c.id) ? c.id.split('\u00b7')[1] : 'Chain ' + c.id }));
  }
  function reportContacts(rep, assign) {
    const role = new Map(assign.map(a => [a.id, a.role]));
    if (!assign.some(a => a.role === 'binder') || !assign.some(a => a.role === 'target')) throw new Error('Set at least one binder chain and one target chain.');
    const list = [];
    rep.pairs.forEach(x => {
      const a = role.get(x.p.chain), b = role.get(x.q.chain);
      if (a === 'binder' && b === 'target') list.push({ b: x.p, t: x.q, n: x.n, d: x.d, types: x.types });
      else if (a === 'target' && b === 'binder') list.push({ b: x.q, t: x.p, n: x.n, d: x.d, types: x.types });
    });
    list.sort((x, y) => x.b.num - y.b.num || x.t.num - y.t.num);
    return Object.assign(window.ChordStruct.table(list, assign), { natom: list.reduce((s, x) => s + x.n, 0), buried: 0 });
  }

  // ---------- comparison ----------
  // residue pairs of two tables: { rows: [{ a, ar, b, br, w1, w2, status }], both, only1, only2 }
  function compare(rows1, rows2) {
    const m = new Map();
    [rows1, rows2].forEach((rs, i) => rs.forEach(r => {
      const k = [r.a, r.ar, r.b, r.br].join('\u0001'), e = m.get(k) || m.set(k, { a: r.a, ar: r.ar, b: r.b, br: r.br, w: [null, null] }).get(k);
      e.w[i] = (e.w[i] || 0) + r.w;
    }));
    const rows = [...m.values()].map(e => ({ a: e.a, ar: e.ar, b: e.b, br: e.br, w1: e.w[0], w2: e.w[1], status: e.w[0] === null ? 'second only' : e.w[1] === null ? 'first only' : 'both' }));
    const c = s => rows.filter(r => r.status === s).length;
    return { rows, both: c('both'), only1: c('first only'), only2: c('second only') };
  }

  // ---------- settings ----------
  // Settings come from files other people may have made, and colours and sizes go into the figure's markup:
  // keep only known settings of the right kind. spec: { def, range: {k:[lo,hi]}, options: {k:[…]}, colors: [k…] }
  function hex(c) {
    c = String(c); if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c.slice(1).replace(/./g, x => x + x).toLowerCase();
    return /^#[0-9a-f]{6}$/i.test(c) ? c : null;
  }
  const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
  const strs = a => (Array.isArray(a) ? uniq(a.filter(x => typeof x === 'string')) : []);
  // chains, symmetry copies and PDB code of a table: these end up in the PyMOL and ChimeraX scripts
  function origin(o) {
    const chains = {}, copies = {};
    if (isObj(o.chains)) Object.entries(o.chains).forEach(([n, a]) => { if (n !== '__proto__') chains[n] = strs(a).filter(c => /^[\w-]+(\u00b7\w+)?$/.test(c)); });
    if (isObj(o.copies)) Object.entries(o.copies).forEach(([n, c]) => { if (/^[\w-]+$/.test(n) && isObj(c) && /^\w+$/.test(c.ch) && Array.isArray(c.m) && c.m.length === 12 && c.m.every(x => typeof x === 'number' && isFinite(x))) copies[n] = { ch: c.ch, m: c.m }; });
    return { chains, copies, pdb: /^([0-9][A-Z0-9]{3}|pdb_[0-9a-z]{8})$/.test(o.pdb) ? o.pdb : '' };
  }
  function cleanSettings(o, spec) {
    if (!isObj(o) || !Object.keys(o).some(k => k in spec.def)) throw new Error('these are not BindChord settings');
    const S = JSON.parse(JSON.stringify(spec.def));
    for (const k in spec.def) {
      if (!Object.prototype.hasOwnProperty.call(o, k)) continue;
      const v = o[k], d = spec.def[k];
      if (spec.colors.includes(k)) S[k] = hex(v) || d;
      else if (spec.options[k]) S[k] = spec.options[k].includes(String(v)) ? String(v) : d;
      else if (typeof d === 'number') { if (typeof v === 'number' && isFinite(v)) { const [lo, hi] = spec.range[k] || [-Infinity, Infinity]; S[k] = Math.min(hi, Math.max(lo, v)); } }
      else if (typeof d === 'boolean') { if (typeof v === 'boolean') S[k] = v; }
      else if (typeof d === 'string') { if (typeof v === 'string') S[k] = v; }
    }
    if (isObj(o.ents)) {
      S.ents = {};
      Object.entries(o.ents).forEach(([n, e]) => {
        if (!isObj(e) || n === '__proto__') return;
        S.ents[n] = { color: hex(e.color) || '#888888', exp: !!e.exp, label: typeof e.label === 'string' ? e.label : '' };
        if (typeof e.w === 'number' && e.w > 0 && e.w < 1000) S.ents[n].w = e.w;
      });
    }
    if (isObj(o.order)) S.order = { top: strs(o.order.top), bottom: strs(o.order.bottom) };
    S.hiddenTypes = strs(o.hiddenTypes);
    Object.assign(S, origin(o));
    S.cmp = isObj(o.cmp) && typeof o.cmp.data === 'string' ? { data: o.cmp.data, title: String(o.cmp.title || ''), src: String(o.cmp.src || ''), ...origin(o.cmp), mm: +o.cmp.mm >= 40 && +o.cmp.mm <= 190 ? +o.cmp.mm : 89 } : null;
    return S;
  }

  // PDB codes: 1abc, pdb_00001abc and the coming codes beyond four characters
  function pdbId(s) {
    s = String(s || '').trim(); let m;
    if ((m = /^(?:pdb_0000)?([0-9][a-z0-9]{3})$/i.exec(s))) return m[1].toUpperCase();
    return /^pdb_[0-9a-z]{8}$/i.test(s) ? s.toLowerCase() : '';
  }

  // ---------- label markup ----------
  // <i>, <b>, <sub>, <sup> as [{ text, i, b, size, shift }] with size relative and shift in label font sizes (up is negative)
  function runs(s) {
    const out = [];
    (function walk(t, st) {
      const m = /<(i|b|sub|sup)>([\s\S]*?)<\/\1>/.exec(t);
      if (!m) { if (t) out.push({ ...st, text: t }); return; }
      if (m.index) out.push({ ...st, text: t.slice(0, m.index) });
      const k = m[1];
      walk(m[2], k === 'i' || k === 'b' ? { ...st, [k]: true } : { ...st, size: st.size * 0.7, shift: st.shift + (k === 'sub' ? 0.2 : -0.35) * st.size });
      walk(t.slice(m.index + m[0].length), st);
    })(String(s), { i: false, b: false, size: 1, shift: 0 });
    return out;
  }

  window.ChordTable = { DEFAULT_TARGET, parse, number, sameTable, resInfo, report, isPisa, reportRoles, reportContacts, compare, cleanSettings, hex, pdbId, runs };
})();
