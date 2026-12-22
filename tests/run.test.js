/* Tests of structure reading, contact finding, tables and settings. Run with: node --test tests/*.test.js
   Reference values: contacts from PISA 2.0 (PDBe) and PyMOL 3.0; buried areas from PyMOL (same radii, dot_density 4). */
'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('fs'), path = require('path'), zlib = require('zlib');
global.window = global;
require('../js/structure.js'); require('../js/table.js');
const CS = window.ChordStruct, T = window.ChordTable;
const read = f => { const b = fs.readFileSync(path.join(__dirname, 'data', f)); return (f.endsWith('.gz') ? zlib.gunzipSync(b) : b).toString('utf8'); };
const load = id => CS.parse(read(id + '.cif.gz'), id + '.cif');
const run = (st, o) => { const g = CS.suggest(st); return { g, r: CS.contacts(st, g, { cutoff: 4, het: true, ...o }) }; };
const roles = g => Object.fromEntries(g.filter(c => c.role !== 'ignore').map(c => [c.id, c.role]));
const cells = r => T.parse(r.csv).rows;
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('contacts are the same as in PISA, pair by pair', () => {
  for (const [id, pairs, atoms] of [['1BRS', 36, 165], ['3HFM', 41, 168]]) {
    const { g, r } = run(load(id)), p = T.reportContacts(T.report(read(`pisa_${id.toLowerCase()}.json.gz`)), g);
    assert.deepEqual([r.npairs, r.natom], [pairs, atoms]);
    const m = x => cells(x).map(c => `${c.a} ${c.ar} ${c.b} ${c.br} ${c.w}`).sort();
    assert.deepEqual(m(r), m(p));
  }
});
test('buried area agrees with PyMOL within 1 %', () => {
  for (const [id, ref] of [['1BRS', 778.9], ['3HFM', 797.1]]) near(run(load(id)).r.buried / 2, ref, ref * 0.01);
});
// the rest (16 % for 1BRS) is buried between residues that come close without any atoms within the cutoff
test('buried area of the pairs in contact makes up most of the total', () => {
  const { r } = run(load('1BRS')), a = T.parse(r.csv, { area: true }).rows.reduce((s, x) => s + x.w, 0);
  assert.ok(a <= r.buried + 0.1 * r.npairs && a > 0.8 * r.buried, `${a} of ${r.buried}`);
});
test('an experimental structure is not a prediction because it names AlphaFold', () => {
  const st = load('8XK6'); assert.equal(st.pred.likely, false); assert.equal(run(st).r.npairs, 39);
});
test('predicted models are recognised', () => {
  const atom = (i, b) => `ATOM  ${String(i).padStart(5)}  CA  ALA A${String(i).padStart(4)}    ${'   1.000   2.000   3.000'}  1.00${b.toFixed(2).padStart(6)}           C  `;
  const body = [atom(1, 91.2), atom(2, 45.1)].join('\n');
  assert.equal(CS.parse(body, 'm.pdb').pred.likely, true);
  assert.equal(CS.parse('TITLE     ALPHAFOLD MONOMER V2.0 PREDICTION\nCRYST1    1.000    1.000    1.000  90.00  90.00  90.00 P 1           1\n' + body, 'm.pdb').pred.likely, true);
  assert.equal(CS.parse('EXPDTA    X-RAY DIFFRACTION\nREMARK 200 STARTING MODEL: ALPHAFOLD\n' + body, 'm.pdb').pred.likely, false);
});
test('chain roles', () => {
  assert.deepEqual(roles(CS.suggest(load('1IKN'))), { A: 'target', C: 'binder', D: 'binder' }); // NF-kappa-B is not a kappa chain
  assert.deepEqual(roles(CS.suggest(load('9F91'))), { E: 'binder', F: 'binder', I: 'target' }); // antigen "in complex with … Fab"
  assert.deepEqual(roles(CS.suggest(load('1VCB'))), { A: 'binder', B: 'binder', C: 'target' }); // one copy, no crystal contacts
  assert.deepEqual(roles(CS.suggest(load('1AAY'))), { A: 'binder', B: 'target', C: 'target' }); // both DNA strands
  assert.deepEqual(roles(CS.suggest(load('1IEP'))), { A: 'target', 'A·STI': 'binder' });
});
test('homodimers show one chain on each side, with different names', () => {
  const { g, r } = run(load('1XSO')); assert.deepEqual(roles(g), { A: 'target', B: 'binder' });
  assert.ok(r.npairs > 20); assert.notEqual(r.binders[0], r.targets[0]);
});
test('biological assembly from mmCIF and PDB files', () => {
  const st = load('1HHP'); assert.equal(st.assemblies[0].id, '1');
  const a = CS.assembly(st, '1'); assert.deepEqual(a.chains.map(c => c.id), ['A', 'A-2']); assert.equal(a.natoms, 2 * st.natoms);
  const { r } = run(a); assert.deepEqual([r.npairs, r.natom], [90, 300]); near(r.buried / 2, 1597.4, 40); // PISA: 1597.4
  const p = CS.assembly(CS.parse(read('1HHP.pdb.gz'), '1HHP.pdb'), '1'); assert.deepEqual([run(p).r.npairs, run(p).r.natom], [90, 300]);
  assert.throws(() => CS.assembly(st, '9'));
});
test('alternate locations are chosen per residue', () => {
  const at = (n, name, alt, res, num) => `ATOM  ${String(n).padStart(5)}  ${name.padEnd(3)}${alt}${res} A${String(num).padStart(4)}    ${'   1.000   2.000   3.000'}  0.50 10.00           ${name[0]}  `;
  const st = CS.parse([at(1, 'CA', 'A', 'SER', 1), at(2, 'CA', 'B', 'SER', 1), at(3, 'CA', 'B', 'GLY', 2), at(4, 'CA', 'C', 'GLY', 2)].join('\n'), 'x.pdb');
  assert.equal(st.natoms, 2); assert.equal(st.residues.length, 2);
});

test('decimal commas and delimiters', () => {
  const w = s => T.parse(s).rows.map(r => r.w);
  assert.deepEqual(w('binder;residue;bsa\nNb;K20;35,5\nNb;E30;1.234,5\nNb;R40;7'), [35.5, 1234.5, 7]);
  assert.deepEqual(w('binder\tresidue\tbsa\nNb\tK20\t2,25'), [2.25]);
  assert.deepEqual(w('Nb;K20;35,5\nNb;E30;2,1'), [35.5, 2.1]);
  assert.deepEqual(w('binder,residue,bsa\nNb,K20,35.5'), [35.5]);
  assert.deepEqual(w(';Nb1;Nb2\nK20;1,5;\nE30;;2\nR40;3;4'), [1.5, 2, 3, 4]);
});
test('rows that cannot be read are reported', () => {
  const D = T.parse('binder,residue,contacts\nNb,K20,3\n,E30,2\nNb,,4\nNb,R40,abc\nNb,R41,');
  assert.equal(D.rows.length, 3); assert.match(D.warn[0], /2 rows skipped.*line 3, 4/); assert.match(D.warn[1], /1 weight not a number.*line 5/);
  assert.deepEqual(T.parse('binder,residue\nNb,K20').warn, []);
});
test('residue labels', () => {
  const n = l => { const i = T.resInfo(l); return [i.ch, i.num, i.ins]; };
  assert.deepEqual(n('ARG-52'), ['', 52, '']); assert.deepEqual(n('H:Tyr-100A'), ['H', 100, 'A']); assert.deepEqual(n('G-1'), ['', -1, '']);
  assert.deepEqual(n('H:Y100A'), ['H', 100, 'A']); assert.deepEqual(n('A-2:D25'), ['A-2', 25, '']);
});
test('an edited table is told apart from another table', () => {
  const a = 'binder,residue\nNb,K1\nNb,K2\nNb,K3';
  assert.ok(T.sameTable(a, a + '\nNb,K4')); assert.ok(T.sameTable(a, 'binder,residue\nNb,K1')); assert.ok(!T.sameTable(a, 'binder,residue\nNb,R7\nNb,R8'));
});
test('PISA XML and PLIP reports', () => {
  const p = T.report(read('pisa_classic.xml')), c = cells(T.reportContacts(p, T.reportRoles(p)));
  assert.deepEqual(c.map(x => [x.a, x.ar, x.b, x.br, x.w, x.t]).sort(), [['Chain A', 'D52', 'Chain H', 'Y100A', 1, 'H-bond'], ['Chain A', 'E55', 'Chain H', 'R98', 2, 'Salt bridge']]
    .map(x => (T.reportRoles(p).find(r => r.id === 'A').role === 'binder' ? x : [x[2], x[3], x[0], x[1], x[4], x[5]])).sort());
  const l = T.report(read('plip.xml')), d = cells(T.reportContacts(l, T.reportRoles(l)));
  assert.deepEqual(d.map(x => [x.a, x.ar, x.br, x.t]), [['STI', 'STI201', 'L248', 'Hydrophobic'], ['STI', 'STI201', 'T315', 'H-bond'], ['STI', 'STI201', 'F382', 'Pi-stacking']]);
  assert.throws(() => T.report('<svg></svg>')); assert.throws(() => T.report('{"a":1}'));
});
test('comparison of two tables', () => {
  const r = s => T.parse('binder,residue,contacts\n' + s).rows, c = T.compare(r('Nb,K1,2\nNb,K2,3'), r('Nb,K2,5\nNb,K3,1'));
  assert.deepEqual([c.both, c.only1, c.only2], [1, 1, 1]); assert.deepEqual(c.rows.find(x => x.br === 'K2').w1, 3);
});
test('settings from files are checked', () => {
  const spec = { def: { radius: 200, labelColor: '#222222', overlap: 'none', topTitle: '', showNames: true, data: '', ents: {}, order: { top: [], bottom: [] }, hiddenTypes: [] }, colors: ['labelColor'], range: { radius: [80, 400] }, options: { overlap: ['none', 'dot'] } };
  const bad = '#222"><image href=x onerror=alert(1)>';
  const S = T.cleanSettings({ radius: 9999, labelColor: bad, overlap: bad, topTitle: 5, junk: 1, ents: { A: { color: bad, w: '1"' } }, order: null, chains: { A: ['A; quit', 'B'] }, copies: { 'A-2': { ch: 'A', m: ['x'] } }, pdb: '6XDG; quit' }, spec);
  assert.deepEqual([S.radius, S.labelColor, S.overlap, S.topTitle, S.junk, S.pdb], [400, '#222222', 'none', '', undefined, '']);
  assert.deepEqual(S.ents.A, { color: '#888888', exp: false, label: '' }); assert.deepEqual(S.chains.A, ['B']); assert.deepEqual(S.copies, {});
  assert.throws(() => T.cleanSettings([], spec)); assert.throws(() => T.cleanSettings({ a: 1 }, spec));
});
test('PDB codes, old and extended', () => {
  assert.deepEqual(['6xdg', ' pdb_00006XDG ', 'pdb_10006xdg', 'best', '6xd', ''].map(T.pdbId), ['6XDG', '6XDG', 'pdb_10006xdg', '', '', '']);
});
test('label markup', () => {
  assert.deepEqual(T.runs('<i>h</i>Fc<sub>2</sub> <x>').map(r => [r.text, r.i, r.size]), [['h', true, 1], ['Fc', false, 1], ['2', false, 0.7], [' <x>', false, 1]]);
});
test('modified residues belong to their chain', () => {
  const st = load('2BQR'); assert.ok(st.chains.every(c => !c.lig || c.comp !== 'GNE'));
  assert.ok(cells(run(st).r).some(c => /GNE5$/.test(c.ar + ' ' + c.br) || /GNE5$/.test(c.br)));
  const at = (rec, n, name, res, num, x) => `${rec.padEnd(6)}${String(n).padStart(5)}  ${name.padEnd(3)} ${res} A${String(num).padStart(4)}    ${x.toFixed(3).padStart(8)}   2.000   3.000  1.00 10.00           ${name[0]}  `;
  const p = CS.parse(['SEQRES   1 A    2  ALA CRO', at('ATOM', 1, 'CA', 'ALA', 1, 0), at('HETATM', 2, 'CA1', 'CRO', 2, 4), at('HETATM', 3, 'C1', 'LIG', 9, 8)].join('\n'), 'm.pdb');
  assert.deepEqual(p.chains.map(c => [c.id, c.nres]), [['A', 2], ['A\u00b7LIG', 1]]);
});
test('the copy shown is one that meets its partner', () => {
  const { g, r } = run(load('4QVC')); assert.deepEqual(roles(g), { D: 'binder', G: 'target' }); assert.equal(r.npairs, 8); // chain A does not touch the RNA
});
test('the alternate location with the highest occupancy is used', () => {
  const at = (n, alt, occ, x) => `ATOM  ${String(n).padStart(5)}  CB ${alt}SER A   1    ${x.toFixed(3).padStart(8)}   2.000   3.000  ${occ.toFixed(2)} 10.00           C  `;
  assert.equal(CS.parse([at(1, 'A', 0.3, 1), at(2, 'B', 0.7, 9)].join('\n'), 'a.pdb').x[0], 9);
  assert.equal(CS.parse([at(1, 'A', 0.5, 1), at(2, 'B', 0.5, 9)].join('\n'), 'a.pdb').x[0], 1);
});
test('kinds of contact follow their criteria', () => {
  const of = st => { const { r } = run(st); return r.csv.split('\n').slice(1).map(l => l.split(',')); };
  const pga = of(load('1BTM')); assert.ok(pga.some(v => /^K/.test(v[3]) && /Salt bridge/.test(v[6]))); // ligand phosphate or carboxylate
  // for 1BRS, all salt bridges of PISA are found, and nearly all hydrogen bonds are bonds in PISA too
  const { g, r } = run(load('1BRS')), p = T.reportContacts(T.report(read('pisa_1brs.json.gz')), g);
  const m = x => new Map(x.csv.split('\n').slice(1).map(l => { const v = l.split(','); return [v[1] + v[3], v[6]]; })), b = m(r), q = m(p);
  q.forEach((t, k) => { if (/Salt/.test(t)) assert.match(b.get(k), /Salt/, k); });
  const hb = [...b].filter(e => /H-bond/.test(e[1])); assert.ok(hb.length > 5 && hb.filter(e => /H-bond|Salt/.test(q.get(e[0]))).length >= 0.85 * hb.length);
});
