/* BindChord: structure reading and contact finding.
   Reads PDB and mmCIF text, finds inter-chain atom contacts within a cutoff,
   classifies them approximately from geometry and atom types, measures buried area,
   and builds biological assemblies.
   Exposes window.ChordStruct = { parse, assembly, suggest, contacts, table, one }. */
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
  const POS = { LYS: ['NZ'], ARG: ['NH1', 'NH2', 'NE'], HIS: ['ND1', 'NE2'] };
  // hydrogen-bond roles: N gives and O accepts, except for these (D gives, A accepts, B both, - neither)
  const HB = { 'SER OG':'B', 'THR OG1':'B', 'TYR OH':'B', 'HIS ND1':'B', 'HIS NE2':'B', 'PRO N':'-', 'HYP N':'-', 'HYP OD1':'B' };
  const HBNUC = { A: 'N1 N3 N7', G: 'N3 N7', C: 'N3', I: 'N3 N7' }; // ring nitrogens that accept; O2' does both
  const NEG = { ASP: ['OD1', 'OD2'], GLU: ['OE1', 'OE2'] };
  const BACKBONE = new Set(['N', 'CA', 'C', 'O', 'OXT']);
  const TYPES = ['Other', 'Hydrophobic', 'H-bond', 'Salt bridge']; // priority order, lowest first
  // van der Waals radii (Bondi) for buried areas
  const RADII = { C: 1.7, N: 1.55, O: 1.52, S: 1.8, P: 1.8, F: 1.47, CL: 1.75, BR: 1.85, I: 1.98, SE: 1.9 };
  const one = comp => AA[comp] || NUC[comp] || comp;

  function Builder() {
    this.x = []; this.y = []; this.z = []; this.res = []; this.flag = []; this.b = []; this.rad = [];
    this.residues = []; this.rmap = new Map(); this.chains = new Map();
  }
  Builder.prototype.add = function (a) {
    let el = (a.el || '').toUpperCase();
    if (!el) el = (a.name.replace(/^[\d\s]+/, '')[0] || '').toUpperCase();
    if (el === 'H' || el === 'D') return;
    const comp = a.comp, aa = comp in AA, nuc = comp in NUC, water = WATER.has(comp), additive = ADDITIVE.has(comp);
    const mod = !!a.poly && !aa && !nuc && !water; // a modified residue that is part of the chain's sequence
    const lig = !aa && !nuc && !mod && !water && !additive && !GLYCAN.has(comp);
    const chain = (a.chain || '_') + (lig ? '\u00b7' + comp : '');
    const key = chain + '\u0001' + a.num + '\u0001' + a.ins + '\u0001' + comp;
    let ri = this.rmap.get(key);
    if (ri === undefined) {
      ri = this.residues.length; this.rmap.set(key, ri);
      this.residues.push({ chain, asym: a.asym || a.chain || '_', num: a.num, ins: a.ins, comp, std: aa || nuc || mod, water, additive: additive && !mod, het: !aa && !nuc && !mod });
      let c = this.chains.get(chain);
      if (!c) { c = { id: chain, entity: lig ? '' : a.entity || '', nres: 0, natoms: 0, seq: '', naa: 0, nnuc: 0, dna: 0, lig, comp: lig ? comp : '' }; this.chains.set(chain, c); }
      if (aa || nuc) {
        c.nres++; if (aa) c.naa++; else { c.nnuc++; if (comp[0] === 'D') c.dna++; }
        if (c.seq.length < 12) c.seq += aa ? AA[comp] : NUC[comp];
        if (!c.entity && a.entity) c.entity = a.entity;
      } else if (mod) {
        c.nres++; if (/^(P$|OP|O\dP|O5')/.test(a.name)) c.nnuc++; else c.naa++;
        if (!c.entity && a.entity) c.entity = a.entity;
      } else if (lig) { c.nres++; if (!c.ligEntity && a.entity) c.ligEntity = a.entity; }
    }
    this.chains.get(chain).natoms++;
    let f = 0;
    if (el === 'N' || el === 'O') {
      f |= 1;
      const role = nuc ? (a.name === "O2'" ? 'B' : (HBNUC[NUC[comp]] || '').split(' ').includes(a.name) ? 'A' : '') : aa ? HB[comp + ' ' + a.name] : 'B';
      const h = role || (el === 'N' ? 'D' : 'A');
      if (h === 'D' || h === 'B') f |= 16;
      if (h === 'A' || h === 'B') f |= 32;
    }
    if (el === 'C') f |= 64;
    if (el === 'P' || el === 'S') f |= 128;
    if ((POS[comp] && POS[comp].includes(a.name))) f |= 2;
    if ((NEG[comp] && NEG[comp].includes(a.name)) || (nuc && PHOS.has(a.name))) f |= 4;
    if (el === 'C' && !BACKBONE.has(a.name) && a.name.indexOf("'") < 0 && a.name.indexOf('*') < 0) f |= 8;
    this.x.push(a.x); this.y.push(a.y); this.z.push(a.z); this.res.push(ri); this.flag.push(f); this.b.push(isFinite(a.b) ? a.b : 0); this.rad.push(RADII[el] || 1.8);
  };
  Builder.prototype.done = function (desc, format) {
    const chains = [...this.chains.values()].filter(c => c.natoms > 0);
    chains.forEach(c => {
      c.kind = c.lig ? 'ligand' : c.nnuc > c.naa ? (c.dna * 2 >= c.nnuc ? 'DNA' : 'RNA') : c.naa ? 'protein' : 'other';
      c.desc = c.lig ? (desc['het:' + c.comp] || (c.ligEntity && desc[c.ligEntity]) || '') : (c.entity && desc[c.entity]) || desc['chain:' + c.id] || '';
    });
    return { format, chains, residues: this.residues, natoms: this.x.length,
      x: Float32Array.from(this.x), y: Float32Array.from(this.y), z: Float32Array.from(this.z),
      res: Int32Array.from(this.res), flag: Uint8Array.from(this.flag), b: Float32Array.from(this.b), rad: Float32Array.from(this.rad), assemblies: [], entry: '' };
  };

  // One conformation per residue: the alternate location with the highest occupancy, or the first listed if equal.
  // (Choosing one letter for the whole file would lose residues whose alternates start at another letter.)
  function AltPicker(add) {
    const chosen = new Map(); let cur = '', buf = [];
    const flush = () => {
      if (!buf.length) return;
      const m = new Map(); buf.forEach(([alt, occ]) => { const e = m.get(alt) || m.set(alt, [0, 0]).get(alt); e[0] += occ; e[1]++; });
      let best = '', top = -1; m.forEach(([sum, n], alt) => { if (sum / n > top + 1e-6) { top = sum / n; best = alt; } });
      chosen.set(cur, best); buf.forEach(([alt, , a]) => { if (alt === best) add(a); }); buf = [];
    };
    return { flush, put(alt, occ, a) {
      const k = a.chain + '|' + a.num + '|' + a.ins; if (k !== cur) { flush(); cur = k; }
      if (!alt) add(a); else if (chosen.has(k)) { if (chosen.get(k) === alt) add(a); } else buf.push([alt, isFinite(occ) ? occ : 1, a]);
    } };
  }
  const IDENT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; // 3 × 4, row by row
  const isIdent = m => m.every((v, i) => Math.abs(v - IDENT[i]) < 1e-6);
  function mul(a, b) { // apply b, then a
    const o = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o.push(a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0));
    return o;
  }

  function parsePDB(text) {
    const b = new Builder(), lines = text.split(/\r?\n/), hetnam = {};
    const seqres = new Set(); // chain and residue code of everything in the sequences
    let compnd = '', entry = ''; const pick = AltPicker(a => b.add(a)), asm = []; let cur = null, gen = null, inApply = false;
    for (const line of lines) {
      const rec = line.slice(0, 6);
      if (rec === 'ENDMDL') break;
      if (rec === 'HEADER') { entry = line.slice(62, 66).trim(); continue; }
      if (rec === 'REMARK' && line.slice(7, 10) === '350') {
        const t = line.slice(11).trim(); let m;
        if ((m = /^BIOMOLECULE:\s*(\d+)/.exec(t))) { cur = { id: m[1], desc: '', gens: [] }; asm.push(cur); gen = null; }
        else if (cur && (m = /^(?:AUTHOR|SOFTWARE) (?:DETERMINED|QUATERNARY)[^:]*:\s*(.*)$/.exec(t))) cur.desc = cur.desc || m[1].toLowerCase();
        else if (cur && (m = /^(APPLY THE FOLLOWING TO CHAINS|AND CHAINS):\s*(.*)$/.exec(t))) {
          if (m[1][0] === 'A' && m[1][1] === 'P') { gen = { asyms: new Set(), ops: [], auth: true }; cur.gens.push(gen); }
          if (gen) m[2].split(',').map(c => c.trim()).filter(Boolean).forEach(c => gen.asyms.add(c));
        } else if (gen && (m = /^BIOMT([123])\s+(\d+)\s+(.*)$/.exec(t))) {
          let op = gen.ops.find(o => o.id === m[2]); if (!op) { op = { id: m[2], m: [] }; gen.ops.push(op); }
          op.m.push(...m[3].trim().split(/\s+/).map(Number));
        }
        continue;
      }
      if (rec === 'SEQRES') { line.slice(19).trim().split(/\s+/).forEach(c => seqres.add(line[11].trim() + '|' + c)); continue; }
      if (rec === 'COMPND') { compnd += line.slice(10).trimEnd() + ' '; continue; }
      if (rec === 'HETNAM') { const c = line.slice(11, 14).trim(); hetnam[c] = ((hetnam[c] || '') + line.slice(15).trim()).replace(/-\s*$/, '-'); continue; }
      if (rec !== 'ATOM  ' && rec !== 'HETATM') continue;
      const num = parseInt(line.slice(22, 26), 10);
      if (isNaN(num)) continue;
      const comp = line.slice(17, 21).trim(), chain = (line[21] || ' ').trim();
      pick.put((line[16] || ' ').trim(), parseFloat(line.slice(54, 60)), { name: line.slice(12, 16).trim(), comp, chain, poly: seqres.has(chain + '|' + comp),
        num, ins: (line[26] || ' ').trim(), x: +line.slice(30, 38), y: +line.slice(38, 46), z: +line.slice(46, 54),
        el: line.slice(76, 78).trim(), b: parseFloat(line.slice(60, 66)) });
    }
    pick.flush();
    // COMPND: MOL_ID / MOLECULE / CHAIN records give names per chain
    const desc = {}; let mol = '';
    compnd.split(';').forEach(tok => {
      const m = tok.match(/^\s*([A-Z_]+)\s*:\s*(.*)$/); if (!m) return;
      if (m[1] === 'MOLECULE') mol = m[2].trim();
      if (m[1] === 'CHAIN') m[2].split(',').forEach(c => { desc['chain:' + c.trim()] = mol; });
    });
    for (const c in hetnam) desc['het:' + c] = hetnam[c];
    const st = b.done(desc, 'PDB');
    st.entry = entry; st.assemblies = asm.map(a => ({ ...a, gens: a.gens.map(g => ({ ...g, ops: g.ops.filter(o => o.m.length === 12 && o.m.every(isFinite)) })) }));
    return st;
  }

  const TOK = /'(.*?)'(?=\s|$)|"(.*?)"(?=\s|$)|(\S+)/g;
  function tokens(line) {
    if (line.indexOf("'") < 0 && line.indexOf('"') < 0) return line.trim().split(/\s+/);
    const out = []; let m; TOK.lastIndex = 0;
    while ((m = TOK.exec(line))) out.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]);
    return out;
  }
  // operator expressions: "1", "1,2", "(1-60)", "(1-3)(4,5)"
  function operList(expr, mats) {
    const parts = expr.indexOf('(') < 0 ? [expr] : [...expr.matchAll(/\(([^)]*)\)/g)].map(m => m[1]);
    const lists = parts.map(p => p.split(',').flatMap(t => {
      const m = /^\s*(\d+)\s*-\s*(\d+)\s*$/.exec(t);
      return m ? Array.from({ length: Math.max(0, Math.min(10000, +m[2] - +m[1] + 1)) }, (_, k) => String(+m[1] + k)) : [t.trim()];
    }).filter(id => mats[id]));
    if (!lists.length || lists.some(l => !l.length)) return [];
    return lists.reduce((acc, l) => acc.flatMap(a => l.map(id => (a ? { id: a.id + 'x' + id, m: mul(a.m, mats[id]) } : { id, m: mats[id] }))), [null]);
  }
  const WANT = new Set(['_entity', '_entry', '_pdbx_struct_assembly', '_pdbx_struct_assembly_gen', '_pdbx_struct_oper_list']);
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
    let model = null; const pick = AltPicker(a => b.add(a)), cats = {}, put = (cat, row) => (cats[cat] = cats[cat] || []).push(row);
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
            num: f('auth_seq_id'), lnum: f('label_seq_id'), ins: f('pdbx_PDB_ins_code'), x: f('Cartn_x'), y: f('Cartn_y'), z: f('Cartn_z'), mdl: f('pdbx_PDB_model_num'), b: f('B_iso_or_equiv'), occ: f('occupancy') };
          const get = (v, a, bk) => blank(a >= 0 ? v[a] : bk >= 0 ? v[bk] : '');
          const polymers = new Set((cats._entity || []).filter(e => e.type === 'polymer').map(e => e.id));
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
            const num = parseInt(get(v, F.num, F.lnum), 10);
            if (isNaN(num)) continue;
            pick.put(get(v, F.alt), F.occ >= 0 ? parseFloat(v[F.occ]) : NaN, { name: get(v, F.an, F.lan), comp: get(v, F.comp, F.lcomp), chain: get(v, F.ch, F.lch), asym: get(v, F.lch, F.ch), num,
              ins: get(v, F.ins), x: +v[F.x], y: +v[F.y], z: +v[F.z], el: get(v, F.el), entity: get(v, F.ent), poly: polymers.has(get(v, F.ent)) && !!blank(v[F.lnum] || ''), b: F.b >= 0 ? parseFloat(v[F.b]) : NaN });
          }
        } else if (WANT.has(cat)) {
          const vals = readValues(Infinity, true), names = fields.map(f => f.slice(cat.length + 1));
          for (let k = 0; k + nf <= vals.length; k += nf) put(cat, Object.fromEntries(names.map((nm, q) => [nm, blank(vals[k + q])])));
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
      if (tr[0] === '_' && WANT.has(tr.split('.')[0])) {
        // categories with a single row are stored as key-value pairs
        const tk = tokens(lines[i]), [cat, key] = tk[0].split('.'); i++;
        const val = tk.length > 1 ? tk[1] : readValues(1, false)[0];
        if (!cats[cat]) cats[cat] = [{}];
        cats[cat][0][key] = blank(val === undefined ? '' : val);
        continue;
      }
      if (tr[0] === ';') { i++; while (i < n && lines[i][0] !== ';') i++; i++; continue; }
      i++;
    }
    (cats._entity || []).forEach(e => { entDesc[e.id] = e.pdbx_description || ''; });
    pick.flush();
    const st = b.done(entDesc, 'mmCIF'), mats = {};
    st.entry = ((cats._entry || [])[0] || {}).id || '';
    (cats._pdbx_struct_oper_list || []).forEach(o => {
      const m = [1, 2, 3].flatMap(a => [1, 2, 3].map(c => +o[`matrix[${a}][${c}]`]).concat(+o[`vector[${a}]`]));
      if (m.every(isFinite)) mats[o.id] = m;
    });
    const asm = new Map();
    (cats._pdbx_struct_assembly_gen || []).forEach(g => {
      const info = (cats._pdbx_struct_assembly || []).find(a => a.id === g.assembly_id) || {};
      if (!asm.has(g.assembly_id)) asm.set(g.assembly_id, { id: g.assembly_id, desc: info.oligomeric_details || '', gens: [] });
      asm.get(g.assembly_id).gens.push({ asyms: new Set((g.asym_id_list || '').split(',').map(x => x.trim())), ops: operList(g.oper_expression || '', mats) });
    });
    st.assemblies = [...asm.values()];
    return st;
  }

  function parse(text, name) {
    const isCif = /\.(cif|mmcif)$/i.test(name || '') || (/^\s*data_/m.test(text.slice(0, 2000)) && text.indexOf('_atom_site.') >= 0);
    const st = isCif ? parseCIF(text) : parsePDB(text);
    if (!st.natoms) throw new Error('no atoms found');
    // Predicted models (AlphaFold, Boltz, Chai…) store per-atom confidence (pLDDT) in the B-factor column.
    // Experimental files often name a predictor too (AlphaFold starting models), so evidence of an experiment decides first.
    const RX = /diffraction|microscopy|crystallography|\bNMR\b|scattering/i;
    const at = text.indexOf('_exptl.method'), pdbExp = /^EXPDTA\s+(.*)$/m.exec(text);
    const cell = +((/^CRYST1\s*([\d.]+)/m.exec(text) || /^_cell\.length_a\s+([\d.]+)/m.exec(text) || [])[1] || 0);
    const expt = (pdbExp && RX.test(pdbExp[1])) || (at >= 0 && RX.test(text.slice(at, at + 1500))) || cell > 2 || /^_refine\./m.test(text);
    const hint = /alphafold|colabfold|boltz|chai[-_ ]?1|openfold|rosettafold|esmfold|_ma_qa_metric|_ma_model_list/i.test(text.slice(0, 200000));
    let lo = Infinity, hi = -Infinity; for (let a = 0; a < st.natoms; a++) { const v = st.b[a]; if (v < lo) lo = v; if (v > hi) hi = v; }
    st.pred = { likely: !expt && lo >= 0 && hi <= 100 && hi > 0 && (hint || hi > lo), scale: hi <= 1.0001 ? 100 : 1 };
    return st;
  }

  // ---- biological assembly ----
  // A copy of the structure with the assembly's symmetry operators applied. Copies made by an operator other than the
  // identity get its number as a suffix (A-2), as in the assembly files of the RCSB and in PISA.
  const MAX_ATOMS = 600000;
  function assembly(st, id) {
    const asm = st.assemblies.find(a => a.id === String(id)); if (!asm) throw new Error('assembly ' + id + ' is not described in this file');
    const byAsym = new Map();
    for (let a = 0; a < st.natoms; a++) { const r = st.residues[st.res[a]], k = r.asym; (byAsym.get(k) || byAsym.set(k, []).get(k)).push(a); }
    const byChain = new Map();
    if (asm.gens.some(g => g.auth)) for (let a = 0; a < st.natoms; a++) { const k = st.residues[st.res[a]].chain.split('\u00b7')[0]; (byChain.get(k) || byChain.set(k, []).get(k)).push(a); }
    const jobs = []; let total = 0;
    asm.gens.forEach(g => g.ops.forEach((op, oi) => g.asyms.forEach(k => {
      const l = (g.auth ? byChain : byAsym).get(k); if (l) { jobs.push([l, op, isIdent(op.m) ? '' : '-' + (/^\d+$/.test(op.id) ? op.id : oi + 1)]); total += l.length; }
    })));
    if (!total) throw new Error('assembly ' + id + ' has no atoms');
    if (total > MAX_ATOMS) throw new Error(`assembly ${id} is too large (${total.toLocaleString('en')} atoms)`);
    const o = { ...st, natoms: total, residues: [], x: new Float32Array(total), y: new Float32Array(total), z: new Float32Array(total),
      res: new Int32Array(total), flag: new Uint8Array(total), b: new Float32Array(total), rad: new Float32Array(total), copies: {}, asmId: asm.id };
    const chains = new Map(), src = new Map(st.chains.map(c => [c.id, c])), rmap = new Map(); let n = 0;
    for (const [list, op, suf] of jobs) for (const a of list) {
      const r = st.residues[st.res[a]], rk = st.res[a] + suf; let ri = rmap.get(rk);
      if (ri === undefined) {
        const [ch, comp] = r.chain.split('\u00b7'), chain = ch + suf + (comp ? '\u00b7' + comp : '');
        ri = o.residues.length; rmap.set(rk, ri); o.residues.push({ ...r, chain });
        if (!chains.has(chain)) chains.set(chain, { ...src.get(r.chain), id: chain, natoms: 0, nres: 0 });
        if (suf) o.copies[ch + suf] = { ch, m: op.m };
        if (r.std || comp) chains.get(chain).nres++;
      }
      chains.get(o.residues[ri].chain).natoms++;
      const x = st.x[a], y = st.y[a], z = st.z[a], m = op.m;
      o.x[n] = m[0] * x + m[1] * y + m[2] * z + m[3]; o.y[n] = m[4] * x + m[5] * y + m[6] * z + m[7]; o.z[n] = m[8] * x + m[9] * y + m[10] * z + m[11];
      o.res[n] = ri; o.flag[n] = st.flag[a]; o.b[n] = st.b[a]; o.rad[n] = st.rad[a]; n++;
    }
    o.chains = [...chains.values()];
    return o;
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

  // Names that mark a chain as a binder. Whole words only, so that NF-kappa-B or interferon lambda do not match, and
  // nothing after "in complex with", so that an antigen named after its antibody does not either.
  const BINDERISH = /\bfabs?\b|f\(ab|antibod|nanobod|sybod|\bvhh\b|\bscfv|\bfv\b|\bv[hl]\b|\bmabs?\b|\bigg\d?\b|darpin|affibod|monobod|\bbinder\b|\b(heavy|light|kappa|lambda)[ -]+(chain|domain)\b|\bimmunoglobulin\b.*\b(heavy|light|kappa|lambda)\b/i;
  const NOT_AB = /myosin|clathrin|ferritin|kinesin|dynein|toxin|coagulation|\bfactor\b|receptor|apoferritin/i;
  const isBinderish = desc => { const d = (desc || '').replace(/\b(in complex|complexed|bound|interacting) (with|to)\b.*$/i, ''); return BINDERISH.test(d) && !(NOT_AB.test(d) && !/\bfab|antibod|nanobod|\bmab|\bscfv/i.test(d)); };
  function shortName(desc, id) {
    const s = (desc || '').replace(/^protein \((.*)\)$/i, '$1').replace(/\s*\b(in complex|complexed) with\b.*$/i, '')
      .replace(/\s*[,(-]?\s*\b(heavy|light|kappa|lambda)[ -]+(light[ -]+)?(chain|domain)\b.*$/i, '').trim();
    return s || (desc ? desc : 'Chain ' + id);
  }
  function shortLigand(c) { return c.comp; }
  // backbone and hetero atoms per chain (at most 4000), enough to see which chains touch
  function coarse(st, units) {
    const m = new Map(units.map(c => [c.id, []]));
    for (let a = 0; a < st.natoms; a++) {
      const r = st.residues[st.res[a]], l = m.get(r.chain);
      if (l && l.length < 4000 && (r.het || (st.flag[a] & 8) === 0)) l.push(a);
    }
    return m;
  }
  function touching(st, A, B) {
    if (!A.length || !B.length) return 0;
    const grid = new Grid(st, B, 8); let n = 0; for (const a of A) grid.near(a, 64, () => { n++; }); return n;
  }
  // Suggest roles and names. Keeps one copy of each molecule (the copy that touches the others most),
  // plus extra copies that contact the kept partners as much (homodimers, palindromic DNA strands).
  function suggest(st) {
    const units = st.chains.filter(c => (c.lig ? c.natoms >= 6 : c.nres > 0));
    const polymer = units.filter(c => !c.lig), prot = polymer.filter(c => c.kind === 'protein'), nucl = polymer.filter(c => c.kind === 'DNA' || c.kind === 'RNA');
    const role = new Map();
    const binderish = prot.filter(c => isBinderish(c.desc));
    const entKey = c => (c.lig ? 'lig:' + c.comp : c.entity || c.desc || 'chain:' + c.id);
    if (binderish.length && binderish.length < polymer.length) {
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
      if (polymer.every(c => role.get(c.id) === 'target')) {
        // copies of one molecule (homodimer…): show the pair of chains that touch each other most, one on each side
        const at = coarse(st, polymer); let best = 0, pair = null;
        polymer.forEach((c, i) => polymer.slice(i + 1).forEach(d => { const n = touching(st, at.get(c.id), at.get(d.id)); if (n > best) { best = n; pair = [c, d]; } }));
        if (pair) polymer.forEach(c => role.set(c.id, c === pair[0] ? 'target' : c === pair[1] ? 'binder' : 'ignore'));
      }
    } else polymer.forEach(c => role.set(c.id, 'target'));
    units.forEach(c => { if (!role.has(c.id)) role.set(c.id, 'ignore'); });

    // copy selection over the units that have a role
    const active = units.filter(c => role.get(c.id) !== 'ignore');
    const groups = new Map();
    active.forEach(c => { const e = role.get(c.id) + entKey(c); if (!groups.has(e)) groups.set(e, []); groups.get(e).push(c); });
    const keep = new Set();
    if ([...groups.values()].some(g => g.length > 1)) {
      const atoms = coarse(st, active);
      const touch = (c, set) => touching(st, atoms.get(c.id), [...set].filter(u => u !== c).flatMap(u => atoms.get(u.id)));
      const order = [...groups.values()].sort((g1, g2) => (role.get(g1[0].id) === 'binder' ? -1 : 0) - (role.get(g2[0].id) === 'binder' ? -1 : 0));
      // start from the first copy, unless the molecules picked around it hardly meet (e.g. a ring of proteins on one RNA)
      const side = (set, r) => [...set].filter(u => role.get(u.id) === r);
      const from = seed => {
        const set = new Set([seed]);
        for (const g of order.slice(1)) {
          let best = g[0], bestN = -1;
          for (const c of g) { const n = touch(c, set); if (n > bestN) { bestN = n; best = c; } }
          set.add(best);
        }
        const other = new Set(side(set, 'target'));
        return { set, n: side(set, 'binder').reduce((s, c) => s + touch(c, other), 0) };
      };
      const tries = order[0].slice(0, 60).map(from), top = Math.max(...tries.map(t => t.n));
      tries.find(t => t.n >= 0.4 * top).set.forEach(c => keep.add(c));
      // extra copies that touch the kept molecules of the other role about as much as the kept copy does
      for (const g of order) {
        if (g.length < 2) continue;
        const kept = g.find(c => keep.has(c)), other = new Set([...keep].filter(c => role.get(c.id) !== role.get(kept.id)));
        const ref = touch(kept, other);
        g.forEach(c => {
          if (keep.has(c) || !(ref > 0)) return;
          const n = touch(c, other); if (n < 0.4 * ref) return;
          // a copy that belongs to another copy of the complex only meets this one through a crystal contact
          const away = new Set(active.filter(u => role.get(u.id) !== role.get(kept.id) && !other.has(u)));
          if (!away.size || touch(c, away) <= n) keep.add(c);
        });
      }
    } else active.forEach(c => keep.add(c));
    const nameOf = c => c.lig ? shortLigand(c) : c.kind === 'DNA' || c.kind === 'RNA' ? (c.desc && c.desc.length <= 24 && !/^(5'|DNA \(|RNA \()/.test(c.desc) ? c.desc : c.kind) : shortName(c.desc, c.id);
    const used = units.map(c => ({ id: c.id, desc: c.desc, nres: c.nres, natoms: c.natoms, seq: c.seq, kind: c.kind,
      role: keep.has(c) ? role.get(c.id) : 'ignore', name: nameOf(c) }));
    const nm = distinctNames(used); used.forEach(c => { if (c.role !== 'ignore') c.name = nm.get(c.id); });
    return used;
  }

  // names per chain; a name used on both sides (homodimers) gets its chains added, so the two sectors stay apart
  function distinctNames(assign) {
    const name = a => a.name.trim() || 'Chain ' + a.id, side = { binder: new Map(), target: new Map() };
    assign.forEach(a => { if (side[a.role]) { const m = side[a.role], n = name(a); (m.get(n) || m.set(n, []).get(n)).push(a.id); } });
    return new Map(assign.map(a => { const n = name(a); return [a.id, side[a.role] && side.binder.has(n) && side.target.has(n) ? `${n} (${side[a.role].get(n).join('+')})` : n]; }));
  }
  const COLS = ['binder', 'binder_residue', 'target', 'residue', 'contacts', 'type', 'all_types', 'min_distance', 'binder_chain', 'binder_resn', 'target_chain', 'target_resn', 'buried_area'];
  // Contact table from residue pairs [{ b, t, n, types (main one first), d, area }] with b and t = { chain, num, ins, comp }
  function table(pairs, assign) {
    const bA = assign.filter(a => a.role === 'binder'), tA = assign.filter(a => a.role === 'target');
    const nameOf = distinctNames(assign), roleOf = new Map(assign.map(a => [a.id, a]));
    const multi = new Map(); assign.forEach(a => { if (a.role !== 'ignore') { const k = a.role + nameOf.get(a.id); multi.set(k, (multi.get(k) || 0) + 1); } });
    const prefix = a => (multi.get(a.role + nameOf.get(a.id)) || 0) > 1;
    const label = (r, a) => (prefix(a) ? r.chain.split('\u00b7')[0] + ':' : '') + one(r.comp) + r.num + r.ins;
    const area = pairs.some(p => p.area !== undefined), cols = area ? COLS : COLS.slice(0, -1);
    const rows = pairs.map((p, i) => {
      const cb = roleOf.get(p.b.chain), ct = roleOf.get(p.t.chain);
      return { i, v: [nameOf.get(cb.id), label(p.b, cb), nameOf.get(ct.id), label(p.t, ct), p.n, p.types[0], p.types.join('; '), p.d === undefined ? '' : p.d.toFixed(2),
        p.b.chain.split('\u00b7')[0], p.b.comp, p.t.chain.split('\u00b7')[0], p.t.comp].concat(area ? [(p.area || 0).toFixed(1)] : []) };
    }).sort((x, y) => x.v[0].localeCompare(y.v[0]) || x.i - y.i);
    const q = s => (/[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
    // the first six columns draw the figure; the rest feed the supplementary table and the PyMOL/ChimeraX scripts
    const csv = cols.join(',') + '\n' + rows.map(r => r.v.map(v => q(String(v))).join(',')).join('\n');
    const chains = {}; assign.forEach(a => { if (a.role !== 'ignore') (chains[nameOf.get(a.id)] = chains[nameOf.get(a.id)] || []).push(a.id); });
    return { csv, npairs: rows.length, chains, binders: [...new Set(bA.map(a => nameOf.get(a.id)))], targets: [...new Set(tA.map(a => nameOf.get(a.id)))] };
  }

  // Area of each side buried by the other (Shrake–Rupley, 1.4 Å probe), shared out over residue pairs:
  // every buried surface point goes to the atom of the other side that covers it most closely.
  const PROBE = 1.4, NPTS = 240;
  const SPHERE = Array.from({ length: NPTS }, (_, i) => { const y = 1 - (2 * i + 1) / NPTS, r = Math.sqrt(1 - y * y), t = i * Math.PI * (3 - Math.sqrt(5)); return [r * Math.cos(t), y, r * Math.sin(t)]; });
  function buried(st, bAtoms, tAtoms, key) {
    const out = new Map(); let total = 0;
    const cell = 2 * (1.98 + PROBE), gB = new Grid(st, bAtoms, cell), gT = new Grid(st, tAtoms, cell);
    const side = (atoms, own, other, flip) => {
      for (const a of atoms) {
        const R = st.rad[a] + PROBE, reach = (g, list) => g.near(a, cell * cell, (j, d2) => { const q = R + st.rad[j] + PROBE; if (j !== a && d2 < q * q) list.push(j); });
        const oth = []; reach(other, oth); if (!oth.length) continue;
        const self = []; reach(own, self);
        const w = 4 * Math.PI * R * R / NPTS;
        for (const p of SPHERE) {
          const x = st.x[a] + R * p[0], y = st.y[a] + R * p[1], z = st.z[a] + R * p[2];
          const gap = j => { const dx = st.x[j] - x, dy = st.y[j] - y, dz = st.z[j] - z; return Math.sqrt(dx * dx + dy * dy + dz * dz) - st.rad[j] - PROBE; };
          if (self.some(j => gap(j) < 0)) continue;
          let best = 0, bj = -1; for (const j of oth) { const g = gap(j); if (g < best) { best = g; bj = j; } }
          if (bj < 0) continue;
          total += w; const k = flip ? key(bj, a) : key(a, bj); out.set(k, (out.get(k) || 0) + w);
        }
      }
    };
    side(bAtoms, gB, gT, false); side(tAtoms, gT, gB, true);
    return { pairs: out, total };
  }

  // Kinds of contact, from heavy atoms only:
  // salt bridge: opposite charges within 4.0 Å. Positive: Lys, Arg, His; negative: Asp, Glu, and the oxygens of phosphate, sulfonate
  //   and carboxylate groups of any residue or ligand.
  // hydrogen bond: donor and acceptor within 3.5 Å, with angles of at least 90° to the atoms bonded to each (Baker & Hubbard, 1984).
  // hydrophobic: carbons that are bonded only to carbon (or sulfur), not of the backbone, within 4.0 Å.
  function classifier(st) {
    const first = new Map(), bonds = new Map(), n = st.natoms;
    for (let a = 0; a < n; a++) { const l = first.get(st.res[a]); if (l) l.push(a); else first.set(st.res[a], [a]); }
    const d2 = (a, b) => (st.x[a] - st.x[b]) ** 2 + (st.y[a] - st.y[b]) ** 2 + (st.z[a] - st.z[b]) ** 2;
    const nb = a => {
      let l = bonds.get(a); if (l) return l;
      const r = st.res[a], ch = st.residues[r].chain; l = [];
      for (const q of [r - 1, r, r + 1]) if (st.residues[q] && st.residues[q].chain === ch) for (const b of first.get(q) || []) {
        const max = (st.flag[a] | st.flag[b]) & 128 ? 2.0 : 1.75; if (b !== a && d2(a, b) < max * max) l.push(b);
      }
      bonds.set(a, l); return l;
    };
    const oxy = a => (st.flag[a] & 1) && st.rad[a] < 1.54, end = a => oxy(a) && nb(a).length === 1;
    const negative = a => (st.flag[a] & 4) || (end(a) && nb(a).some(c => { const o = nb(c).filter(oxy); return st.flag[c] & 128 ? o.length >= 3 : (st.flag[c] & 64) && o.length === 2 && o.every(end); }));
    const open = (a, b) => nb(a).every(c => (st.x[c] - st.x[a]) * (st.x[b] - st.x[a]) + (st.y[c] - st.y[a]) * (st.y[b] - st.y[a]) + (st.z[c] - st.z[a]) * (st.z[b] - st.z[a]) <= 0);
    const greasy = a => (st.flag[a] & 8) && nb(a).every(c => !(st.flag[c] & 1));
    return (a, b, dd) => {
      const fa = st.flag[a], fb = st.flag[b];
      if (dd <= 16 && (((fa & 2) && negative(b)) || ((fb & 2) && negative(a)))) return 3;
      if (dd <= 12.25 && (((fa & 16) && (fb & 32)) || ((fa & 32) && (fb & 16))) && open(a, b) && open(b, a)) return 2;
      return dd <= 16 && (fa & 8) && (fb & 8) && greasy(a) && greasy(b) ? 1 : 0;
    };
  }

  // assign: [{id, role:'binder'|'target'|'ignore', name}]
  function contacts(st, assign, opt) {
    const cut = opt.cutoff || 4, r2 = cut * cut;
    const bA = assign.filter(a => a.role === 'binder'), tA = assign.filter(a => a.role === 'target');
    if (!bA.length || !tA.length) throw new Error('Set at least one binder chain and one target chain.');
    const tAtoms = atomsOf(st, new Set(tA.map(a => a.id)), opt), bAtoms = atomsOf(st, new Set(bA.map(a => a.id)), opt);
    const grid = new Grid(st, tAtoms, Math.max(cut, 2));
    const kind = classifier(st), pairs = new Map(), key = (a, t) => st.res[a] * 4194304 + st.res[t]; let natom = 0;
    for (const a of bAtoms) {
      grid.near(a, r2, (t, d2) => {
        const ty = kind(a, t, d2);
        const k = key(a, t), p = pairs.get(k);
        if (p) { p.n++; p.tm |= 1 << ty; if (d2 < p.d2) p.d2 = d2; } else pairs.set(k, { rb: st.res[a], rt: st.res[t], n: 1, tm: 1 << ty, d2 });
        natom++;
      });
    }
    const bur = opt.area === false || !pairs.size ? null : buried(st, bAtoms, tAtoms, key);
    const list = [...pairs].map(([k, p]) => ({ b: st.residues[p.rb], t: st.residues[p.rt], n: p.n, d: Math.sqrt(p.d2), rb: p.rb, rt: p.rt,
      types: [3, 2, 1, 0].filter(t => p.tm & (1 << t)).map(t => TYPES[t]), area: bur ? bur.pairs.get(k) || 0 : undefined })).sort((x, y) => x.rb - y.rb || x.rt - y.rt);
    return Object.assign(table(list, assign), { natom, buried: bur ? bur.total : 0 });
  }

  window.ChordStruct = { parse, assembly, suggest, contacts, table, one, TYPES };
})();
