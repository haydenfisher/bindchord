/* Chord interaction map: structure reading and contact finding.
   Reads PDB and mmCIF text, finds inter-chain atom contacts within a cutoff,
   and classifies them approximately from geometry and atom types.
   Exposes window.ChordStruct = { parse, suggest, contacts }. */
(function () {
  'use strict';
  const AA = { ALA:'A', ARG:'R', ASN:'N', ASP:'D', CYS:'C', GLN:'Q', GLU:'E', GLY:'G', HIS:'H', ILE:'I', LEU:'L', LYS:'K', MET:'M', PHE:'F', PRO:'P', SER:'S', THR:'T', TRP:'W', TYR:'Y', VAL:'V',
    MSE:'M', SEC:'U', PYL:'O', HSD:'H', HSE:'H', HSP:'H', HID:'H', HIE:'H', HIP:'H', CYX:'C', ASH:'D', GLH:'E', LYN:'K' };
  const WATER = new Set(['HOH', 'WAT', 'DOD', 'H2O', 'TIP', 'TIP3', 'SOL']);
  // common crystallisation and buffer additives, excluded from contacts (glycans and real ligands are kept)
  const ADDITIVE = new Set(('GOL EDO PEG PGE PG4 1PE P6G 2PE 12P 15P PE4 PE5 PE8 P33 7PE MPD PGO PGR DMS SO4 PO4 PI ACT ACY FMT TRS EPE MES ' +
    'HEPES BME CIT FLC MLI MLA TAR SIN IMD IOD BR CL NA K LI CS RB MG CA SR BA NO3 NH4 SCN AZI DTT TLA ' +
    'BTB B3P NHE CXS IPA MOH EOH ETF PEU P4C DIO OXY UNX UNL').split(' '));
  const POS = { LYS: ['NZ'], ARG: ['NH1', 'NH2', 'NE'] };
  const NEG = { ASP: ['OD1', 'OD2'], GLU: ['OE1', 'OE2'] };
  const BACKBONE = new Set(['N', 'CA', 'C', 'O', 'OXT']);
  const TYPES = ['Other', 'Hydrophobic', 'H-bond', 'Salt bridge']; // priority order, lowest first

  function Builder() {
    this.x = []; this.y = []; this.z = []; this.res = []; this.flag = [];
    this.residues = []; this.rmap = new Map(); this.chains = new Map();
  }
  Builder.prototype.add = function (a) {
    let el = (a.el || '').toUpperCase();
    if (!el) el = (a.name.replace(/^[\d\s]+/, '')[0] || '').toUpperCase();
    if (el === 'H' || el === 'D') return;
    const chain = a.chain || '_';
    const key = chain + '\u0001' + a.num + '\u0001' + a.ins + '\u0001' + a.comp;
    let ri = this.rmap.get(key);
    if (ri === undefined) {
      ri = this.residues.length; this.rmap.set(key, ri);
      const std = a.comp in AA;
      this.residues.push({ chain, num: a.num, ins: a.ins, comp: a.comp, std, water: WATER.has(a.comp), additive: ADDITIVE.has(a.comp), het: !std });
      let c = this.chains.get(chain);
      if (!c) { c = { id: chain, entity: a.entity || '', nres: 0, natoms: 0, seq: '' }; this.chains.set(chain, c); }
      if (std) { c.nres++; if (c.seq.length < 12) c.seq += AA[a.comp]; if (!c.entity && a.entity) c.entity = a.entity; }
    }
    this.chains.get(chain).natoms++;
    let f = 0;
    if (el === 'N' || el === 'O') f |= 1;
    if (POS[a.comp] && POS[a.comp].includes(a.name)) f |= 2;
    if (NEG[a.comp] && NEG[a.comp].includes(a.name)) f |= 4;
    if (el === 'C' && !BACKBONE.has(a.name)) f |= 8;
    this.x.push(a.x); this.y.push(a.y); this.z.push(a.z); this.res.push(ri); this.flag.push(f);
  };
  Builder.prototype.done = function (desc, format) {
    const chains = [...this.chains.values()].filter(c => c.natoms > 0);
    chains.forEach(c => { c.desc = (c.entity && desc[c.entity]) || desc['chain:' + c.id] || ''; });
    return { format, chains, residues: this.residues, natoms: this.x.length,
      x: Float32Array.from(this.x), y: Float32Array.from(this.y), z: Float32Array.from(this.z),
      res: Int32Array.from(this.res), flag: Uint8Array.from(this.flag) };
  };

  function parsePDB(text) {
    const b = new Builder(), lines = text.split(/\r?\n/);
    let compnd = '', altSeen = '';
    for (const line of lines) {
      const rec = line.slice(0, 6);
      if (rec === 'ENDMDL') break;
      if (rec === 'COMPND') { compnd += line.slice(10).trimEnd() + ' '; continue; }
      if (rec !== 'ATOM  ' && rec !== 'HETATM') continue;
      const alt = line[16] || ' ';
      if (alt !== ' ') { if (!altSeen) altSeen = alt; if (alt !== altSeen) continue; }
      const num = parseInt(line.slice(22, 26), 10);
      if (isNaN(num)) continue;
      b.add({ name: line.slice(12, 16).trim(), comp: line.slice(17, 21).trim(), chain: (line[21] || ' ').trim(),
        num, ins: (line[26] || ' ').trim(), x: +line.slice(30, 38), y: +line.slice(38, 46), z: +line.slice(46, 54),
        el: line.slice(76, 78).trim() });
    }
    // COMPND: MOL_ID / MOLECULE / CHAIN records give names per chain
    const desc = {}; let mol = '';
    compnd.split(';').forEach(tok => {
      const m = tok.match(/^\s*([A-Z_]+)\s*:\s*(.*)$/); if (!m) return;
      if (m[1] === 'MOLECULE') mol = m[2].trim();
      if (m[1] === 'CHAIN') m[2].split(',').forEach(c => { desc['chain:' + c.trim()] = mol; });
    });
    return b.done(desc, 'PDB');
  }

  const TOK = /'(.*?)'(?=\s|$)|"(.*?)"(?=\s|$)|(\S+)/g;
  function tokens(line) {
    if (line.indexOf("'") < 0 && line.indexOf('"') < 0) return line.trim().split(/\s+/);
    const out = []; let m; TOK.lastIndex = 0;
    while ((m = TOK.exec(line))) out.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]);
    return out;
  }
  function parseCIF(text) {
    const lines = text.split(/\r?\n/), n = lines.length, b = new Builder(), entDesc = {};
    const blank = v => (v === '.' || v === '?' ? '' : v);
    let i = 0;
    // read tokens across lines, including ;-delimited text fields
    function readValues(count, stopAtTag) {
      const vals = [];
      while (i < n && vals.length < count) {
        const line = lines[i];
        if (line[0] === ';') { let t = line.slice(1); i++; while (i < n && lines[i][0] !== ';') t += '\n' + lines[i++]; i++; vals.push(t.trim()); continue; }
        const tr = line.trim();
        if (!tr || tr[0] === '#') { i++; continue; }
        if (stopAtTag && (tr[0] === '_' || tr === 'loop_' || tr.startsWith('data_'))) break;
        vals.push(...tokens(line)); i++;
      }
      return vals;
    }
    let model = null, altSeen = '';
    while (i < n) {
      const tr = lines[i].trim();
      if (tr === 'loop_') {
        i++; const fields = [];
        while (i < n && lines[i].trim()[0] === '_') fields.push(lines[i++].trim());
        const cat = (fields[0] || '').split('.')[0];
        const nf = fields.length;
        if (cat === '_atom_site') {
          const f = name => fields.indexOf('_atom_site.' + name);
          const F = { grp: f('group_PDB'), el: f('type_symbol'), an: f('auth_atom_id'), lan: f('label_atom_id'), alt: f('label_alt_id'),
            comp: f('auth_comp_id'), lcomp: f('label_comp_id'), ch: f('auth_asym_id'), lch: f('label_asym_id'), ent: f('label_entity_id'),
            num: f('auth_seq_id'), lnum: f('label_seq_id'), ins: f('pdbx_PDB_ins_code'), x: f('Cartn_x'), y: f('Cartn_y'), z: f('Cartn_z'), mdl: f('pdbx_PDB_model_num') };
          const get = (v, a, bk) => blank(a >= 0 ? v[a] : bk >= 0 ? v[bk] : '');
          let buf = [];
          while (i < n) {
            const line = lines[i], t0 = line.trim();
            if (!t0 || t0[0] === '#') { i++; if (t0[0] === '#') break; continue; }
            if (t0[0] === '_' || t0 === 'loop_' || t0.startsWith('data_')) break;
            const tk = tokens(line); i++;
            buf = buf.length ? buf.concat(tk) : tk;
            if (buf.length < nf) continue;
            const v = buf; buf = [];
            if (F.mdl >= 0) { if (model === null) model = v[F.mdl]; else if (v[F.mdl] !== model) continue; }
            const alt = get(v, F.alt);
            if (alt) { if (!altSeen) altSeen = alt; if (alt !== altSeen) continue; }
            const num = parseInt(get(v, F.num, F.lnum), 10);
            if (isNaN(num)) continue;
            b.add({ name: get(v, F.an, F.lan), comp: get(v, F.comp, F.lcomp), chain: get(v, F.ch, F.lch), num,
              ins: get(v, F.ins), x: +v[F.x], y: +v[F.y], z: +v[F.z], el: get(v, F.el), entity: get(v, F.ent) });
          }
        } else if (cat === '_entity') {
          const id = fields.indexOf('_entity.id'), de = fields.indexOf('_entity.pdbx_description');
          const vals = readValues(Infinity, true);
          for (let k = 0; k + nf <= vals.length; k += nf) if (id >= 0 && de >= 0) entDesc[vals[k + id]] = blank(vals[k + de]);
        } else {
          // skip other loops without tokenising them
          while (i < n) {
            const t0 = lines[i].trim();
            if (lines[i][0] === ';') { i++; while (i < n && lines[i][0] !== ';') i++; i++; continue; }
            if (t0[0] === '_' || t0 === 'loop_' || t0.startsWith('data_')) break;
            i++;
          }
        }
        continue;
      }
      if (tr.startsWith('_entity.id') || tr.startsWith('_entity.pdbx_description')) {
        // single-entity files store _entity as key-value pairs
        const tk = tokens(lines[i]); i++;
        const val = tk.length > 1 ? tk.slice(1).join(' ') : readValues(1, false)[0];
        if (tr.startsWith('_entity.id')) entDesc.__id = val; else entDesc.__desc = val;
        continue;
      }
      if (tr[0] === ';') { i++; while (i < n && lines[i][0] !== ';') i++; i++; continue; }
      i++;
    }
    if (entDesc.__id && entDesc.__desc !== undefined) entDesc[entDesc.__id] = blank(entDesc.__desc);
    return b.done(entDesc, 'mmCIF');
  }

  function parse(text, name) {
    const isCif = /\.(cif|mmcif)$/i.test(name || '') || (/^\s*data_/m.test(text.slice(0, 2000)) && text.indexOf('_atom_site.') >= 0);
    const st = isCif ? parseCIF(text) : parsePDB(text);
    if (!st.natoms) throw new Error('no atoms found');
    return st;
  }

  // ---- spatial grid ----
  function Grid(st, idx, cell) {
    this.cell = cell; this.map = new Map(); this.st = st;
    for (const a of idx) {
      const k = this.key(Math.floor(st.x[a] / cell), Math.floor(st.y[a] / cell), Math.floor(st.z[a] / cell));
      const l = this.map.get(k); if (l) l.push(a); else this.map.set(k, [a]);
    }
  }
  Grid.prototype.key = (i, j, k) => ((i + 2048) * 4096 + (j + 2048)) * 4096 + (k + 2048);
  Grid.prototype.near = function (a, r2, fn) {
    const st = this.st, c = this.cell, x = st.x[a], y = st.y[a], z = st.z[a];
    const i0 = Math.floor(x / c), j0 = Math.floor(y / c), k0 = Math.floor(z / c);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (let k = k0 - 1; k <= k0 + 1; k++) {
      const l = this.map.get(this.key(i, j, k)); if (!l) continue;
      for (const bIdx of l) {
        const dx = st.x[bIdx] - x, dy = st.y[bIdx] - y, dz = st.z[bIdx] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 <= r2) fn(bIdx, d2);
      }
    }
  };
  function atomsOf(st, chainSet, opt) {
    const out = [];
    for (let a = 0; a < st.natoms; a++) {
      const r = st.residues[st.res[a]];
      if (!chainSet.has(r.chain)) continue;
      if (r.water ? !opt.water : r.additive ? !opt.additives : (r.het && !opt.het)) continue;
      out.push(a);
    }
    return out;
  }

  const BINDERISH = /heavy|light|kappa|lambda|\bfab\b|f\(ab|antibody|nanobody|\bvhh\b|scfv|\bfv\b|\bigg\d?\b|darpin|affibody|monobody|binder/i;
  function shortName(desc, id) {
    const s = (desc || '').replace(/\s*[,(-]?\s*\b(heavy|light|kappa|lambda)\b.*$/i, '').trim();
    return s || (desc ? desc : 'Chain ' + id);
  }
  // Suggest roles and names; keeps one copy of each molecule (the copy that touches the others most)
  function suggest(st) {
    const chains = st.chains.filter(c => c.nres > 0 || c.natoms > 20);
    const isB = chains.map(c => BINDERISH.test(c.desc));
    let role = chains.map((c, k) => (isB[k] ? 'binder' : 'target'));
    if (!isB.some(Boolean) && chains.length > 1) {
      const big = chains.reduce((m, c, k) => (c.nres > chains[m].nres ? k : m), 0);
      role = chains.map((c, k) => (k === big ? 'target' : 'binder'));
    }
    const ent = c => c.entity || c.desc || ('chain:' + c.id);
    const byEnt = new Map();
    chains.forEach((c, k) => { const e = ent(c); if (!byEnt.has(e)) byEnt.set(e, []); byEnt.get(e).push(k); });
    const keep = new Set();
    if ([...byEnt.values()].some(l => l.length > 1)) {
      // greedy: start from the first chain, then for each molecule pick the copy closest to those kept
      const ca = [];
      for (let a = 0; a < st.natoms; a++) { const r = st.residues[st.res[a]]; if (r.std && (st.flag[a] & 8) === 0) ca.push(a); }
      const chainAtoms = new Map(chains.map(c => [c.id, []]));
      ca.forEach(a => { const l = chainAtoms.get(st.residues[st.res[a]].chain); if (l && l.length < 4000) l.push(a); });
      const groups = [...byEnt.values()];
      keep.add(groups[0][0]);
      for (const g of groups.slice(1)) {
        if (g.length === 1) { keep.add(g[0]); continue; }
        const keptIdx = [...keep].flatMap(k => chainAtoms.get(chains[k].id));
        const grid = new Grid(st, keptIdx, 8);
        let best = g[0], bestN = -1;
        for (const k of g) {
          let cnt = 0; for (const a of chainAtoms.get(chains[k].id)) grid.near(a, 64, () => { cnt++; });
          if (cnt > bestN) { bestN = cnt; best = k; }
        }
        keep.add(best);
      }
    } else chains.forEach((c, k) => keep.add(k));
    return chains.map((c, k) => ({ id: c.id, desc: c.desc, nres: c.nres, natoms: c.natoms, seq: c.seq,
      role: keep.has(k) && c.nres > 0 ? role[k] : 'ignore', name: shortName(c.desc, c.id) }));
  }

  function label(st, ri, prefix) {
    const r = st.residues[ri];
    return (prefix ? r.chain + ':' : '') + (AA[r.comp] || r.comp) + r.num + r.ins;
  }
  // assign: [{id, role:'binder'|'target'|'ignore', name}]
  function contacts(st, assign, opt) {
    const cut = opt.cutoff || 4, r2 = cut * cut;
    const bA = assign.filter(a => a.role === 'binder'), tA = assign.filter(a => a.role === 'target');
    if (!bA.length || !tA.length) throw new Error('Set at least one binder chain and one target chain.');
    const nameOf = new Map(assign.map(a => [a.id, a.name.trim() || 'Chain ' + a.id]));
    const multi = new Map(); assign.forEach(a => { if (a.role !== 'ignore') { const k = a.role + nameOf.get(a.id); multi.set(k, (multi.get(k) || 0) + 1); } });
    const prefix = a => (multi.get(a.role + nameOf.get(a.id)) || 0) > 1;
    const roleOf = new Map(assign.map(a => [a.id, a]));
    const tAtoms = atomsOf(st, new Set(tA.map(a => a.id)), opt), bAtoms = atomsOf(st, new Set(bA.map(a => a.id)), opt);
    const grid = new Grid(st, tAtoms, Math.max(cut, 2));
    const pairs = new Map(); let natom = 0;
    for (const a of bAtoms) {
      const fa = st.flag[a];
      grid.near(a, r2, (t, d2) => {
        const ft = st.flag[t];
        let ty = 0;
        if (((fa & 2) && (ft & 4)) || ((fa & 4) && (ft & 2))) ty = 3;
        else if ((fa & 1) && (ft & 1) && d2 <= 12.25) ty = 2;
        else if ((fa & 8) && (ft & 8)) ty = 1;
        const k = st.res[a] * 4194304 + st.res[t];
        const p = pairs.get(k);
        if (p) { p.n++; if (ty > p.ty) p.ty = ty; } else pairs.set(k, { rb: st.res[a], rt: st.res[t], n: 1, ty });
        natom++;
      });
    }
    const rows = [...pairs.values()].map(p => {
      const cb = roleOf.get(st.residues[p.rb].chain), ct = roleOf.get(st.residues[p.rt].chain);
      return { binder: nameOf.get(cb.id), bres: label(st, p.rb, prefix(cb)), target: nameOf.get(ct.id), tres: label(st, p.rt, prefix(ct)), n: p.n, type: TYPES[p.ty],
        sort: [p.rb, p.rt] };
    }).sort((x, y) => x.binder.localeCompare(y.binder) || x.sort[0] - y.sort[0] || x.sort[1] - y.sort[1]);
    const q = s => (/[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
    const csv = 'binder,binder_residue,target,residue,contacts,type\n' + rows.map(r => [r.binder, r.bres, r.target, r.tres, r.n, r.type].map(v => q(String(v))).join(',')).join('\n');
    return { csv, npairs: rows.length, natom, binders: [...new Set(bA.map(a => nameOf.get(a.id)))], targets: [...new Set(tA.map(a => nameOf.get(a.id)))] };
  }

  window.ChordStruct = { parse, suggest, contacts, TYPES };
})();
