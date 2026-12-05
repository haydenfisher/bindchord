/* Chord interaction map: structure reading and contact finding.
   Reads PDB and mmCIF text, finds inter-chain atom contacts within a cutoff,
   and classifies them approximately from geometry and atom types.
   Exposes window.ChordStruct = { parse, suggest, contacts }. */
(function () {
  'use strict';
  const AA = { ALA:'A', ARG:'R', ASN:'N', ASP:'D', CYS:'C', GLN:'Q', GLU:'E', GLY:'G', HIS:'H', ILE:'I', LEU:'L', LYS:'K', MET:'M', PHE:'F', PRO:'P', SER:'S', THR:'T', TRP:'W', TYR:'Y', VAL:'V',
    MSE:'M', SEC:'U', PYL:'O', HSD:'H', HSE:'H', HSP:'H', HID:'H', HIE:'H', HIP:'H', CYX:'C', ASH:'D', GLH:'E', LYN:'K',
    SEP:'S', TPO:'T', PTR:'Y', HYP:'P', MLY:'K', M3L:'K', ALY:'K', CSO:'C', CSD:'C', CME:'C', OCS:'C', KCX:'K', LLP:'K', PCA:'E', NLE:'L', ABA:'A' };
  const NUC = { DA:'A', DC:'C', DG:'G', DT:'T', DU:'U', DI:'I', A:'A', C:'C', G:'G', U:'U', I:'I', PSU:'U', '5MC':'C', '5MU':'U', OMG:'G', OMC:'C', '1MA':'A', '2MG':'G', M2G:'G', '7MG':'G', H2U:'U' };
  // glycans stay with the chain they are attached to; other non-polymer residues become ligands of their own
  const GLYCAN = new Set('NAG NDG MAN BMA FUC FUL GAL GLA GLC BGC SIA NGA A2G XYS XYP FUC GCU IDS SGN'.split(' '));
  const PHOS = new Set(['OP1', 'OP2', 'O1P', 'O2P', 'OP3', 'O3P']);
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
    this.x = []; this.y = []; this.z = []; this.res = []; this.flag = []; this.b = [];
    this.residues = []; this.rmap = new Map(); this.chains = new Map();
  }
  Builder.prototype.add = function (a) {
    let el = (a.el || '').toUpperCase();
    if (!el) el = (a.name.replace(/^[\d\s]+/, '')[0] || '').toUpperCase();
    if (el === 'H' || el === 'D') return;
    const comp = a.comp, aa = comp in AA, nuc = comp in NUC, water = WATER.has(comp), additive = ADDITIVE.has(comp);
    const lig = !aa && !nuc && !water && !additive && !GLYCAN.has(comp);
    const chain = (a.chain || '_') + (lig ? '\u00b7' + comp : '');
    const key = chain + '\u0001' + a.num + '\u0001' + a.ins + '\u0001' + comp;
    let ri = this.rmap.get(key);
    if (ri === undefined) {
      ri = this.residues.length; this.rmap.set(key, ri);
      this.residues.push({ chain, num: a.num, ins: a.ins, comp, std: aa || nuc, water, additive, het: !aa && !nuc });
      let c = this.chains.get(chain);
      if (!c) { c = { id: chain, entity: lig ? '' : a.entity || '', nres: 0, natoms: 0, seq: '', naa: 0, nnuc: 0, dna: 0, lig, comp: lig ? comp : '' }; this.chains.set(chain, c); }
      if (aa || nuc) {
        c.nres++; if (aa) c.naa++; else { c.nnuc++; if (comp[0] === 'D') c.dna++; }
        if (c.seq.length < 12) c.seq += aa ? AA[comp] : NUC[comp];
        if (!c.entity && a.entity) c.entity = a.entity;
      } else if (lig) { c.nres++; if (!c.ligEntity && a.entity) c.ligEntity = a.entity; }
    }
    this.chains.get(chain).natoms++;
    let f = 0;
    if (el === 'N' || el === 'O') f |= 1;
    if ((POS[comp] && POS[comp].includes(a.name))) f |= 2;
    if ((NEG[comp] && NEG[comp].includes(a.name)) || (nuc && PHOS.has(a.name))) f |= 4;
    if (el === 'C' && !BACKBONE.has(a.name) && a.name.indexOf("'") < 0 && a.name.indexOf('*') < 0) f |= 8;
    this.x.push(a.x); this.y.push(a.y); this.z.push(a.z); this.res.push(ri); this.flag.push(f); this.b.push(isFinite(a.b) ? a.b : 0);
  };
  Builder.prototype.done = function (desc, format) {
    const chains = [...this.chains.values()].filter(c => c.natoms > 0);
    chains.forEach(c => {
      c.kind = c.lig ? 'ligand' : c.nnuc > c.naa ? (c.dna * 2 >= c.nnuc ? 'DNA' : 'RNA') : c.naa ? 'protein' : 'other';
      c.desc = c.lig ? (desc['het:' + c.comp] || (c.ligEntity && desc[c.ligEntity]) || '') : (c.entity && desc[c.entity]) || desc['chain:' + c.id] || '';
    });
    return { format, chains, residues: this.residues, natoms: this.x.length,
      x: Float32Array.from(this.x), y: Float32Array.from(this.y), z: Float32Array.from(this.z),
      res: Int32Array.from(this.res), flag: Uint8Array.from(this.flag), b: Float32Array.from(this.b) };
  };

  function parsePDB(text) {
    const b = new Builder(), lines = text.split(/\r?\n/), hetnam = {};
    let compnd = '', altSeen = '';
    for (const line of lines) {
      const rec = line.slice(0, 6);
      if (rec === 'ENDMDL') break;
      if (rec === 'COMPND') { compnd += line.slice(10).trimEnd() + ' '; continue; }
      if (rec === 'HETNAM') { const c = line.slice(11, 14).trim(); hetnam[c] = ((hetnam[c] || '') + line.slice(15).trim()).replace(/-\s*$/, '-'); continue; }
      if (rec !== 'ATOM  ' && rec !== 'HETATM') continue;
      const alt = line[16] || ' ';
      if (alt !== ' ') { if (!altSeen) altSeen = alt; if (alt !== altSeen) continue; }
      const num = parseInt(line.slice(22, 26), 10);
      if (isNaN(num)) continue;
      b.add({ name: line.slice(12, 16).trim(), comp: line.slice(17, 21).trim(), chain: (line[21] || ' ').trim(),
        num, ins: (line[26] || ' ').trim(), x: +line.slice(30, 38), y: +line.slice(38, 46), z: +line.slice(46, 54),
        el: line.slice(76, 78).trim(), b: parseFloat(line.slice(60, 66)) });
    }
    // COMPND: MOL_ID / MOLECULE / CHAIN records give names per chain
    const desc = {}; let mol = '';
    compnd.split(';').forEach(tok => {
      const m = tok.match(/^\s*([A-Z_]+)\s*:\s*(.*)$/); if (!m) return;
      if (m[1] === 'MOLECULE') mol = m[2].trim();
      if (m[1] === 'CHAIN') m[2].split(',').forEach(c => { desc['chain:' + c.trim()] = mol; });
    });
    for (const c in hetnam) desc['het:' + c] = hetnam[c];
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
            num: f('auth_seq_id'), lnum: f('label_seq_id'), ins: f('pdbx_PDB_ins_code'), x: f('Cartn_x'), y: f('Cartn_y'), z: f('Cartn_z'), mdl: f('pdbx_PDB_model_num'), b: f('B_iso_or_equiv') };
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
              ins: get(v, F.ins), x: +v[F.x], y: +v[F.y], z: +v[F.z], el: get(v, F.el), entity: get(v, F.ent), b: F.b >= 0 ? parseFloat(v[F.b]) : NaN });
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
    // predicted models (AlphaFold, Boltz, Chai…) store per-atom confidence (pLDDT) in the B-factor column
    const head = text.slice(0, 200000);
    const hint = /alphafold|colabfold|boltz|chai[-_ ]?1|openfold|rosettafold|esmfold|_ma_qa_metric|_ma_model_list/i.test(head);
    const expt = /^(CRYST1|EXPDTA)|^_exptl\.method|^_cell\.length_a|^_refine\./m.test(head);
    let lo = Infinity, hi = -Infinity; for (let a = 0; a < st.natoms; a++) { const v = st.b[a]; if (v < lo) lo = v; if (v > hi) hi = v; }
    st.pred = { likely: hint || (!expt && lo >= 0 && hi <= 100 && hi > lo), scale: hi <= 1.0001 ? 100 : 1 };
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
      // assigned ligand units are always included; the het option covers glycans on polymer chains
      if (r.water ? !opt.water : r.additive ? !opt.additives : (r.het && !opt.het && r.chain.indexOf('\u00b7') < 0)) continue;
      if (opt.minConf > 0 && st.b[a] * ((st.pred && st.pred.scale) || 1) < opt.minConf) continue;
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
  function shortLigand(c) { return c.comp; }
  // Suggest roles and names. Keeps one copy of each molecule (the copy that touches the others most),
  // plus extra copies that contact the kept partners as much (homodimers, palindromic DNA strands).
  function suggest(st) {
    const units = st.chains.filter(c => (c.lig ? c.natoms >= 6 : c.nres > 0));
    const polymer = units.filter(c => !c.lig), prot = polymer.filter(c => c.kind === 'protein'), nucl = polymer.filter(c => c.kind === 'DNA' || c.kind === 'RNA');
    const role = new Map();
    const binderish = prot.filter(c => BINDERISH.test(c.desc));
    const entKey = c => (c.lig ? 'lig:' + c.comp : c.entity || c.desc || 'chain:' + c.id);
    if (binderish.length) {
      polymer.forEach(c => role.set(c.id, binderish.includes(c) ? 'binder' : 'target'));
    } else if (nucl.length && prot.length) {
      polymer.forEach(c => role.set(c.id, c.kind === 'protein' ? 'binder' : 'target'));
    } else if (new Set(polymer.map(entKey)).size <= 1 && units.some(c => c.lig)) {
      polymer.forEach(c => role.set(c.id, 'target'));
      // the largest kind of ligand binds; small ones (fragments, ions left over) are ignored
      const ligs = units.filter(c => c.lig), big = Math.max(...ligs.map(c => c.natoms / c.nres));
      ligs.forEach(c => role.set(c.id, c.natoms / c.nres >= Math.max(8, big * 0.5) ? 'binder' : 'ignore'));
    } else if (polymer.length > 1) {
      const big = polymer.reduce((m, c) => (c.nres > m.nres ? c : m), polymer[0]);
      polymer.forEach(c => role.set(c.id, entKey(c) === entKey(big) ? 'target' : 'binder'));
    } else polymer.forEach(c => role.set(c.id, 'target'));
    units.forEach(c => { if (!role.has(c.id)) role.set(c.id, 'ignore'); });

    // copy selection over the units that have a role
    const active = units.filter(c => role.get(c.id) !== 'ignore');
    const groups = new Map();
    active.forEach(c => { const e = entKey(c); if (!groups.has(e)) groups.set(e, []); groups.get(e).push(c); });
    const keep = new Set();
    if ([...groups.values()].some(g => g.length > 1)) {
      const atoms = new Map(active.map(c => [c.id, []]));
      for (let a = 0; a < st.natoms; a++) {
        const r = st.residues[st.res[a]], l = atoms.get(r.chain);
        if (l && l.length < 4000 && (r.het || (st.flag[a] & 8) === 0)) l.push(a);
      }
      const touch = (c, set) => {
        const idx = [...set].filter(u => u !== c).flatMap(u => atoms.get(u.id)); if (!idx.length) return 0;
        const grid = new Grid(st, idx, 8); let n = 0; for (const a of atoms.get(c.id)) grid.near(a, 64, () => { n++; }); return n;
      };
      const order = [...groups.values()].sort((g1, g2) => (role.get(g1[0].id) === 'binder' ? -1 : 0) - (role.get(g2[0].id) === 'binder' ? -1 : 0));
      keep.add(order[0][0]);
      for (const g of order.slice(1)) {
        let best = g[0], bestN = -1;
        for (const c of g) { const n = touch(c, keep); if (n > bestN) { bestN = n; best = c; } }
        keep.add(best);
      }
      // extra copies that touch the kept molecules of the other role about as much as the kept copy does
      for (const g of order) {
        if (g.length < 2) continue;
        const kept = g.find(c => keep.has(c)), other = new Set([...keep].filter(c => role.get(c.id) !== role.get(kept.id)));
        const ref = touch(kept, other);
        g.forEach(c => { if (!keep.has(c) && ref > 0 && touch(c, other) >= 0.4 * ref) keep.add(c); });
      }
    } else active.forEach(c => keep.add(c));
    const nameOf = c => c.lig ? shortLigand(c) : c.kind === 'DNA' || c.kind === 'RNA' ? (c.desc && c.desc.length <= 24 && !/^(5'|DNA \(|RNA \()/.test(c.desc) ? c.desc : c.kind) : shortName(c.desc, c.id);
    return units.map(c => ({ id: c.id, desc: c.desc, nres: c.nres, natoms: c.natoms, seq: c.seq, kind: c.kind,
      role: keep.has(c) ? role.get(c.id) : 'ignore', name: nameOf(c) }));
  }

  function label(st, ri, prefix) {
    const r = st.residues[ri];
    return (prefix ? r.chain.split('\u00b7')[0] + ':' : '') + (AA[r.comp] || NUC[r.comp] || r.comp) + r.num + r.ins;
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
        if (p) { p.n++; if (ty > p.ty) p.ty = ty; p.tm |= 1 << ty; if (d2 < p.d2) p.d2 = d2; } else pairs.set(k, { rb: st.res[a], rt: st.res[t], n: 1, ty, tm: 1 << ty, d2 });
        natom++;
      });
    }
    const rows = [...pairs.values()].map(p => {
      const cb = roleOf.get(st.residues[p.rb].chain), ct = roleOf.get(st.residues[p.rt].chain);
      const rb = st.residues[p.rb], rt = st.residues[p.rt];
      return { binder: nameOf.get(cb.id), bres: label(st, p.rb, prefix(cb)), target: nameOf.get(ct.id), tres: label(st, p.rt, prefix(ct)), n: p.n, type: TYPES[p.ty],
        types: [3, 2, 1, 0].filter(t => p.tm & (1 << t)).map(t => TYPES[t]).join('; '), dmin: Math.sqrt(p.d2).toFixed(2),
        bch: rb.chain.split('\u00b7')[0], bresn: rb.comp, tch: rt.chain.split('\u00b7')[0], tresn: rt.comp, sort: [p.rb, p.rt] };
    }).sort((x, y) => x.binder.localeCompare(y.binder) || x.sort[0] - y.sort[0] || x.sort[1] - y.sort[1]);
    const q = s => (/[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
    // the first six columns drive the figure; the rest feed the supplementary table and the PyMOL/ChimeraX scripts
    const csv = 'binder,binder_residue,target,residue,contacts,type,all_types,min_distance,binder_chain,binder_resn,target_chain,target_resn\n' +
      rows.map(r => [r.binder, r.bres, r.target, r.tres, r.n, r.type, r.types, r.dmin, r.bch, r.bresn, r.tch, r.tresn].map(v => q(String(v))).join(',')).join('\n');
    return { csv, npairs: rows.length, natom, binders: [...new Set(bA.map(a => nameOf.get(a.id)))], targets: [...new Set(tA.map(a => nameOf.get(a.id)))] };
  }

  window.ChordStruct = { parse, suggest, contacts, TYPES };
})();
