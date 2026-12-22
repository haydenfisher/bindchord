/* BindChord: drawing, controls and export. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o));
  const uniq = a => [...new Set(a)];
  const sum = a => a.reduce((s, v) => s + v, 0);
  const mod = x => ((x % 360) + 360) % 360;
  const T = window.ChordTable, own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Label markup as tspans. Baselines are moved with dy rather than dominant-baseline and baseline-shift, which Illustrator
  // and some browsers ignore: labels would sit too high there.
  const MID = 0.35; // from the middle of the letters down to the baseline, in font sizes
  const rich = (s, size) => {
    let at = 0;
    return T.runs(s).map(u => {
      const dy = (u.shift - at) * size; at = u.shift;
      const a = (u.i ? ' font-style="italic"' : '') + (u.b ? ' font-weight="bold"' : '') + (u.size !== 1 ? ` font-size="${+(u.size * size).toFixed(2)}"` : '') + (Math.abs(dy) > 1e-6 ? ` dy="${+dy.toFixed(2)}"` : '');
      return a ? `<tspan${a}>${esc(u.text)}</tspan>` : esc(u.text);
    }).join('');
  };
  const plain = s => T.runs(s).map(u => u.text).join('');

  // ---------- examples (synthetic) ----------
  const EX1 = `binder,residue,contacts,type
Nb-A,N24,3,H-bond
Nb-A,D27,2,Hydrophobic
Nb-A,F28,6,Salt bridge
Nb-A,V31,4,H-bond
Nb-A,R33,7,H-bond
Nb-A,E35,7,H-bond
Nb-A,Y58,2,Hydrophobic
Nb-A,Y60,1,Salt bridge
Nb-A,Q61,1,Hydrophobic
Nb-A,D64,3,H-bond
Nb-A,G98,5,Hydrophobic
Nb-A,W101,6,H-bond
Fab-C,Q61,5,H-bond
Fab-C,D64,2,Hydrophobic
Fab-C,I66,4,H-bond
Fab-C,G98,3,Hydrophobic
Fab-C,W101,7,Salt bridge
Fab-C,S104,2,H-bond
Fab-C,H105,5,Hydrophobic
Fab-C,M140,3,H-bond
Fab-C,S142,6,Hydrophobic
Fab-C,E145,4,Salt bridge
Fab-C,H147,2,H-bond
Fab-C,T150,5,Hydrophobic
Fab-C,E152,3,H-bond
Fab-C,P178,4,Hydrophobic
Fab-C,S181,2,H-bond
Nb-B,H147,3,H-bond
Nb-B,T150,6,Hydrophobic
Nb-B,E152,2,Salt bridge
Nb-B,S155,5,H-bond
Nb-B,P158,4,Hydrophobic
Nb-B,S181,3,H-bond
Nb-B,F183,7,Hydrophobic
Nb-B,M186,2,H-bond
Nb-B,Q190,5,H-bond
Nb-B,T192,4,Hydrophobic
Nb-B,Q195,3,H-bond
Nb-B,R198,6,Salt bridge`;
  const EX2 = `binder,binder_residue,target,residue,contacts,type
Nb-A,S31,Receptor,K45,2,Other
Nb-A,Y32,Receptor,K45,4,H-bond
Nb-A,R52,Receptor,E48,5,Salt bridge
Nb-A,W53,Receptor,L49,6,Hydrophobic
Nb-A,Y99,Receptor,F51,7,Hydrophobic
Nb-A,D101,Receptor,R54,5,Salt bridge
Nb-A,G102,Receptor,N55,2,H-bond
Nb-A,Y104,Receptor,N55,3,H-bond
Nb-A,Y104,Receptor,Y58,4,Hydrophobic
Nb-A,L105,Co-receptor,P112,3,Hydrophobic
Nb-A,R106,Co-receptor,D114,6,Salt bridge
Nb-A,T107,Co-receptor,S115,2,H-bond
Fab-C,H:Y33,Receptor,Y58,5,Hydrophobic
Fab-C,H:W50,Receptor,P60,4,Hydrophobic
Fab-C,H:D52,Receptor,K62,6,Salt bridge
Fab-C,H:S56,Receptor,T63,2,H-bond
Fab-C,H:R98,Receptor,E66,5,Salt bridge
Fab-C,H:Y100A,Receptor,F67,6,Hydrophobic
Fab-C,H:Y100A,Receptor,N55,2,H-bond
Fab-C,H:Y100B,Receptor,F67,3,Hydrophobic
Fab-C,H:G100C,Receptor,Q70,2,H-bond
Fab-C,L:N32,Co-receptor,E118,3,H-bond
Fab-C,L:Y49,Co-receptor,L120,4,Hydrophobic
Fab-C,L:S91,Co-receptor,N121,2,H-bond
Fab-C,L:W96,Co-receptor,Y124,6,Hydrophobic
Fab-C,L:W96,Receptor,Q70,2,Other`;
  const EXAMPLES = {
    1: { data: EX1, groups: 'Domain 1 | 1-115 | #6e6e6e\nDomain 2 | 116-220 | #b4b4b4',
      ents: { 'Nb-A': { color: '#3a55d4', exp: false, label: '' }, 'Fab-C': { color: '#b3261e', exp: false, label: '' }, 'Nb-B': { color: '#8b3fc9', exp: false, label: '' }, 'Target protein': { color: '#9a9a9a', exp: true, label: '' } },
      order: { top: ['Nb-A', 'Fab-C', 'Nb-B'], bottom: ['Target protein'] }, topTitle: 'Binders', botTitle: '', overlap: 'none', colorBy: 'binder' },
    2: { data: EX2, groups: 'CDR1 | 27-35 | #f0b44c | Nb-A\nCDR2 | 50-58 | #6aaa6f | Nb-A\nCDR3 | 95-110 | #d0679a | Nb-A\nHeavy | H:1-250 | #b3261e | Fab-C\nLight | L:1-250 | #e3867f | Fab-C',
      ents: { 'Nb-A': { color: '#3a55d4', exp: true, label: '' }, 'Fab-C': { color: '#b3261e', exp: true, label: '' }, Receptor: { color: '#8c8c8c', exp: true, label: '' }, 'Co-receptor': { color: '#b9a77c', exp: true, label: '' } },
      order: { top: ['Nb-A', 'Fab-C'], bottom: ['Receptor', 'Co-receptor'] }, topTitle: '', botTitle: '', overlap: 'dot', colorBy: 'binder' }
  };
  const PAL = {
    default: ['#3a55d4', '#b3261e', '#8b3fc9', '#d98a0b', '#16865f', '#0b7fa8', '#c2417a', '#5d6b2f'],
    okabe: ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00', '#56B4E9', '#F0E442', '#000000'],
    tol: ['#4477AA', '#EE6677', '#228833', '#CCBB44', '#66CCEE', '#AA3377', '#BBBBBB'],
    greys: ['#333333', '#666666', '#999999', '#bbbbbb'],
    festive: ['#c8102e', '#1e7d4f', '#d4a017', '#7a1f3d', '#2e9e6a', '#b5651d', '#0b5d3b', '#e05a47']
  };
  const TGREY = ['#9a9a9a', '#b9a77c', '#7f9fb5', '#a88fb0'];
  const KNOWN_TYPES = ['salt bridge', 'h-bond', 'hydrophobic', 'other']; // types found from structures: fixed colour slots

  const DEF = Object.assign({
    binderWidth: 4, entGap: 1.5, resGap: 0.8, groupGap: 0, sideGap: 30, rot: 0, topDir: 'ltr', botDir: 'ltr',
    radius: 200, track: 9, linkGap: 2, resFill: 0.92, binFill: 0.95, bend: 0, opacity: 0.6, stroke: 0.6,
    weightMode: 'equal', single: '#7a7a7a', typeColors: '#c1121f, #0b4f8a, #d98a0b, #16865f, #6a4c93, #555555',
    minW: 0, hiddenTypes: [], chainPrefix: true, overlapColor: '#c1121f',
    font: 'Arial, Helvetica, sans-serif', resFont: 12, binFont: 12, nameFont: 16, titleFont: 20,
    labelPad: 5, titlePad: 10, labelColor: '#222222', titleColor: '#5a5a5a', showNames: true, labelFit: 'auto',
    widthMM: 89, dpi: '600', transparent: false,
    weightCol: 'contacts', src: '', pdb: '', cmpAlign: true, cmpFade: true, cmpTitle: ''
  }, clone(EXAMPLES[1]));

  const KEY = 'chord-map-v3';
  // S.src: where the data came from; S.pdb: its PDB code, only when the structure really is that entry;
  // S.copies: symmetry copies of chains in the figure; S.cmp: the other table when two are compared
  let S = Object.assign(clone(DEF), { chains: {}, copies: {}, cmp: null });
  let firstVisit = false;
  try { firstVisit = !localStorage.getItem(KEY); } catch (e) {}

  // ---------- controls ----------
  const LAYOUT = [['radius', 'Circle radius', 80, 400, 5, ''], ['track', 'Track thickness', 2, 40, 1, ''], ['sideGap', 'Gap top–bottom', 0, 90, 1, '°'],
    ['entGap', 'Gap between molecules', 0, 20, 0.1, '°'], ['resGap', 'Gap between residues', 0, 5, 0.05, '°'], ['groupGap', 'Extra gap between groups', 0, 20, 0.5, '°'], ['rot', 'Rotation', -180, 180, 1, '°']];
  const RIB = [['opacity', 'Opacity', 0.05, 1, 0.05, ''], ['stroke', 'White outline', 0, 3, 0.1, ''], ['bend', 'Bend outward', 0, 0.8, 0.02, ''],
    ['linkGap', 'Gap to track', 0, 20, 0.5, ''], ['resFill', 'Fill at residue', 0.3, 1, 0.01, ''], ['binFill', 'Fill at sector', 0.3, 1, 0.01, '']];
  const LAB = [['resFont', 'Residue labels', 4, 30, 0.5, ''], ['binFont', 'Sector labels', 4, 30, 0.5, ''], ['nameFont', 'Molecule names', 4, 40, 0.5, ''],
    ['titleFont', 'Titles', 4, 48, 0.5, ''], ['labelPad', 'Label distance', 0, 30, 0.5, ''], ['titlePad', 'Title distance', 0, 60, 1, '']];
  const rowHTML = ([k, l, mn, mx, st]) => `<div class="row"><label for="c-${k}">${l}</label><input type="range" id="c-${k}" min="${mn}" max="${mx}" step="${st}"><output id="o-${k}"></output></div>`;
  $('layoutSec').insertAdjacentHTML('beforeend', LAYOUT.map(rowHTML).join(''));
  $('ribSec').querySelector('h3').insertAdjacentHTML('beforebegin', RIB.map(rowHTML).join(''));
  $('labSec').insertAdjacentHTML('beforeend', LAB.map(rowHTML).join(''));
  const UNITS = Object.fromEntries([...LAYOUT, ...RIB, ...LAB].map(r => [r[0], r[5]]).concat([['binderWidth', '×'], ['minW', ''], ['widthMM', ' mm']]));
  const SLIDERS = Object.keys(UNITS);
  const PLAIN = ['topDir', 'botDir', 'colorBy', 'weightMode', 'single', 'typeColors', 'font', 'labelColor', 'titleColor', 'topTitle', 'botTitle', 'overlap', 'overlapColor', 'dpi', 'labelFit', 'weightCol', 'cmpTitle'];
  const CHECKS = ['transparent', 'showNames', 'chainPrefix', 'cmpAlign', 'cmpFade'];
  const SPEC = { def: DEF, colors: ['single', 'overlapColor', 'labelColor', 'titleColor'],
    range: Object.fromEntries(SLIDERS.map(k => [k, k === 'minW' ? [0, Infinity] : [+$('c-' + k).min, +$('c-' + k).max]])),
    options: Object.fromEntries(PLAIN.filter(k => $('c-' + k).tagName === 'SELECT').map(k => [k, [...$('c-' + k).options].map(o => o.value)])) };
  const clean = o => T.cleanSettings(o, SPEC);
  try {
    const st = JSON.parse(localStorage.getItem(KEY));
    if (st) {
      if (st.src === undefined) { // saved by a version before 1.4
        st.src = localStorage.getItem(KEY + '-src') || '';
        const m = /^([0-9]\w{3})\.cif$/i.exec(st.src); if (m && /binder_chain/.test(String(st.data).split('\n')[0])) st.pdb = m[1].toUpperCase();
      }
      S = clean(st);
    }
  } catch (e) {}

  const parseData = text => T.parse(text, { area: S.weightCol === 'area' }), resInfo = T.resInfo;
  const cmpRes = (x, y) => x.info.ch.localeCompare(y.info.ch, undefined, { numeric: true }) || (isNaN(x.info.num) - isNaN(y.info.num)) ||
    (x.info.num - y.info.num) || x.info.ins.localeCompare(y.info.ins) || x.lab.localeCompare(y.lab, undefined, { numeric: true });
  function parseGroups(text) {
    return text.split(/\r?\n/).map(l => l.split('|').map(s => s.trim())).filter(p => p.length >= 2 && p[0]).map(p => {
      const m = p[1].match(/^(?:([^:\s]+)\s*:\s*)?(-?\d+)(?:\s*(?:-|–|to|\.\.)\s*(-?\d+))?$/);
      if (!m) return null;
      return { name: p[0], ch: m[1] || '', lo: +m[2], hi: m[3] !== undefined ? +m[3] : +m[2], color: /^#[0-9a-f]{3,8}$/i.test(p[2] || '') ? p[2] : null, ent: (p[3] || '').toLowerCase() };
    }).filter(Boolean);
  }

  // ---------- model ----------
  function reconcile(side, names, defColor, defExp) {
    S.order[side] = S.order[side].filter(n => names.includes(n)).concat(names.filter(n => !S.order[side].includes(n)));
    S.order[side].forEach((n, i) => { if (!own(S.ents, n)) S.ents[n] = { color: defColor[i % defColor.length], exp: defExp, label: '' }; });
  }
  // Model of one circle. other: the table it is compared with; with `align`, the residues of both tables get a place,
  // so the same residue sits at the same angle in both circles.
  function buildModel(text, other, align) {
    const D = parseData(text);
    if (D.error) return D;
    const rows = D.rows, oRows = (other && other.rows) || [], every = align ? rows.concat(oRows) : rows;
    S.order = S.order || { top: [], bottom: [] };
    reconcile('top', uniq(rows.concat(oRows).map(r => r.a)), PAL.default, false);
    reconcile('bottom', uniq(rows.concat(oRows).map(r => r.b)), TGREY, true);
    const topN = uniq(every.map(r => r.a)), botN = uniq(every.map(r => r.b));
    const hasT = {}, hasB = {};
    topN.forEach(n => { hasT[n] = true; }); botN.forEach(n => { hasB[n] = true; });
    every.forEach(r => { if (!r.ar) hasT[r.a] = false; if (!r.br) hasB[r.b] = false; });
    const expT = n => !!(S.ents[n].exp && hasT[n]), expB = n => !!(S.ents[n].exp && hasB[n]);
    // the four types found from structures keep a fixed order (and so fixed colours); other types follow in order of appearance
    const ki = t => { const k = KNOWN_TYPES.indexOf(t.toLowerCase()); return k < 0 ? 99 : k; };
    const types = uniq(rows.concat(oRows).map(r => r.t).filter(Boolean)).map((t, i) => [t, i]).sort((a, b) => ki(a[0]) - ki(b[0]) || a[1] - b[1]).map(x => x[0]);
    const hidden = new Set(S.hiddenTypes);
    const gather = rs => {
      const agg = new Map();
      for (const r of rs) {
        if (r.t && hidden.has(r.t)) continue;
        const eA = expT(r.a), eB = expB(r.b);
        const ka = eA ? r.a + '\u0001' + r.ar : r.a, kb = eB ? r.b + '\u0001' + r.br : r.b, k = ka + '\u0002' + kb;
        let l = agg.get(k);
        if (!l) { l = { k, ka, kb, a: r.a, ar: eA ? r.ar : '', b: r.b, br: eB ? r.br : '', w: 0, tw: {} }; agg.set(k, l); }
        l.w += r.w; if (r.t) l.tw[r.t] = (l.tw[r.t] || 0) + r.w;
      }
      return [...agg.values()];
    };
    let links = gather(rows);
    links.forEach(l => { let bw = -1; l.t = ''; for (const t in l.tw) if (l.tw[t] > bw) { bw = l.tw[t]; l.t = t; } });
    const maxW = links.reduce((m, l) => Math.max(m, l.w), 0), intW = links.every(l => Number.isInteger(l.w));
    links = links.filter(l => l.w >= S.minW);
    const oLinks = oRows.length ? gather(oRows).filter(l => l.w >= S.minW) : [], oKeys = new Set(oLinks.map(l => l.k));
    links.forEach(l => { l.shared = oKeys.has(l.k); });
    const groups = parseGroups(S.groups);
    const groupOf = (ent, info) => groups.findIndex(g => (!g.ent || g.ent === ent.toLowerCase()) && (!g.ch || g.ch === info.ch) && info.num >= g.lo && info.num <= g.hi);
    const bySide = { t: new Map(), b: new Map() };
    (align ? links.concat(oLinks) : links).forEach(l => {
      (bySide.t.get(l.a) || bySide.t.set(l.a, []).get(l.a)).push(l);
      (bySide.b.get(l.b) || bySide.b.set(l.b, []).get(l.b)).push(l);
    });
    const mkSide = (names, side) => {
      const items = [];
      for (const n of names) {
        const ls = bySide[side].get(n); if (!ls) continue;
        if (side === 't' ? expT(n) : expB(n)) {
          const its = uniq(ls.map(l => (side === 't' ? l.ar : l.br))).map(lab => { const info = resInfo(lab); return { key: n + '\u0001' + lab, ent: n, lab, info, res: true, units: 1, g: groupOf(n, info) }; });
          its.sort(cmpRes); items.push(...its);
        } else items.push({ key: n, ent: n, lab: n, res: false, units: +(S.ents[n].w || S.binderWidth), g: -1 });
      }
      return items;
    };
    const top = mkSide(S.order.top, 't'), bot = mkSide(S.order.bottom, 'b');
    const base = { types, maxW, intW, nRows: rows.length, warn: D.warn, hasArea: D.hasArea };
    if (!top.length || !bot.length) return Object.assign(base, { error: 'Nothing to draw with the current filters.' });
    const gapsOf = arr => arr.map((it, i) => (i === 0 ? 0 : it.ent !== arr[i - 1].ent ? S.entGap : it.g !== arr[i - 1].g ? S.resGap + S.groupGap : S.resGap));
    const tP = S.topDir === 'ltr' ? top : [...top].reverse();
    const bP = S.botDir === 'ltr' ? [...bot].reverse() : bot;
    const gT = gapsOf(tP), gB = gapsOf(bP);
    const u = (360 - sum(gT) - sum(gB) - 2 * S.sideGap) / (sum(top.map(x => x.units)) + sum(bot.map(x => x.units)));
    if (!(u > 0)) return Object.assign(base, { error: 'The gaps take up the whole circle: reduce the gaps or sector widths.' });
    let cur = S.rot - (sum(tP.map(x => x.units)) * u + sum(gT)) / 2;
    tP.forEach((it, i) => { cur += gT[i]; it.a0 = cur; it.a1 = cur + it.units * u; it.mid = (it.a0 + it.a1) / 2; it.side = 't'; cur = it.a1; });
    cur += S.sideGap;
    bP.forEach((it, i) => { cur += gB[i]; it.a0 = cur; it.a1 = cur + it.units * u; it.mid = (it.a0 + it.a1) / 2; it.side = 'b'; cur = it.a1; });
    const items = [...tP, ...bP]; items.forEach((it, i) => { it.i = i; it.ls = []; });
    const byKey = new Map(items.map(it => [it.side + it.key, it]));
    links.forEach(l => { l.A = byKey.get('t' + l.ka); l.B = byKey.get('b' + l.kb); l.A.ls.push(l); l.B.ls.push(l); });
    const wt = l => (S.weightMode === 'weight' ? Math.max(l.w, 0) : 1);
    items.forEach(it => {
      const top_ = it.side === 't', partner = l => (top_ ? l.B.mid : l.A.mid);
      it.ls.sort((x, y) => mod(partner(y) - it.mid) - mod(partner(x) - it.mid));
      const tot = sum(it.ls.map(wt)) || 1, span = it.a1 - it.a0, W = span * (it.res ? S.resFill : S.binFill);
      let c = it.a0 + (span - W) / 2;
      it.ls.forEach(l => { const w = W * wt(l) / tot; if (top_) l.sa = [c, c + w]; else l.sb = [c, c + w]; c += w; });
      it.partners = new Set(it.ls.map(l => (top_ ? l.b : l.a))).size;
    });
    return Object.assign(base, { items, links, groups, u, expT, expB, hasT, hasB });
  }

  // ---------- geometry ----------
  const pt = (a, r) => { const t = a * Math.PI / 180; return [r * Math.sin(t), -r * Math.cos(t)]; };
  const P = (a, r) => pt(a, r).map(v => v.toFixed(2)).join(',');
  const sector = (a0, a1, r0, r1) => { const L = a1 - a0 > 180 ? 1 : 0; return `M${P(a0, r1)}A${r1},${r1} 0 ${L} 1 ${P(a1, r1)}L${P(a1, r0)}A${r0},${r0} 0 ${L} 0 ${P(a0, r0)}Z`; };
  function ribbon(a, b, r, bend) {
    const ua = pt((a[0] + a[1]) / 2, 1), ub = pt((b[0] + b[1]) / 2, 1);
    const cp = (((ua[0] + ub[0]) / 2) * r * bend).toFixed(2) + ',' + (((ua[1] + ub[1]) / 2) * r * bend).toFixed(2);
    const la = a[1] - a[0] > 180 ? 1 : 0, lb = b[1] - b[0] > 180 ? 1 : 0;
    return `M${P(a[0], r)}A${r},${r} 0 ${la} 1 ${P(a[1], r)}Q${cp} ${P(b[0], r)}A${r},${r} 0 ${lb} 1 ${P(b[1], r)}Q${cp} ${P(a[0], r)}Z`;
  }
  function label(a, r, html, size, attr) {
    const [x, y] = pt(a, r), right = mod(a) < 180, rot = right ? a - 90 : a + 90;
    return `<text ${attr} x="${x.toFixed(2)}" y="${y.toFixed(2)}" transform="rotate(${rot.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})" text-anchor="${right ? 'start' : 'end'}" font-size="${size}" dy="${(size * MID).toFixed(2)}">${html}</text>`;
  }

  // ---------- render ----------
  const svg = $('fig');
  // M is the circle being edited; ML the one it is compared with, drawn to its left
  let M = null, ML = null, lastTypeSig = null;
  const itemOf = id => (String(id)[0] === 'L' ? ML && ML.items : M && M.items || []).find(x => x.id === String(id));
  const entLabel = n => (S.ents[n] && S.ents[n].label) || n;
  const resLabel = lab => (S.chainPrefix ? lab : lab.replace(/^[^:]+:/, ''));
  function render() {
    const cmp = S.cmp, A = cmp ? parseData(cmp.data) : null, B = cmp ? parseData(S.data) : null;
    ML = cmp ? buildModel(cmp.data, B, S.cmpAlign) : null;
    M = buildModel(S.data, A, cmp && S.cmpAlign);
    if (ML && ML.error && !M.error) M.error = 'Left figure: ' + ML.error;
    $('msg').textContent = M.error || '';
    renderEntTables();
    renderFilters();
    renderCompare(A, B);
    const warn = M.warn || []; $('dataNote').textContent = warn.length ? 'Check the table: ' + warn.join('; ') + '.' : '';
    if (M.error) { svg.innerHTML = ''; $('stats').textContent = ''; $('printNote').textContent = ''; $('srcChip').textContent = S.src; closePop(); return; }
    const models = ML ? [ML, M] : [M], { items, links } = M;
    models.forEach((m, p) => m.items.forEach(it => { it.id = (ML && !p ? 'L' : '') + it.i; }));
    const R = S.radius, H = S.track, rL = R - S.linkGap;
    const tcol = S.typeColors.split(/[,\s]+/).filter(c => /^#[0-9a-f]{3,8}$/i.test(c));
    const types = uniq(models.flatMap(m => m.types));
    // fixed slots only when the table uses the structure-derived type names; otherwise colours follow the order of appearance
    const anyKnown = types.some(x => KNOWN_TYPES.includes(x.toLowerCase()));
    const typeSlot = t => { if (!anyKnown) return types.indexOf(t); const k = KNOWN_TYPES.indexOf(t.toLowerCase()); return k >= 0 ? k : KNOWN_TYPES.length + types.filter(x => !KNOWN_TYPES.includes(x.toLowerCase())).indexOf(t); };
    const typeCol = t => (t ? tcol[typeSlot(t) % tcol.length] || '#888' : '#999');
    const dot = S.overlap === 'dot' || S.overlap === 'both', bold = S.overlap === 'bold' || S.overlap === 'both';
    const dotR = Math.max(1.5, S.resFont * 0.2), rLab = R + H + S.labelPad + (dot ? 2 * dotR + 2 : 0);
    const shared = it => it.res && it.partners > 1;
    // crowded residue labels: shrink them to the space between neighbours, then skip labels that would still overlap
    const fits = models.map(m => fitLabels(m.items, rLab)), fit = { font: Math.min(...fits.map(f => f.font)), skipped: sum(fits.map(f => f.skipped)) };
    const tip = l => `${l.a}${l.ar ? ' ' + l.ar : ''} – ${l.b}${l.br ? ' ' + l.br : ''} (${+l.w.toFixed(2)}${l.t ? ', ' + l.t : ''})`;
    const circle = m => {
      const itemCol = it => (it.res && it.g >= 0 && m.groups[it.g].color) || S.ents[it.ent].color;
      const color = l => ML && S.cmpFade && l.shared ? '#c4c8ce' : S.colorBy === 'target' ? S.ents[l.b].color : S.colorBy === 'group' ? itemCol(l.B) : S.colorBy === 'type' ? typeCol(l.t) : S.colorBy === 'single' ? S.single : S.ents[l.a].color;
      const faint = it => (it.ls.length ? '' : ' opacity="0.35"'); // residue without contacts here, kept for the comparison
      const draw = ML && S.cmpFade ? m.links.slice().sort((x, y) => y.shared - x.shared) : m.links;
      let o = '<g data-part="content"><g>' + draw.map(l => `<path class="rib" data-a="${l.A.id}" data-b="${l.B.id}" d="${ribbon(l.sa, l.sb, rL, S.bend)}" fill="${color(l)}" fill-opacity="${S.opacity}" stroke="#fff" stroke-width="${S.stroke}" stroke-opacity="${S.stroke > 0 ? 1 : 0}"><title>${esc(tip(l))}</title></path>`).join('') + '</g>';
      o += '<g>' + m.items.map(it => `<path data-i="${it.id}" d="${sector(it.a0, it.a1, R, R + H)}" fill="${itemCol(it)}"${faint(it)}><title>${esc(it.res ? it.ent + ' ' + it.lab : it.ent)}</title></path>`).join('') + '</g>';
      if (dot) o += `<g fill="${S.overlapColor}">` + m.items.filter(shared).map(it => { const [x, y] = pt(it.mid, R + H + S.labelPad / 2 + dotR + 1); return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${dotR.toFixed(2)}"/>`; }).join('') + '</g>';
      o += `<g data-part="labels" fill="${S.labelColor}">` + m.items.filter(it => !it.noLab).map(it => it.res
        ? label(it.mid, rLab, esc(resLabel(it.lab)), fit.font, `data-i="${it.id}" data-e="${esc(it.side + it.ent)}"${faint(it)}${bold && shared(it) ? ` font-weight="bold" fill="${S.overlapColor}"` : ''}`)
        : label(it.mid, R + H + S.labelPad, rich(entLabel(it.ent), S.binFont), S.binFont, `data-i="${it.id}"${faint(it)}`)).join('') + '</g>';
      return o + `<g data-part="names" fill="${S.titleColor}" font-size="${S.nameFont}"></g></g><g data-part="titles" fill="${S.titleColor}" font-size="${S.titleFont}" text-anchor="middle"></g>`;
    };
    svg.innerHTML = `<rect id="bgRect" fill="#fff"/>` + models.map((m, p) => `<g data-pane="${p}" font-family="${esc(S.font)}">${circle(m)}</g>`).join('') + `<g id="heads" font-family="${esc(S.font)}" fill="${S.labelColor}" font-size="${S.titleFont}" font-weight="bold" text-anchor="middle"></g><g id="legend" font-family="${esc(S.font)}"></g>`;

    const box = els => { const b = els.map(g => g.getBBox()).filter(x => x.width || x.height); const x0 = Math.min(...b.map(q => q.x)), y0 = Math.min(...b.map(q => q.y)); return { x0, y0, x1: Math.max(...b.map(q => q.x + q.width)), y1: Math.max(...b.map(q => q.y + q.height)) }; };
    const panes = [...svg.querySelectorAll('[data-pane]')].map((g, p) => {
      const part = k => g.querySelector(`[data-part="${k}"]`);
      // names of molecules drawn as residues, just outside their longest label
      if (S.showNames) {
        const ents = new Map();
        models[p].items.filter(it => it.res).forEach(it => { const k = it.side + it.ent; const e = ents.get(k) || { ent: it.ent, a0: it.a0, a1: it.a1, ext: 0 }; e.a0 = Math.min(e.a0, it.a0); e.a1 = Math.max(e.a1, it.a1); ents.set(k, e); });
        g.querySelectorAll('text[data-e]').forEach(t => { const e = ents.get(t.dataset.e); if (e) e.ext = Math.max(e.ext, t.getComputedTextLength()); });
        part('names').innerHTML = [...ents.values()].map(e => {
          const mid = (e.a0 + e.a1) / 2, r = rLab + e.ext + S.titlePad * 0.6, [x, y] = pt(mid, r);
          const anchor = x > 0.3 * r ? 'start' : x < -0.3 * r ? 'end' : 'middle';
          const dy = anchor !== 'middle' ? S.nameFont * MID : y > 0 ? S.nameFont * 0.8 : 0;
          return `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="${anchor}"${dy ? ` dy="${dy.toFixed(2)}"` : ''}>${rich(entLabel(e.ent), S.nameFont)}</text>`;
        }).join('');
      }
      const bb = part('content').getBBox();
      let tt = '';
      if (S.topTitle.trim()) tt += `<text data-title="top" x="0" y="${(bb.y - S.titlePad).toFixed(1)}">${rich(S.topTitle, S.titleFont)}</text>`;
      if (S.botTitle.trim()) tt += `<text data-title="bottom" x="0" y="${(bb.y + bb.height + S.titlePad + S.titleFont * 0.8).toFixed(1)}">${rich(S.botTitle, S.titleFont)}</text>`;
      part('titles').innerHTML = tt;
      return { g, dx: 0, bb, box: box([part('content'), part('titles')]) };
    });
    if (ML) {
      panes[1].dx = +(panes[0].box.x1 - panes[1].box.x0 + 36).toFixed(2);
      panes[1].g.setAttribute('transform', `translate(${panes[1].dx} 0)`);
      const y = Math.min(...panes.map(p => p.box.y0)) - S.titlePad - 4;
      $('heads').innerHTML = [S.cmp.title, S.cmpTitle].map((t, p) => (t.trim() ? `<text data-title="cmp${p}" x="${panes[p].dx}" y="${y.toFixed(1)}">${rich(t, S.titleFont)}</text>` : '')).join('');
    }
    const last = panes[panes.length - 1];
    if ((S.colorBy === 'type' && types.length) || (ML && S.cmpFade)) {
      const fs = S.resFont, lx = +(last.bb.x + last.bb.width + last.dx + 16).toFixed(2), y0 = last.bb.y;
      const rows = (S.colorBy === 'type' ? types.filter(t => !S.hiddenTypes.includes(t)).map(t => [typeCol(t), t]) : []).concat(ML && S.cmpFade ? [['#c4c8ce', 'In both']] : []);
      $('legend').innerHTML = rows.map(([c, t], i) => `<rect x="${lx}" y="${(y0 + i * fs * 1.6).toFixed(2)}" width="${fs}" height="${fs}" fill="${c}" fill-opacity="${Math.max(S.opacity, 0.5)}"/><text x="${(lx + fs * 1.5).toFixed(2)}" y="${(y0 + i * fs * 1.6 + fs / 2).toFixed(2)}" dy="${(fs * MID).toFixed(2)}" font-size="${fs}" fill="${S.labelColor}">${esc(t)}</text>`).join('');
    }
    const ex = [$('heads'), $('legend')].map(g => g.getBBox()).filter(b => b.width || b.height).map(b => ({ x0: b.x, y0: b.y, x1: b.x + b.width, y1: b.y + b.height }));
    const all = panes.map(p => ({ x0: p.box.x0 + p.dx, x1: p.box.x1 + p.dx, y0: p.box.y0, y1: p.box.y1 })).concat(ex);
    const x0 = Math.min(...all.map(b => b.x0)), y0 = Math.min(...all.map(b => b.y0)), x1 = Math.max(...all.map(b => b.x1)), y1 = Math.max(...all.map(b => b.y1));
    const pad = 12, vb = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad].map(v => +v.toFixed(1));
    svg.setAttribute('viewBox', vb.join(' '));
    const bg = $('bgRect');
    ['x', 'y', 'width', 'height'].forEach((k, i) => bg.setAttribute(k, vb[i]));
    bg.setAttribute('fill', S.transparent ? 'none' : '#fff');
    $('plate').classList.toggle('tr', S.transparent);
    $('plate').style.setProperty('--ar', (vb[2] / vb[3]).toFixed(4));
    $('plate').style.setProperty('--wmm', S.widthMM);
    M.vb = vb;
    const live = items.filter(i => i.ls.length);
    const nT = new Set(live.filter(i => i.side === 't').map(i => i.ent)).size, nB = new Set(live.filter(i => i.side === 'b').map(i => i.ent)).size;
    const nR = live.filter(i => i.res).length, nS = live.filter(shared).length;
    const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    $('stats').textContent = `${ML ? 'Right: ' : ''}${pl(nR, 'residue')} · ${pl(links.length, 'ribbon')}${nS ? ` · ${pl(nS, 'shared residue')}` : ''} · residue = ${M.u.toFixed(2)}°`;
    $('srcChip').textContent = (ML ? `${S.cmp.src || S.cmp.title || 'Left'} vs ` : '') + (S.src ? S.src + ' · ' : '') + `${pl(nT, 'binder')} · ${pl(nB, 'target')}`;
    $('bSizeChip').textContent = `${S.widthMM} mm · ${S.widthMM <= 95 ? 'single column' : S.widthMM <= 140 ? '1.5 columns' : 'full width'}`;
    const k = S.widthMM / vb[2] / 0.35278, px = Math.round(S.widthMM / 25.4 * +S.dpi);
    const fitNote = (fit.font < S.resFont - 0.01 ? ' (shrunk to fit)' : '') + (fit.skipped ? `, ${fit.skipped} skipped` : '');
    $('printNote').textContent = `At ${S.widthMM} mm: residue labels ${(fit.font * k).toFixed(1)} pt${fitNote} · sector labels ${(S.binFont * k).toFixed(1)} pt · names ${(S.nameFont * k).toFixed(1)} pt · titles ${(S.titleFont * k).toFixed(1)} pt · PNG ${px} × ${Math.round(px * vb[3] / vb[2])} px`;
    $('printNote').title = $('printNote').textContent;
    if (!$('pop').hidden) fillPop();
  }

  // comparison panel: what is compared, and how many residue pairs the two tables share
  let C = null;
  function renderCompare(A, B) {
    $('cmpOff').hidden = !!S.cmp; $('cmpOn').hidden = !S.cmp; C = null;
    if (!S.cmp) return;
    if (document.activeElement !== $('cmpLeft')) $('cmpLeft').value = S.cmp.title;
    if (A.error || B.error) { $('cmpNote').textContent = A.error || B.error; return; }
    C = T.compare(A.rows, B.rows);
    const n = (rs, k) => new Set(rs.map(r => r[k])), common = k => [...n(A.rows, k)].some(x => n(B.rows, k).has(x));
    $('cmpNote').textContent = common('a') && common('b')
      ? `Residue pairs: ${C.both} in both, ${C.only1} only on the left, ${C.only2} only on the right.`
      : 'The two tables have no ' + (common('a') ? 'target' : common('b') ? 'binder' : 'molecule') + ' name in common, so nothing can be matched. Give the same molecules the same names in the Data panel (chain table), then find contacts again.';
  }

  function fitLabels(items, rLab) {
    const res = items.filter(it => it.res);
    res.forEach(it => { it.noLab = false; });
    const need = f => f * 1.15 / rLab * 180 / Math.PI; // degrees of arc one label line needs at the label radius
    const sides = ['t', 'b'].map(sd => res.filter(it => it.side === sd).sort((x, y) => x.mid - y.mid));
    let gap = Infinity;
    sides.forEach(arr => { for (let i = 1; i < arr.length; i++) gap = Math.min(gap, arr[i].mid - arr[i - 1].mid); });
    const mode = S.labelFit || 'auto', fitF = gap * Math.PI / 180 * rLab / 1.15;
    let font = S.resFont;
    if (mode === 'shrink') font = Math.max(2, Math.min(S.resFont, fitF));
    else if (mode === 'auto') font = Math.max(S.resFont * 0.6, Math.min(S.resFont, fitF));
    let skipped = 0;
    if ((mode === 'thin' || mode === 'auto') && font > fitF + 1e-6) {
      const d = need(font) * 0.98;
      sides.forEach(arr => {
        let last = -Infinity;
        // shared residues are labelled first; the rest fill the space left between them
        const keep = new Set();
        arr.filter(it => it.partners > 1).forEach(it => { if (it.mid - last >= d) { keep.add(it); last = it.mid; } });
        const kept = [...keep];
        arr.forEach(it => {
          if (keep.has(it)) return;
          if (kept.every(k => Math.abs(k.mid - it.mid) >= d)) { keep.add(it); kept.push(it); } else { it.noLab = true; skipped++; }
        });
      });
    }
    return { font, skipped };
  }

  function renderEntTables() {
    [['top', 'entTop', M.hasT || {}], ['bottom', 'entBot', M.hasB || {}]].forEach(([side, id, has]) => {
      const tb = $(id);
      if (tb.contains(document.activeElement)) return;
      const names = S.order[side] || [];
      tb.innerHTML = names.map((n, i) => {
        const e = S.ents[n], canExp = !!has[n], exp = e.exp && canExp;
        return `<tr data-n="${esc(n)}" data-side="${side}">
          <td><input type="color" value="${esc(e.color)}" data-k="color" aria-label="Colour of ${esc(n)}"></td>
          <td><input type="text" value="${esc(e.label || '')}" placeholder="${esc(n)}" data-k="label" aria-label="Label for ${esc(n)}" spellcheck="false"></td>
          <td class="c"><input type="checkbox" data-k="exp" ${exp ? 'checked' : ''} ${canExp ? '' : 'disabled title="No residue column for this molecule"'} aria-label="Show residues of ${esc(n)}"></td>
          <td><input type="number" min="0.1" step="0.5" placeholder="${S.binderWidth}" value="${e.w ?? ''}" data-k="w" ${exp ? 'disabled' : ''} aria-label="Sector width of ${esc(n)}"></td>
          <td style="white-space:nowrap"><button class="ico" data-mv="-1" ${i ? '' : 'disabled'} aria-label="Move ${esc(n)} earlier">↑</button> <button class="ico" data-mv="1" ${i < names.length - 1 ? '' : 'disabled'} aria-label="Move ${esc(n)} later">↓</button></td></tr>`;
      }).join('');
    });
  }
  function renderFilters() {
    const types = M.types || [];
    const sig = types.join('\u0001') + '|' + S.hiddenTypes.join('\u0001');
    if (sig !== lastTypeSig) {
      lastTypeSig = sig;
      $('typeFilters').innerHTML = types.map(t => `<label class="chk"><input type="checkbox" data-t="${esc(t)}" ${S.hiddenTypes.includes(t) ? '' : 'checked'}> ${esc(t)}</label>`).join('');
    }
    const mx = Math.max(1, Math.ceil(M.maxW || 1)), sl = $('c-minW');
    sl.max = mx; sl.step = M.intW === false ? 0.1 : 1;
    if (+sl.value !== S.minW) sl.value = S.minW;
    $('c-weightCol').options[1].disabled = !M.hasArea;
  }

  // ---------- state, undo ----------
  let saveT, commitT, committed = JSON.stringify(S), undoS = [], redoS = [];
  function persist() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }, 300); }
  function commit() {
    clearTimeout(commitT);
    const now = JSON.stringify(S);
    if (now !== committed) { undoS.push(committed); if (undoS.length > 100) undoS.shift(); redoS = []; committed = now; }
    undoBtns();
  }
  function undoBtns() { $('bUndo').disabled = !undoS.length; $('bRedo').disabled = !redoS.length; }
  function step(from, to) {
    commit(); if (!from.length) return;
    to.push(committed); committed = from.pop(); S = JSON.parse(committed);
    syncUI(); render(); persist(); undoBtns();
  }
  const undo = () => step(undoS, redoS), redo = () => step(redoS, undoS);
  function update() { render(); persist(); clearTimeout(commitT); commitT = setTimeout(commit, 400); }
  function syncUI() {
    if (S.minW > +$('c-minW').max) $('c-minW').max = S.minW;
    SLIDERS.forEach(k => { $('c-' + k).value = S[k]; $('o-' + k).textContent = S[k] + UNITS[k]; });
    PLAIN.forEach(k => { $('c-' + k).value = S[k]; });
    CHECKS.forEach(k => { $('c-' + k).checked = !!S[k]; });
    $('data').value = S.data; $('groups').value = S.groups;
    $('entTop').innerHTML = ''; $('entBot').innerHTML = ''; lastTypeSig = null;
  }
  function applySettings(o) { S = Object.assign(clone(DEF), { chains: {}, copies: {}, cmp: null }, o); prevData = S.data; syncUI(); update(); }
  // Another table takes the place of the current one: drop what belonged to the old data. src and pdb say where it came from.
  let prevData = S.data;
  function newData(text, o = {}) {
    commit(); // the figure so far becomes an undo step of its own
    const edit = !o.fresh && T.sameTable(prevData, text);
    S.data = text; prevData = text;
    Object.assign(S, { src: o.src || '', pdb: o.pdb || '', chains: o.chains || {}, copies: o.copies || {} });
    if (edit) return;
    S.minW = 0; S.hiddenTypes = []; S.weightCol = 'contacts';
    if (!S.cmp) { S.groups = ''; S.botTitle = ''; }
  }

  SLIDERS.forEach(k => $('c-' + k).addEventListener('input', e => {
    S[k] = +e.target.value; $('o-' + k).textContent = S[k] + UNITS[k];
    if (k === 'binderWidth') { $('entTop').innerHTML = ''; $('entBot').innerHTML = ''; }
    update();
  }));
  PLAIN.forEach(k => $('c-' + k).addEventListener('input', e => { S[k] = e.target.value; update(); }));
  CHECKS.forEach(k => $('c-' + k).addEventListener('change', e => { S[k] = e.target.checked; update(); }));
  $('data').addEventListener('input', e => {
    const v = e.target.value;
    if (!v.trim() || T.sameTable(prevData, v)) { S.data = v; if (v.trim()) prevData = v; } // an edit of the same table
    else { newData(v); syncUI(); }
    update();
  });
  $('groups').addEventListener('input', e => { S.groups = e.target.value; update(); });
  ['entTop', 'entBot'].forEach(id => {
    const tb = $(id);
    tb.addEventListener('input', e => {
      const tr = e.target.closest('tr'), k = e.target.dataset.k; if (!tr || !k) return;
      const ent = S.ents[tr.dataset.n];
      if (k === 'color') ent.color = e.target.value;
      else if (k === 'label') ent.label = e.target.value;
      else if (k === 'w') { const v = parseFloat(e.target.value); if (v > 0) ent.w = v; else delete ent.w; }
      else if (k === 'exp') { ent.exp = e.target.checked; tr.querySelector('[data-k=w]').disabled = ent.exp; }
      update();
    });
    tb.addEventListener('click', e => {
      const b = e.target.closest('[data-mv]'); if (!b) return;
      const tr = b.closest('tr'), arr = S.order[tr.dataset.side], i = arr.indexOf(tr.dataset.n), j = i + +b.dataset.mv;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      b.blur(); tb.innerHTML = ''; update();
    });
  });
  $('typeFilters').addEventListener('change', e => {
    const t = e.target.dataset.t; if (t === undefined) return;
    S.hiddenTypes = S.hiddenTypes.filter(x => x !== t).concat(e.target.checked ? [] : [t]);
    lastTypeSig = null; update();
  });
  $('palette').addEventListener('change', e => {
    const p = PAL[e.target.value]; e.target.value = ''; if (!p) return;
    S.order.top.forEach((n, i) => { S.ents[n].color = p[i % p.length]; });
    $('entTop').innerHTML = ''; update();
  });
  $('exSel').addEventListener('change', e => {
    const ex = EXAMPLES[e.target.value]; e.target.value = ''; if (!ex) return;
    newData(ex.data, { fresh: true, src: 'Synthetic example' }); Object.assign(S, clone(ex)); hideStart(); syncUI(); update(); toast('Example loaded');
  });
  $('bReset').addEventListener('click', () => { applySettings({}); toast('Reset to defaults'); });
  $('bUndo').addEventListener('click', undo);
  $('bRedo').addEventListener('click', redo);
  document.addEventListener('keydown', e => {
    // text fields keep their own undo; sliders, tick boxes and menus do not have one
    if (!(e.metaKey || e.ctrlKey) || e.target.tagName === 'TEXTAREA' || (e.target.tagName === 'INPUT' && !/^(range|checkbox|color|file)$/.test(e.target.type))) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
  });

  // hover highlighting
  svg.addEventListener('mouseover', e => {
    const el = e.target.closest('[data-i]');
    svg.querySelectorAll('.rib.hi').forEach(p => p.classList.remove('hi'));
    if (!el) { svg.classList.remove('dim'); return; }
    const i = el.dataset.i;
    svg.querySelectorAll(`.rib[data-a="${i}"],.rib[data-b="${i}"]`).forEach(p => p.classList.add('hi'));
    svg.classList.add('dim');
  });
  svg.addEventListener('mouseleave', () => { svg.classList.remove('dim'); svg.querySelectorAll('.rib.hi').forEach(p => p.classList.remove('hi')); });

  // ---------- structure files and reports ----------
  // BASE: the structure as in the file; ST: what the contacts are taken from (the file or one of its assemblies);
  // REP: a PISA or PLIP report opened on its own
  let BASE = null, ST = null, REP = null, stName = '', stPdb = '', lastRun = '', loadSeq = 0;
  function setStatus(t, err) { const el = $('stStatus'); el.textContent = t; el.classList.toggle('err', !!err); }
  function fillChains(sug) {
    $('chainTable').innerHTML = sug.map(c => `<tr data-id="${esc(c.id)}">
      <td><div class="cid">${esc(c.id)}</div><div class="cdesc">${c.nres} res</div></td>
      <td><select data-k="role" aria-label="Role of chain ${esc(c.id)}">${['binder', 'target', 'ignore'].map(r => `<option value="${r}"${r === c.role ? ' selected' : ''}>${r[0].toUpperCase() + r.slice(1)}</option>`).join('')}</select></td>
      <td><input type="text" data-k="name" value="${esc(c.name)}" aria-label="Name for chain ${esc(c.id)}" spellcheck="false"><div class="cdesc">${esc(c.desc || (c.seq ? c.seq + '…' : REP ? '' : 'no protein residues'))}</div></td></tr>`).join('');
  }
  const both = sug => sug.some(c => c.role === 'binder') && sug.some(c => c.role === 'target');
  function useAssembly(id) {
    ST = id ? window.ChordStruct.assembly(BASE, id) : BASE;
    $('asmSel').value = id || '';
    return window.ChordStruct.suggest(ST);
  }
  const summary = () => `${stName}: ${BASE.format}, ${ST.natoms.toLocaleString()} atoms, ${ST.chains.length} chains${ST.asmId ? `, assembly ${ST.asmId}` : ''}.`;
  // opt.pdb: PDB code when the file was fetched from the PDB
  async function loadStructure(text, name, preset, opt = {}) {
    const seq = ++loadSeq;
    setStatus('Reading ' + name + '…');
    await new Promise(r => setTimeout(r, 30));
    if (seq !== loadSeq) return;
    let base; try { base = window.ChordStruct.parse(text, name); } catch (e) { setStatus('Could not read ' + name + ': ' + e.message, true); return; }
    BASE = ST = base; REP = null; stName = name;
    // a local file counts as a PDB entry only if both its name and its contents say so: scripts then fetch that entry
    const m = /^([0-9]\w{3})\.(cif|pdb|ent|mmcif)$/i.exec(name);
    stPdb = opt.pdb || (m && BASE.entry.toUpperCase() === m[1].toUpperCase() ? m[1].toUpperCase() : '');
    const asms = BASE.assemblies.filter(a => a.gens.some(g => g.ops.length));
    $('asmSel').innerHTML = '<option value="">As in the file</option>' + asms.map(a => `<option value="${esc(a.id)}">Biological assembly ${esc(a.id)}${a.desc ? ' (' + esc(a.desc) + ')' : ''}</option>`).join('');
    $('asmRow').hidden = !asms.length;
    $('srcSel').value = 'own'; $('srcRow').hidden = !/^\w{4}$/.test(stPdb);
    let sug = useAssembly(''), auto = '';
    // nothing to pair in the file itself: the partner may be a symmetry copy
    if (!preset && !both(sug)) for (const a of asms) {
      if (a.gens.reduce((n, g) => n + g.ops.length, 0) < 2) continue;
      try { const g = useAssembly(a.id); if (both(g)) { sug = g; auto = a.id; break; } } catch (e) { /* too large */ }
    }
    if (!auto) sug = useAssembly('');
    if (preset) sug.forEach(c => {
      const nm = preset.names && preset.names[c.id];
      if (nm) { c.name = nm; if (c.role === 'ignore' && !preset.keepIgnored) return; }
      if (preset.roles && preset.roles[c.id]) c.role = preset.roles[c.id];
    });
    fillChains(sug);
    $('stPanel').hidden = false; $('stOwn').hidden = false; hideStart(); showPanel('data');
    const pred = !!(ST.pred && ST.pred.likely);
    $('minConf').value = pred ? 70 : 0; confOut();
    if (both(sug)) await runContacts(name, { auto });
    else setStatus(summary() + ' Set at least one binder and one target chain, then find contacts.');
  }
  function loadReport(text, name) {
    loadSeq++;
    REP = T.report(text); BASE = ST = null; stName = name; stPdb = '';
    fillChains(T.reportRoles(REP));
    $('stPanel').hidden = false; $('stOwn').hidden = true; $('asmRow').hidden = $('srcRow').hidden = true; hideStart(); showPanel('data');
    return runContacts(name);
  }
  const pisaCache = new Map();
  async function fetchPisa(id, asm) {
    const k = id.toLowerCase() + '/' + asm;
    if (!pisaCache.has(k)) {
      const r = await fetch('https://www.ebi.ac.uk/pdbe/api/pisa/interfaces/' + k);
      if (!r.ok) throw new Error(r.status === 404 ? 'no PISA analysis for assembly ' + asm : 'HTTP ' + r.status);
      pisaCache.set(k, T.report(await r.text()));
    }
    return pisaCache.get(k);
  }
  async function runContacts(name, o = {}) {
    if (!BASE && !REP) return;
    const seq = ++loadSeq, assign = [...$('chainTable').rows].map(tr => ({ id: tr.dataset.id, role: tr.querySelector('[data-k=role]').value, name: tr.querySelector('[data-k=name]').value }));
    const cut = +$('cutoff').value, conf = +$('minConf').value, pisa = !REP && $('srcSel').value === 'pisa', pAsm = (ST && ST.asmId) || '1';
    const opt = { cutoff: cut, het: $('optHet').checked, water: $('optWater').checked, additives: $('optAdd').checked, minConf: conf };
    const unchanged = ' The figure has not changed.';
    let res;
    try {
      if (REP) res = T.reportContacts(REP, assign);
      else if (pisa) {
        setStatus('Fetching PISA contacts for ' + stPdb + ' from PDBe…');
        const rep = await fetchPisa(stPdb, pAsm); if (seq !== loadSeq) return;
        res = T.reportContacts(rep, assign);
      } else res = window.ChordStruct.contacts(ST, assign, opt);
    } catch (e) { if (seq === loadSeq) setStatus((pisa ? 'Could not use PISA: ' : '') + e.message + unchanged, true); return; }
    const confTxt = !REP && !pisa && conf > 0 ? `, ignoring atoms with pLDDT below ${conf}` : '';
    if (!res.npairs) {
      let hint = '';
      if (confTxt) { const n = window.ChordStruct.contacts(ST, assign, { ...opt, minConf: 0, area: false }).npairs; if (n) hint = ` Without the confidence filter there are ${n} residue pairs: set Min. confidence to off if this is an experimental structure.`; }
      setStatus((REP || pisa ? `No contacts between the binder and target chains in ${pisa ? 'PISA assembly ' + pAsm : 'the report'}.` : 'No contacts between the binder and target chains at ' + cut.toFixed(1) + ' Å' + confTxt + '.') + hint + unchanged, true); return;
    }
    // chains of each molecule, so the 3D scripts colour whole molecules, including chains without contacts
    const used = new Set(Object.values(res.chains).flat().map(c => c.split('\u00b7')[0])), copies = {};
    if (ST && ST.copies) Object.entries(ST.copies).forEach(([k, c]) => { if (used.has(k)) copies[k] = c; });
    newData(res.csv, { fresh: true, src: stName, pdb: stPdb, chains: res.chains, copies });
    S.order = { top: res.binders.slice(), bottom: res.targets.slice() };
    // re-running on the same structure, or comparing, keeps colours, labels and expansion; a new structure starts fresh
    const keep = lastRun === stName || !!S.cmp; lastRun = stName;
    const old = S.ents; if (!S.cmp) S.ents = {};
    const ent = (n, d) => { S.ents[n] = Object.assign(d, keep && own(old, n) ? old[n] : {}); };
    res.binders.forEach((n, i) => ent(n, { color: PAL.default[i % 8], exp: false, label: '' }));
    res.targets.forEach((n, i) => ent(n, { color: TGREY[i % 4], exp: true, label: '' }));
    if (S.cmp && !S.cmpTitle) S.cmpTitle = baseName();
    syncUI(); update();
    const from = REP ? ` from the ${REP.kind} report` : pisa ? ` from PISA (PDBe, assembly ${pAsm})` : ` within ${cut.toFixed(1)} Å${confTxt}`;
    setStatus(`${typeof name === 'string' ? name + ': ' : ''}${res.npairs} residue pairs (${res.natom.toLocaleString()} ${REP && REP.kind === 'PLIP' ? 'interactions' : 'atom contacts'})${from}, now in the contact table.` +
      (res.buried ? ` Interface area ${Math.round(res.buried / 2).toLocaleString()} Å².` : '') +
      (o.auto ? ` The file has no pair of chains to compare, so biological assembly ${o.auto} is used.` : '') +
      (confTxt && ST.pred && ST.pred.likely ? ' The file looks like a predicted model, so its B-factor column is read as pLDDT.' : '') + ' Change roles or names and find contacts again if needed.');
  }
  $('bContacts').addEventListener('click', () => runContacts());
  $('asmSel').addEventListener('change', e => {
    if (!BASE) return;
    try { const sug = useAssembly(e.target.value); fillChains(sug); if (both(sug)) runContacts(); else setStatus(summary() + ' Set at least one binder and one target chain, then find contacts.'); }
    catch (er) { setStatus('Could not build it: ' + er.message, true); fillChains(useAssembly('')); }
  });
  $('srcSel').addEventListener('change', e => { $('stOwn').hidden = e.target.value === 'pisa'; runContacts(); });
  $('cutoff').addEventListener('input', e => { $('o-cutoff').textContent = (+e.target.value).toFixed(1) + ' Å'; });
  function confOut() { const v = +$('minConf').value; $('o-minConf').textContent = v > 0 ? 'pLDDT ≥ ' + v : 'off'; }
  $('minConf').addEventListener('input', confOut);
  const cifUrl = id => `https://files.rcsb.org/download/${id}.cif`;
  async function fetchCif(id) {
    const r = await fetch(cifUrl(id));
    if (!r.ok) throw new Error(r.status === 404 ? 'not found' : 'HTTP ' + r.status);
    return r.text();
  }
  $('bFetch').addEventListener('click', async () => {
    const id = T.pdbId($('pdbId').value);
    if (!id) { setStatus('Enter a PDB code, e.g. 6YAX or pdb_00006yax.', true); return; }
    const seq = ++loadSeq; setStatus('Fetching ' + id + ' from RCSB…');
    let text; try { text = await fetchCif(id); } catch (e) { if (seq === loadSeq) setStatus(`Could not fetch ${id} (${e.message}). Where network access is blocked, download the file from rcsb.org and drop it here.`, true); return; }
    if (seq === loadSeq) await loadStructure(text, id + '.cif', null, { pdb: id });
  });
  $('pdbId').addEventListener('keydown', e => { if (e.key === 'Enter') $('bFetch').click(); });

  // examples fetched from the PDB: chain names/roles, then display settings applied after the contacts are found
  const PDB_EXAMPLES = [
    { id: '6XDG', label: 'Antibody–antigen: two Fabs on the SARS-CoV-2 RBD (6XDG)',
      names: { A: 'REGN10987', C: 'REGN10987', B: 'REGN10933', D: 'REGN10933', E: 'Spike RBD' },
      set: { topTitle: 'Fabs', colorBy: 'binder', overlap: 'dot', binderWidth: 6, chainPrefix: true } },
    { id: '3HFM', label: 'Antibody–antigen: HyHEL-10 heavy and light chains on lysozyme (3HFM)',
      names: { H: 'HyHEL-10 VH', L: 'HyHEL-10 VL', Y: 'Lysozyme' },
      set: { topTitle: '', colorBy: 'binder', overlap: 'dot', chainPrefix: false, order: { top: ['HyHEL-10 VH', 'HyHEL-10 VL'], bottom: ['Lysozyme'] }, ents: { 'HyHEL-10 VH': { exp: true }, 'HyHEL-10 VL': { exp: true } } } },
    { id: '1BRS', label: 'Protein–protein: barnase–barstar (1BRS)',
      names: { A: 'Barnase', D: 'Barstar' },
      set: { topTitle: '', overlap: 'none', colorBy: 'type', ents: { Barstar: { exp: true } } } },
    { id: '1IEP', label: 'Protein–small molecule: ABL kinase with imatinib (1IEP)',
      names: { A: 'ABL kinase', 'A\u00b7STI': 'Imatinib' },
      set: { topTitle: '', overlap: 'none', colorBy: 'type', binderWidth: 8, resFont: 11 } },
    { id: '1AAY', label: 'Protein–DNA: Zif268 zinc fingers on DNA (1AAY)',
      names: { A: 'Zif268', B: 'DNA', C: 'DNA' },
      set: { topTitle: '', overlap: 'none', colorBy: 'type', groups: 'Finger 1 | 103-130 | #e3a33b | Zif268\nFinger 2 | 131-158 | #6aaa6f | Zif268\nFinger 3 | 159-190 | #4f8fc0 | Zif268', ents: { Zif268: { exp: true } } } },
    { id: '1URN', label: 'Protein–RNA: U1A on an RNA hairpin (1URN)',
      names: { A: 'U1A', P: 'RNA hairpin' },
      set: { topTitle: '', overlap: 'none', colorBy: 'type', binderWidth: 6 } }
  ];
  $('pdbExSel').innerHTML = '<option value="">Examples from the PDB…</option>' + PDB_EXAMPLES.map((x, i) => `<option value="${i}">${esc(x.label)}</option>`).join('');
  async function loadPdbExample(ex) {
    $('pdbId').value = ex.id;
    const seq = ++loadSeq; setStatus('Fetching ' + ex.id + ' from RCSB…');
    let text;
    try { text = await fetchCif(ex.id); } catch (e) { if (seq === loadSeq) setStatus(`Could not fetch ${ex.id} (${e.message}). The examples need access to files.rcsb.org.`, true); return; }
    if (seq !== loadSeq) return;
    lastRun = ''; await loadStructure(text, ex.id + '.cif', ex, { pdb: ex.id });
    if (lastRun !== ex.id + '.cif') return;
    const { ents = {}, ...rest } = clone(ex.set || {});
    Object.assign(S, { topTitle: '', overlap: 'none', colorBy: 'binder', binderWidth: DEF.binderWidth, resFont: DEF.resFont, chainPrefix: true }, rest);
    Object.entries(ents).forEach(([n, o]) => { if (S.ents[n]) Object.assign(S.ents[n], o); });
    syncUI(); update();
  }
  $('pdbExSel').addEventListener('change', e => {
    const ex = PDB_EXAMPLES[e.target.value]; e.target.value = ''; if (ex) loadPdbExample(ex);
  });

  // ---------- files ----------
  async function readFile(f) {
    if (/\.gz$/i.test(f.name)) {
      if (!window.DecompressionStream) throw new Error('this browser cannot open .gz files');
      return { name: f.name.replace(/\.gz$/i, ''), text: await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text() };
    }
    return { name: f.name, text: await f.text() };
  }
  function settingsFromSVG(text) {
    const m = text.match(/<metadata[^>]*id="chord-map-settings"[^>]*>([\s\S]*?)<\/metadata>/);
    if (!m) throw new Error('this SVG was not exported by this tool');
    return clean(JSON.parse(b64dec(m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim())));
  }
  async function handleFile(f) {
    try {
      const { name, text } = await readFile(f);
      if (/\.svg$/i.test(name)) { const o = settingsFromSVG(text); if (!o.src) o.src = name; applySettings(o); hideStart(); toast('Figure settings restored from SVG'); return; }
      if (/\.json$/i.test(name)) {
        const o = JSON.parse(text);
        if (T.isPisa(o)) { await loadReport(text, name); return; }
        applySettings(clean(o)); hideStart(); toast('Settings loaded'); return;
      }
      if (/\.xml$/i.test(name)) { await loadReport(text, name); return; }
      if (/\.(pdb|ent|cif|mmcif)$/i.test(name) || (!/\.(csv|tsv|txt|dat)$/i.test(name) && /^(HEADER|ATOM {2}|HETATM|data_)/m.test(text.slice(0, 20000)))) { await loadStructure(text, name); return; }
      const D = T.parse(text); if (D.error) throw new Error('no contacts found in it');
      newData(text, { src: name }); hideStart(); syncUI(); update(); toast(D.warn.length ? 'Table loaded, with problems: ' + D.warn.join('; ') : 'Table loaded');
    } catch (e) { toast('Could not open ' + f.name + ': ' + e.message); }
  }
  [['stFile'], ['file'], ['setFile']].forEach(([id]) => $(id).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) handleFile(f); }));
  let dragN = 0;
  window.addEventListener('dragenter', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { dragN++; $('dropAll').classList.add('on'); } });
  window.addEventListener('dragleave', () => { dragN = Math.max(0, dragN - 1); if (!dragN) $('dropAll').classList.remove('on'); });
  window.addEventListener('dragover', e => e.preventDefault());
  window.addEventListener('drop', e => { e.preventDefault(); dragN = 0; $('dropAll').classList.remove('on'); const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) handleFile(f); });

  // ---------- export ----------
  let dl = null;
  try { window.claude?.use?.('downloads').then(d => { dl = d; }).catch(() => {}); } catch (e) {}
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), Math.max(2600, t.length * 60)); }
  async function saveFile(name, data) {
    if (dl) {
      try { await dl.save({ filename: name, data }); toast('Saved ' + name); }
      catch (e) { toast(e && e.code === 'declined' ? 'Save cancelled' : 'Could not save here (' + ((e && e.code) || 'error') + ')'); }
      return;
    }
    const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data]));
    const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }
  function b64enc(s) { const b = new TextEncoder().encode(s); let out = ''; for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(out); }
  function b64dec(s) { const bin = atob(s), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); }
  function svgText(w, h) {
    if (!M || !M.vb) return '';
    const c = svg.cloneNode(true);
    ['class', 'id', 'role', 'aria-label'].forEach(a => c.removeAttribute(a));
    c.querySelectorAll('*').forEach(el => { ['data-a', 'data-b', 'data-i', 'data-e', 'data-title', 'data-pane', 'data-part', 'class'].forEach(a => el.removeAttribute(a)); if (el.id) el.removeAttribute('id'); });
    if (S.transparent) c.querySelector('rect[fill="none"]')?.remove();
    c.setAttribute('width', w); c.setAttribute('height', h);
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const md = document.createElementNS('http://www.w3.org/2000/svg', 'metadata');
    md.setAttribute('id', 'chord-map-settings'); md.textContent = b64enc(JSON.stringify(S));
    c.insertBefore(md, c.firstChild);
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(c);
  }
  const mmSize = () => { const [, , w, h] = M.vb; return [S.widthMM, S.widthMM * h / w]; };
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  async function setPngDpi(blob, dpi) {
    const buf = new Uint8Array(await blob.arrayBuffer());
    if (new TextDecoder().decode(buf.subarray(0, 200)).includes('pHYs')) return blob;
    const ppm = Math.round(dpi / 0.0254), ch = new Uint8Array(21), dv = new DataView(ch.buffer);
    dv.setUint32(0, 9); ch.set([112, 72, 89, 115], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); ch[16] = 1;
    dv.setUint32(17, crc32(ch.subarray(4, 17)));
    const at = 33, out = new Uint8Array(buf.length + 21);
    out.set(buf.subarray(0, at)); out.set(ch, at); out.set(buf.subarray(at), at + 21);
    return new Blob([out], { type: 'image/png' });
  }
  $('bSvg').addEventListener('click', () => {
    if (!M || !M.vb) return;
    const [w, h] = mmSize();
    saveFile('interaction_map.svg', new Blob([svgText(w + 'mm', h.toFixed(2) + 'mm')], { type: 'image/svg+xml' }));
  });
  $('bCopy').addEventListener('click', async () => {
    if (!M || !M.vb) return;
    const [w, h] = mmSize();
    try { await navigator.clipboard.writeText(svgText(w + 'mm', h.toFixed(2) + 'mm')); toast('SVG copied to clipboard'); } catch (e) { toast('Clipboard not available here'); }
  });
  $('bPng').addEventListener('click', () => {
    if (!M || !M.vb) return;
    const dpi = +S.dpi, [wmm, hmm] = mmSize(), pw = Math.round(wmm / 25.4 * dpi), ph = Math.round(hmm / 25.4 * dpi);
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
      cv.getContext('2d').drawImage(img, 0, 0, pw, ph);
      cv.toBlob(async b => { if (!b) { toast('PNG export failed'); return; } saveFile('interaction_map.png', await setPngDpi(b, dpi)); }, 'image/png');
    };
    img.onerror = () => toast('PNG export failed; use SVG');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText(pw, ph));
  });
  $('bCsv').addEventListener('click', () => saveFile('contacts.csv', S.data));
  $('bSave').addEventListener('click', () => saveFile('interaction_map_settings.json', JSON.stringify(S, null, 2)));

  // ---------- 3D scripts and supplementary table ----------
  const AA3 = { ALA: 'Ala', ARG: 'Arg', ASN: 'Asn', ASP: 'Asp', CYS: 'Cys', GLN: 'Gln', GLU: 'Glu', GLY: 'Gly', HIS: 'His', ILE: 'Ile', LEU: 'Leu', LYS: 'Lys', MET: 'Met', PHE: 'Phe', PRO: 'Pro', SER: 'Ser', THR: 'Thr', TRP: 'Trp', TYR: 'Tyr', VAL: 'Val', MSE: 'Mse', SEC: 'Sec', PYL: 'Pyl' };
  const POLY = new Set([...Object.keys(AA3), 'DA', 'DC', 'DG', 'DT', 'DU', 'DI', 'A', 'C', 'G', 'U', 'I']);
  // one entry per residue pair, with chain and residue names where the table has them (tables made from structures do)
  function detail() {
    const D = parseData(S.data || '');
    if (D.error) return null;
    const h = D.h || [], ix = n => h.indexOf(n);
    const c = { n: ix('contacts'), ts: ix('all_types'), d: ix('min_distance'), ar: ix('buried_area'), bch: ix('binder_chain'), bn: ix('binder_resn'), tch: ix('target_chain'), tn: ix('target_resn') };
    const g = (r, k) => (r.x && c[k] >= 0 ? r.x[c[k]] || '' : '');
    const rows = D.rows.map(r => {
      const ai = resInfo(r.ar), bi = resInfo(r.br);
      return { a: r.a, ar: r.ar, b: r.b, br: r.br, w: r.w, n: g(r, 'n'), t: g(r, 'ts') || r.t, d: g(r, 'd'), area: g(r, 'ar'),
        bch: g(r, 'bch') || (r.ar ? ai.ch : ''), bn: g(r, 'bn').toUpperCase(), bnum: r.ar && !isNaN(ai.num) ? ai.num + ai.ins : '',
        tch: g(r, 'tch') || bi.ch, tn: g(r, 'tn').toUpperCase(), tnum: !isNaN(bi.num) ? bi.num + bi.ins : '', ai, bi };
    });
    return { rows, full: c.tch >= 0 && c.bch >= 0 };
  }
  const oneLine = s => String(s).replace(/[\r\n]+/g, ' '); // names go into script comments
  const plainName = n => oneLine(plain(entLabel(n)));
  const baseName = () => (S.src ? S.src.replace(/\.(gz)$/i, '').replace(/\.[^.]+$/, '') : 'interaction_map').replace(/[^\w.-]+/g, '_');
  // which chains (and, for ligands, which residue names) make up each molecule
  function unitsOf(rows) {
    const u = new Map();
    const add = (name, ch, rn) => {
      if (!ch) return;
      const m = u.get(name) || u.set(name, new Map()).get(name);
      const e = m.get(ch) || m.set(ch, { poly: false, het: new Set() }).get(ch);
      if (!rn || POLY.has(rn)) e.poly = true; else e.het.add(rn);
    };
    rows.forEach(r => { add(r.a, r.bch, r.bn); add(r.b, r.tch, r.tn); });
    // chains assigned to a molecule when its contacts were found from a structure (ligands are chain·code)
    const ch = S.chains || {};
    u.forEach((m, name) => (ch[name] || []).forEach(id => { const [c, comp] = String(id).split('\u00b7'); add(name, c, comp || ''); }));
    return u;
  }
  function scriptData() {
    const D = detail();
    if (!D || !D.rows.length) { toast('No contacts to export'); return null; }
    // a target residue takes the colour of the binder with the most contacts to it; shared residues take the mark colour if marking is on
    const tres = new Map(), bres = new Map();
    D.rows.forEach(r => {
      if (r.tnum !== '') {
        const k = r.tch + '|' + r.tnum + '|' + r.tn;
        const e = tres.get(k) || tres.set(k, { ch: r.tch, num: r.tnum, rn: r.tn, by: new Map() }).get(k);
        e.by.set(r.a, (e.by.get(r.a) || 0) + (+r.n || r.w || 1));
      }
      if (r.bnum !== '') { const k = r.bch + '|' + r.bnum + '|' + r.bn; if (!bres.has(k)) bres.set(k, { ch: r.bch, num: r.bnum, rn: r.bn, mol: r.a }); }
    });
    const mark = S.overlap && S.overlap !== 'none';
    const colOf = n => (S.ents[n] && S.ents[n].color) || '#888888';
    tres.forEach(e => { const by = [...e.by].sort((x, y) => y[1] - x[1]); e.shared = by.length > 1; e.col = e.shared && mark ? S.overlapColor : colOf(by[0][0]); });
    return { D, tres: [...tres.values()], bres: [...bres.values()], units: unitsOf(D.rows), colOf, mark,
      tops: (S.order.top || []).filter(n => D.rows.some(r => r.a === n)), bots: (S.order.bottom || []).filter(n => D.rows.some(r => r.b === n)) };
  }
  const numKey = v => { const m = /^(-?\d+)(.*)$/.exec(String(v)); return m ? [+m[1], m[2]] : [Infinity, String(v)]; };
  const sortRes = list => list.slice().sort((x, y) => { const a = numKey(x.num), b = numKey(y.num); return String(x.ch).localeCompare(String(y.ch), undefined, { numeric: true }) || a[0] - b[0] || a[1].localeCompare(b[1]); });
  const hexRGB = c => { let h = c.replace('#', ''); if (h.length === 3) h = h.replace(/./g, x => x + x); return [0, 2, 4].map(i => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)); };
  const safe = s => s.replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
  // Symmetry copies (A-2) are rebuilt by the scripts from the operators and get chain names without the hyphen (A2),
  // which both viewers can select
  function sceneChains(X) {
    const all = new Set([...X.units.values()].flatMap(m => [...m.keys()])), as = new Map(), taken = new Set([...all].filter(c => !c.includes('-')));
    all.forEach(c => { if (!c.includes('-')) { as.set(c, c); return; } let n = c.replace(/-/g, ''); while (taken.has(n)) n += 'x'; taken.add(n); as.set(c, n); });
    return { name: c => as.get(c) || c, copies: Object.entries(S.copies || {}).filter(([k]) => all.has(k)), lost: [...all].filter(c => c.includes('-') && !own(S.copies || {}, c)) };
  }
  // PyMOL runs what follows a semicolon as a new command, even in a comment
  const noSemi = l => (l[0] === '#' ? l.replace(/;/g, ',') : l);
  function pymolScript() {
    const X = scriptData(); if (!X) return null;
    const Z = sceneChains(X);
    X.units = new Map([...X.units].map(([n, m]) => [n, new Map([...m].map(([c, e]) => [Z.name(c), e]))]));
    X.bres = X.bres.map(e => ({ ...e, ch: e.ch && Z.name(e.ch) })); X.tres = X.tres.map(e => ({ ...e, ch: e.ch && Z.name(e.ch) }));
    const pr = n => String(n).replace(/^-/, '\\-');
    const unitSel = n => { const m = X.units.get(n); if (!m) return ''; return [...m].map(([ch, e]) => e.poly ? `chain ${ch}` : [...e.het].map(rn => `(chain ${ch} and resn ${rn})`).join(' or ')).join(' or '); };
    const resSel = list => {
      const byCh = new Map(), het = [];
      sortRes(list).forEach(r => { if (r.rn && !POLY.has(r.rn)) het.push(`(${r.ch ? `chain ${r.ch} and ` : ''}resi ${pr(r.num)} and resn ${r.rn})`); else (byCh.get(r.ch) || byCh.set(r.ch, []).get(r.ch)).push(pr(r.num)); });
      return [...[...byCh].map(([ch, ns]) => `(${ch ? `chain ${ch} and ` : ''}resi ${ns.join('+')})`), ...het].join(' or ') || 'none';
    };
    const code = S.pdb, L = [];
    L.push(`# PyMOL script from BindChord (doi:10.5281/zenodo.24858295)`);
    L.push(`# Contacts: ${oneLine(S.src || 'contact table')}. All contacts in the table are included; the figure's filters are not applied.`);
    const file = oneLine(/\.(cif|pdb|ent|mmcif)$/i.test(S.src) ? S.src : 'your_structure.cif');
    L.push(code ? (code.length === 4 ? `fetch ${code}, async=0` : `load ${cifUrl(code)}`) : `# load ${file}   # open the structure first, or uncomment this line`);
    if (Z.copies.length) {
      L.push('# symmetry copies of the biological assembly');
      Z.copies.forEach(([k, c], i) => {
        const nm = 'copy_' + safe(Z.name(k));
        L.push(`create ${nm}, chain ${c.ch} and not copy_*`, `cmd.transform_selection("${nm}", [${[...c.m, 0, 0, 0, 1].map(v => +v.toFixed(6)).join(', ')}], homogenous=1)`, `alter ${nm}, chain="${Z.name(k)}"`, `alter ${nm}, segi="${Z.name(k)}"`);
      });
      L.push('sort');
    }
    if (Z.lost.length) L.push(`# ${Z.lost.join(', ')}: symmetry copies whose position is not known here. Load the assembly and give these chains the names ${Z.lost.map(Z.name).join(', ')}.`);
    if (!X.D.full) L.push('# This table has no chain columns: residues are selected by number' + (X.D.rows.some(r => r.tch) ? ' and the chain prefix of their labels.' : ' only.'));
    L.push('hide everything', 'show cartoon', 'set cartoon_transparency, 0', 'color grey80', 'set stick_radius, 0.2', 'bg_color white');
    const cols = new Map();
    const cname = c => { if (!cols.has(c)) { const n = 'cm' + cols.size; cols.set(c, n); L.push(`set_color ${n}, [${hexRGB(c).join(', ')}]`); } return cols.get(c); };
    [...X.bots, ...X.tops].forEach(n => { const sel = unitSel(n); if (sel) L.push(`# ${plainName(n)}`, `color ${cname(X.colOf(n))}, ${sel}`); });
    X.tops.forEach(n => { const sel = unitSel(n); if (sel) L.push(`select mol_${safe(plainName(n))}, ${sel}`); });
    const bS = resSel(X.bres), tS = resSel(X.tres);
    L.push(`select binder_contacts, ${bS}`, `select target_contacts, ${tS}`);
    const groups = new Map(); X.tres.forEach(e => { (groups.get(e.col) || groups.set(e.col, []).get(e.col)).push(e); });
    groups.forEach((list, c) => L.push(`color ${cname(c)}, ${resSel(list)}`));
    if (X.mark && X.tres.some(e => e.shared)) L.push(`select shared_contacts, ${resSel(X.tres.filter(e => e.shared))}`);
    L.push('show sticks, (binder_contacts or target_contacts) and not (polymer.protein and name N+C+O)', 'util.cnc("binder_contacts or target_contacts")', 'deselect', 'orient target_contacts');
    return L.map(noSemi).join('\n') + '\n';
  }
  function chimeraxScript() {
    const X = scriptData(); if (!X) return null;
    const Z = sceneChains(X);
    X.units = new Map([...X.units].map(([n, m]) => [n, new Map([...m].map(([c, e]) => [Z.name(c), e]))]));
    X.bres = X.bres.map(e => ({ ...e, ch: e.ch && Z.name(e.ch) })); X.tres = X.tres.map(e => ({ ...e, ch: e.ch && Z.name(e.ch) }));
    const unitSel = n => { const m = X.units.get(n); if (!m) return ''; return [...m].map(([ch, e]) => e.poly ? '' : [...e.het].map(rn => `/${ch}:${rn}`).join(' | ')).filter(Boolean).concat(polyCh(m)).join(' | '); };
    function polyCh(m) { const p = [...m].filter(([, e]) => e.poly).map(([ch]) => ch); return p.length ? ['/' + p.join(',')] : []; }
    const resSel = list => {
      const byCh = new Map(), het = [];
      sortRes(list).forEach(r => { if (r.rn && !POLY.has(r.rn)) het.push(`(${r.ch ? '/' + r.ch : ''}:${r.num}&:${r.rn})`); else (byCh.get(r.ch) || byCh.set(r.ch, []).get(r.ch)).push(r.num); });
      return [...[...byCh].map(([ch, ns]) => `${ch ? '/' + ch : ''}:${ns.join(',')}`), ...het].join(' | ');
    };
    const code = S.pdb, L = [];
    L.push(`# ChimeraX script from BindChord (doi:10.5281/zenodo.24858295)`);
    L.push(`# Contacts: ${oneLine(S.src || 'contact table')}. All contacts in the table are included; the figure's filters are not applied.`);
    const file = oneLine(/\.(cif|pdb|ent|mmcif)$/i.test(S.src) ? S.src : 'your_structure.cif'), open = code.length === 4 ? `open ${code}` : code ? `open ${cifUrl(code)}` : `open ${file}`;
    L.push(code ? open : `# ${open}   # open the structure first, or uncomment this line`);
    if (Z.copies.length) {
      L.push('# symmetry copies of the biological assembly: one more model for each (run this in an empty session)');
      Z.copies.forEach(([k, c], i) => { const id = '#' + (i + 2); L.push(code ? open : 'combine #1 close false', `delete ${id} & ~${id}/${c.ch}`, `view matrix models ${id},${c.m.map(v => +v.toFixed(6)).join(',')}`, `changechains ${id}/${c.ch} ${Z.name(k)}`); });
    }
    if (Z.lost.length) L.push(`# ${Z.lost.join(', ')}: symmetry copies whose position is not known here. Open the assembly and give these chains the names ${Z.lost.map(Z.name).join(', ')}.`);
    if (!X.D.full) L.push('# This table has no chain columns: residues are selected by number' + (X.D.rows.some(r => r.tch) ? ' and the chain prefix of their labels.' : ' only.'));
    L.push('hide atoms', 'cartoon', 'color lightgray', 'set bgColor white', 'lighting soft');
    [...X.bots, ...X.tops].forEach(n => { const sel = unitSel(n); if (sel) L.push(`# ${plainName(n)}`, `color ${sel} ${X.colOf(n)}`); });
    const bS = resSel(X.bres), tS = resSel(X.tres);
    if (bS) L.push(`name frozen binder_contacts ${bS}`);
    if (tS) L.push(`name frozen target_contacts ${tS}`);
    const groups = new Map(); X.tres.forEach(e => { (groups.get(e.col) || groups.set(e.col, []).get(e.col)).push(e); });
    groups.forEach((list, c) => L.push(`color ${resSel(list)} ${c}`));
    const both = [bS && 'binder_contacts', tS && 'target_contacts'].filter(Boolean).join(' | ');
    if (both) L.push(`show (${both}) & (sidechain | ~protein) atoms`, 'style stick', `color (${both}) byhetero`);
    if (tS) L.push('view target_contacts');
    return L.map(noSemi).join('\n') + '\n';
  }
  $('bPml').addEventListener('click', () => { const t = pymolScript(); if (t) saveFile(baseName() + '_contacts.pml', new Blob([t], { type: 'text/plain' })); });
  $('bCxc').addEventListener('click', () => { const t = chimeraxScript(); if (t) saveFile(baseName() + '_contacts.cxc', new Blob([t], { type: 'text/plain' })); });

  function suppTable() {
    const D = detail();
    if (!D || !D.rows.length) return null;
    const rn = (name, num, lab) => (name ? (AA3[name] || name) + num : lab.replace(/^[^:]+:/, ''));
    const oT = S.order.top || [], oB = S.order.bottom || [];
    const rows = D.rows.slice().sort((x, y) => (oT.indexOf(x.a) - oT.indexOf(y.a)) || (oB.indexOf(x.b) - oB.indexOf(y.b)) ||
      x.tch.localeCompare(y.tch, undefined, { numeric: true }) || (x.bi.num - y.bi.num) || x.bi.ins.localeCompare(y.bi.ins) ||
      x.bch.localeCompare(y.bch, undefined, { numeric: true }) || (x.ai.num - y.ai.num) || x.ai.ins.localeCompare(y.ai.ins));
    const cols = [
      ['Binder', r => plainName(r.a)], ['Binder chain', r => r.bch], ['Binder residue', r => (r.ar ? rn(r.bn, r.bnum, r.ar) : '')],
      ['Target', r => plainName(r.b)], ['Target chain', r => r.tch], ['Target residue', r => rn(r.tn, r.tnum, r.br)],
      ['Atom contacts', r => r.n || (r.w !== 1 && !r.area ? String(+r.w.toFixed(3)) : '')], ['Min. distance (Å)', r => r.d], ['Buried area (Å²)', r => r.area],
      ['Interaction types', r => { const ts = r.t.split(/;\s*/).filter(Boolean), sp = ts.filter(x => x.toLowerCase() !== 'other'); return (sp.length ? sp : ts).join('; '); }]
    ].filter(([, f]) => rows.some(r => f(r) !== ''));
    if (!D.rows.some(r => r.n) && cols.some(c => c[0] === 'Atom contacts')) cols.find(c => c[0] === 'Atom contacts')[0] = 'Weight';
    return { head: cols.map(c => c[0]), body: rows.map(r => cols.map(c => String(c[1](r)))) };
  }
  const csvCell = v => (/[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v);
  $('bSupp').addEventListener('click', () => {
    const T = suppTable(); if (!T) { toast('No contacts to export'); return; }
    saveFile(baseName() + '_supplementary_contacts.csv', new Blob(['\ufeff' + [T.head, ...T.body].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n'], { type: 'text/csv' }));
  });
  $('bSuppCopy').addEventListener('click', async () => {
    const T = suppTable(); if (!T) { toast('No contacts to export'); return; }
    const tsv = [T.head, ...T.body].map(r => r.join('\t')).join('\n');
    const td = 'style="border:1px solid #999;padding:2px 6px"';
    const html = `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:9pt"><thead><tr>${T.head.map(h => `<th ${td}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${T.body.map(r => `<tr>${r.map(v => `<td ${td}>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    try {
      if (window.ClipboardItem && navigator.clipboard.write) await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([tsv], { type: 'text/plain' }) })]);
      else await navigator.clipboard.writeText(tsv);
      toast(`Table copied: ${T.body.length} rows`);
    } catch (e) {
      try { await navigator.clipboard.writeText(tsv); toast(`Table copied as text: ${T.body.length} rows`); } catch (e2) { toast('Clipboard not available here: use the CSV'); }
    }
  });


  // ---------- comparison of two tables ----------
  $('bCmpSet').addEventListener('click', () => {
    if (!M || M.error) { toast('Make a figure first'); return; }
    S.cmp = { data: S.data, title: baseName().replace(/_/g, ' '), src: S.src, pdb: S.pdb, chains: S.chains, copies: S.copies, mm: S.widthMM }; S.cmpTitle = '';
    S.widthMM = Math.max(183, S.widthMM);
    syncUI(); update(); showPanel('cmp'); toast('Kept as the left figure. Now load the second structure or table.');
  });
  $('bCmpSwap').addEventListener('click', () => {
    const o = S.cmp; S.cmp = { data: S.data, title: S.cmpTitle, src: S.src, pdb: S.pdb, chains: S.chains, copies: S.copies, mm: o.mm };
    Object.assign(S, { data: o.data, cmpTitle: o.title, src: o.src, pdb: o.pdb, chains: o.chains, copies: o.copies }); prevData = S.data; syncUI(); update();
  });
  $('bCmpEnd').addEventListener('click', () => { S.widthMM = S.cmp.mm; S.cmp = null; S.cmpTitle = ''; syncUI(); update(); });
  $('cmpLeft').addEventListener('input', e => { if (S.cmp) { S.cmp.title = e.target.value; update(); } });
  $('bCmpCsv').addEventListener('click', () => {
    if (!C) { toast('Nothing to compare yet'); return; }
    const l = plain(S.cmp.title) || 'Left', r = plain(S.cmpTitle) || 'Right', st = { both: 'both', 'first only': l + ' only', 'second only': r + ' only' }, f = v => (v === null ? '' : String(+v.toFixed(3)));
    const rows = C.rows.slice().sort((x, y) => x.b.localeCompare(y.b) || cmpRes({ info: resInfo(x.br), lab: x.br }, { info: resInfo(y.br), lab: y.br }) || x.a.localeCompare(y.a) || cmpRes({ info: resInfo(x.ar), lab: x.ar }, { info: resInfo(y.ar), lab: y.ar }));
    saveFile('comparison.csv', new Blob(['\ufeff' + [['Binder', 'Binder residue', 'Target', 'Target residue', `Weight, ${l}`, `Weight, ${r}`, 'Found in']].concat(rows.map(x => [plainName(x.a), x.ar, plainName(x.b), x.br, f(x.w1), f(x.w2), st[x.status]])).map(x => x.map(csvCell).join(',')).join('\r\n') + '\r\n'], { type: 'text/csv' }));
  });

  // ---------- studio layout: panels, export menu, zoom, start screen ----------
  const PANELS = ['data', 'mols', 'res', 'layout', 'rib', 'lab', 'cmp', 'export'];
  function showPanel(p) {
    if (!PANELS.includes(p)) p = 'mols';
    document.querySelectorAll('.rail [data-p]').forEach(b => { const on = b.dataset.p === p; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    PANELS.forEach(k => { $('p-' + k).hidden = k !== p; });
    try { localStorage.setItem(KEY + '-panel', p); } catch (e) {}
  }
  document.querySelector('.rail').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { showPanel(b.dataset.p); document.querySelector('.panel').scrollTop = 0; } });
  document.querySelector('.rail').addEventListener('keydown', e => {
    if (!/^Arrow(Up|Down|Left|Right)$/.test(e.key)) return;
    const bs = [...document.querySelectorAll('.rail [data-p]')], i = bs.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault(); const j = (i + (/Up|Left/.test(e.key) ? -1 : 1) + bs.length) % bs.length;
    bs[j].focus(); showPanel(bs[j].dataset.p);
  });
  let startPanel = 'mols';
  try { startPanel = localStorage.getItem(KEY + '-panel') || 'mols'; } catch (e) {}
  showPanel(startPanel);

  const menu = $('expMenu');
  function setMenu(open) { menu.hidden = !open; $('bExport').setAttribute('aria-expanded', open); if (open) menu.querySelector('button').focus(); }
  $('bExport').addEventListener('click', e => { e.stopPropagation(); setMenu(menu.hidden); });
  menu.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    setMenu(false);
    if (b.dataset.proxy) $(b.dataset.proxy).click();
    if (b.dataset.go) showPanel(b.dataset.go);
  });
  document.querySelectorAll('.pane [data-proxy]').forEach(b => b.addEventListener('click', () => $(b.dataset.proxy).click()));
  document.addEventListener('click', e => { if (!menu.hidden && !e.target.closest('.menuWrap')) setMenu(false); });

  function setZoom(print) {
    $('stage').classList.toggle('print', print);
    $('zFit').setAttribute('aria-pressed', !print); $('zPrint').setAttribute('aria-pressed', print);
  }
  $('zFit').addEventListener('click', () => setZoom(false));
  $('zPrint').addEventListener('click', () => setZoom(true));
  $('bSizeChip').addEventListener('click', () => { showPanel('export'); $('c-widthMM').focus(); });

  // light by default; dark is a choice kept in this browser
  function setTheme(dark) {
    if (dark) document.documentElement.dataset.theme = 'dark'; else delete document.documentElement.dataset.theme;
    $('bTheme').setAttribute('aria-pressed', dark);
    try { localStorage.setItem('chord-map-theme', dark ? 'dark' : 'light'); } catch (e) {}
  }
  $('bTheme').setAttribute('aria-pressed', document.documentElement.dataset.theme === 'dark');
  $('bTheme').addEventListener('click', () => setTheme(document.documentElement.dataset.theme !== 'dark'));

  // festive theme: offered in December only, on by default then, off is remembered
  const XMAS = new Date().getMonth() === 11 || /[?&]xmas\b/.test(location.search);
  let snowStop = null;
  function snow(on) {
    if (snowStop) { snowStop(); snowStop = null; }
    if (!on || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = document.createElement('canvas'); cv.id = 'snow'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv);
    const cx = cv.getContext('2d'); let W, H, raf;
    const size = () => { const d = devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); };
    size(); addEventListener('resize', size);
    const mk = y => { const big = Math.random() < .22; return { x: Math.random() * W, y, r: big ? 4 + Math.random() * 3.5 : 1 + Math.random() * 2.2, big, v: big ? .45 + Math.random() * .4 : .35 + Math.random() * .7, p: Math.random() * 6.3, a: .5 + Math.random() * .4, t: Math.random() * 6.3, s: (Math.random() - .5) * .02 }; };
    const flakes = Array.from({ length: Math.round(Math.min(150, W * H / 8500)) }, () => mk(Math.random() * H));
    const tick = () => {
      cx.clearRect(0, 0, W, H);
      const col = document.documentElement.dataset.theme === 'dark' ? '#ffffff' : '#9fb6d6'; cx.fillStyle = cx.strokeStyle = col; cx.lineCap = 'round';
      for (const f of flakes) {
        f.y += f.v; f.p += .012; f.x += Math.sin(f.p) * .35;
        if (f.y > H + 4) Object.assign(f, mk(-4));
        cx.globalAlpha = f.a;
        if (!f.big) { cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 6.283); cx.fill(); continue; }
        // six-armed snowflake with little side branches
        f.t += f.s; cx.lineWidth = 1.2; cx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = f.t + k * Math.PI / 3, c = Math.cos(a), s = Math.sin(a), r = f.r, b = r * .55, w = r * .3;
          cx.moveTo(f.x, f.y); cx.lineTo(f.x + c * r, f.y + s * r);
          const bx = f.x + c * b, by = f.y + s * b;
          cx.moveTo(bx, by); cx.lineTo(bx + Math.cos(a + .8) * w, by + Math.sin(a + .8) * w);
          cx.moveTo(bx, by); cx.lineTo(bx + Math.cos(a - .8) * w, by + Math.sin(a - .8) * w);
        }
        cx.stroke();
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    snowStop = () => { cancelAnimationFrame(raf); removeEventListener('resize', size); cv.remove(); };
  }
  function setXmas(on, remember) {
    if (on) document.documentElement.dataset.xmas = ''; else delete document.documentElement.dataset.xmas;
    $('bXmas').setAttribute('aria-pressed', on); snow(on);
    if (remember) try { localStorage.setItem('chord-map-xmas', on ? 'on' : 'off'); } catch (e) {}
  }
  if (XMAS) {
    $('bXmas').hidden = false;
    setXmas('xmas' in document.documentElement.dataset || /[?&]xmas\b/.test(location.search), false);
    $('bXmas').addEventListener('click', () => { const on = !('xmas' in document.documentElement.dataset); setXmas(on, true); if (on) toast('Merry Christmas! 🎄'); });
  } else delete document.documentElement.dataset.xmas;

  // start screen
  const ring = c => `<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="17" fill="none" stroke="#dfe3e9" stroke-width="5"/><path d="M9 13 A17 17 0 0 1 35 13" fill="none" stroke="${c}" stroke-width="5"/><path d="M14 13 Q22 22 30 36 M28 12 Q20 24 12 34" fill="none" stroke="${c}" stroke-opacity=".45" stroke-width="2.4"/></svg>`;
  const EXCOL = ['#3a55d4', '#b3261e', '#16865f', '#d98a0b', '#8b3fc9', '#0b7fa8'];
  $('exGrid').innerHTML = PDB_EXAMPLES.map((x, i) => {
    const [kind, rest] = x.label.split(': '), t0 = rest.replace(/\s*\(\w{4}\)$/, ''), title = t0[0].toUpperCase() + t0.slice(1);
    return `<button class="exCard" data-pdb="${i}">${ring(EXCOL[i % 6])}<span><small>${esc(kind)}</small><b>${esc(title)}</b><span>${x.id}</span></span></button>`;
  }).join('') + [['1', 'Three binders, one target'], ['2', 'Two targets, binder residues']].map(([k, t], i) =>
    `<button class="exCard" data-syn="${k}">${ring(i ? '#5d6b2f' : '#c2417a')}<span><small>Synthetic data</small><b>${t}</b><span>no download needed</span></span></button>`).join('');
  $('exGrid').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.pdb) { hideStart(); showPanel('data'); loadPdbExample(PDB_EXAMPLES[b.dataset.pdb]); }
    else if (b.dataset.syn) { $('exSel').value = b.dataset.syn; $('exSel').dispatchEvent(new Event('change')); showPanel('mols'); }
  });
  function showStart() {
    closePop(); setMenu(false);
    $('startBack').hidden = !(M && !M.error && S.data.trim());
    $('start').hidden = false; $('start').scrollTop = 0;
    setTimeout(() => $('startPdb').focus(), 0);
  }
  function hideStart() { $('start').hidden = true; }
  $('bStart').addEventListener('click', showStart);
  $('startClose').addEventListener('click', hideStart);
  $('startFetch').addEventListener('submit', e => {
    e.preventDefault();
    $('pdbId').value = $('startPdb').value.trim(); hideStart(); showPanel('data'); $('bFetch').click();
  });
  $('startTable').addEventListener('click', () => { hideStart(); showPanel('data'); $('data').focus(); $('data').select(); });

  // ---------- click a sector or label to edit it ----------
  let popN = null, popSide = 'top';
  function fillPop() {
    const e = popN && S.ents[popN];
    if (!e || !(S.order[popSide] || []).includes(popN)) { closePop(); return; }
    const has = (popSide === 'top' ? M.hasT : M.hasB) || {}, exp = e.exp && !!has[popN], arr = S.order[popSide], i = arr.indexOf(popN);
    $('popName').textContent = plain(entLabel(popN));
    $('popDot').style.background = e.color;
    $('popSide').textContent = popSide === 'top' ? 'top' : 'bottom';
    if (document.activeElement !== $('popLabel')) { $('popLabel').value = e.label || ''; $('popLabel').placeholder = popN; }
    const cols = [...new Set([...PAL.default.slice(0, 5), TGREY[0], e.color.toLowerCase()])];
    $('popSw').innerHTML = cols.map(c => `<button data-c="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${c === e.color.toLowerCase()}"></button>`).join('') +
      `<input type="color" id="popCol" value="${esc(e.color)}" aria-label="Custom colour">`;
    $('popWRow').hidden = exp;
    if (document.activeElement !== $('popW')) $('popW').value = e.w ?? S.binderWidth;
    $('popExp').checked = exp; $('popExp').disabled = !has[popN];
    $('popExpRow').title = has[popN] ? '' : 'No residue column for this molecule';
    $('popL').disabled = i <= 0; $('popR').disabled = i >= arr.length - 1;
  }
  function placePop(x, y) {
    const p = $('pop'), w = p.offsetWidth, h = p.offsetHeight;
    let left = x + 16, top = y - 24;
    if (left + w > innerWidth - 8) left = x - w - 16;
    p.style.left = Math.max(8, left) + 'px';
    p.style.top = Math.max(8, Math.min(top, innerHeight - h - 8)) + 'px';
  }
  function openPop(n, side, x, y) {
    popN = n; popSide = side; $('pop').hidden = false; fillPop(); placePop(x, y);
  }
  function closePop() { popN = null; const p = $('pop'); if (p) p.hidden = true; }
  // drag a molecule along its side to reorder; a short press is still a click
  let drag = null, noClick = false;
  const wrap = a => ((a + 540) % 360) - 180;
  svg.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const el = e.target.closest('[data-i]'), it = el && itemOf(el.dataset.i); if (!it) return;
    if (el.dataset.i[0] === 'L') return; // the left figure follows the right one
    drag = { ent: it.ent, side: it.side === 't' ? 'top' : 'bottom', sd: it.side, x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
  });
  svg.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
      drag.moved = true; closePop(); svg.classList.add('dragging');
      try { svg.setPointerCapture(e.pointerId); } catch (er) {}
    }
    const order = S.order[drag.side]; if (!order || order.length < 2 || !M.items) return;
    const ctm = svg.querySelector(ML ? '[data-pane="1"]' : '[data-pane="0"]').getScreenCTM(); if (!ctm) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    const centre = drag.sd === 't' ? S.rot : S.rot + 180;
    const ang = wrap(Math.atan2(p.x, -p.y) * 180 / Math.PI - centre);
    const span = new Map();
    M.items.filter(i => i.side === drag.sd).forEach(i => { const s0 = span.get(i.ent) || [Infinity, -Infinity]; span.set(i.ent, [Math.min(s0[0], i.a0), Math.max(s0[1], i.a1)]); });
    const off = n => (n === drag.ent ? ang : span.has(n) ? wrap((span.get(n)[0] + span.get(n)[1]) / 2 - centre) : null);
    const shown = order.filter(n => off(n) !== null && n !== drag.ent);
    if (!shown.length) return;
    // angles run clockwise: left to right on top, right to left along the bottom
    const asc = drag.sd === 't' ? S.topDir === 'ltr' : S.botDir !== 'ltr';
    const sorted = [...shown, drag.ent].sort((a, b) => (asc ? off(a) - off(b) : off(b) - off(a)));
    const hidden = order.filter(n => !sorted.includes(n));
    const next = sorted.concat(hidden);
    if (next.join('\u0001') !== order.join('\u0001')) { S.order[drag.side] = next; render(); }
  });
  const endDrag = e => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const moved = drag.moved; drag = null; svg.classList.remove('dragging');
    if (moved) { noClick = true; setTimeout(() => { noClick = false; }, 0); update(); }
  };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('click', e => {
    if (noClick) { noClick = false; return; }
    const t = e.target.closest('[data-title]');
    if (t) { const k = t.dataset.title; closePop(); showPanel(k[0] === 'c' ? 'cmp' : 'lab'); const inp = $({ top: 'c-topTitle', bottom: 'c-botTitle', cmp0: 'cmpLeft', cmp1: 'c-cmpTitle' }[k]); inp.focus(); inp.select(); return; }
    const el = e.target.closest('[data-i]'), it = el && itemOf(el.dataset.i); if (!it) return;
    openPop(it.ent, it.side === 't' ? 'top' : 'bottom', e.clientX, e.clientY);
  });
  const popEnt = () => S.ents[popN];
  $('popX').addEventListener('click', closePop);
  $('popLabel').addEventListener('input', e => { popEnt().label = e.target.value; update(); });
  $('popSw').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; popEnt().color = b.dataset.c; update(); });
  $('popSw').addEventListener('input', e => { if (e.target.id === 'popCol') { popEnt().color = e.target.value; update(); } });
  $('popW').addEventListener('input', e => { const v = parseFloat(e.target.value); if (v > 0) { popEnt().w = v; update(); } });
  [['popWm', -0.5], ['popWp', 0.5]].forEach(([id, d]) => $(id).addEventListener('click', () => {
    const ent = popEnt(); ent.w = Math.max(0.5, +((ent.w ?? S.binderWidth) + d).toFixed(2)); $('popW').value = ent.w; update();
  }));
  $('popExp').addEventListener('change', e => { popEnt().exp = e.target.checked; update(); });
  [['popL', -1], ['popR', 1]].forEach(([id, d]) => $(id).addEventListener('click', () => {
    const arr = S.order[popSide], i = arr.indexOf(popN), j = i + d; if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]]; update();
  }));
  document.addEventListener('mousedown', e => { if (!$('pop').hidden && !e.target.closest('#pop') && !e.target.closest('#fig [data-i]')) closePop(); });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!$('pop').hidden) closePop();
    else if (!menu.hidden) { setMenu(false); $('bExport').focus(); }
    else if (!$('start').hidden && !$('startBack').hidden) hideStart();
  });

  // expose a small hook for testing in the console
  window.ChordMap = { state: () => S, model: () => M, showStart, showPanel, openPop, loadStructure, loadReport, runContacts, loadPdbExample, PDB_EXAMPLES, svgText, setPngDpi, handleFile };

  syncUI();
  render();
  undoBtns();
  if (firstVisit) showStart();
})();
