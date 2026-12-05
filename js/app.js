/* Chord interaction map: drawing, controls and export. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const clone = o => JSON.parse(JSON.stringify(o));
  const uniq = a => [...new Set(a)];
  const sum = a => a.reduce((s, v) => s + v, 0);
  const mod = x => ((x % 360) + 360) % 360;
  const isNum = s => s !== '' && s != null && !isNaN(+s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rich = s => esc(s)
    .replace(/&lt;i&gt;(.*?)&lt;\/i&gt;/g, '<tspan font-style="italic">$1</tspan>')
    .replace(/&lt;b&gt;(.*?)&lt;\/b&gt;/g, '<tspan font-weight="bold">$1</tspan>')
    .replace(/&lt;sub&gt;(.*?)&lt;\/sub&gt;/g, '<tspan baseline-shift="sub" font-size="70%">$1</tspan>')
    .replace(/&lt;sup&gt;(.*?)&lt;\/sup&gt;/g, '<tspan baseline-shift="super" font-size="70%">$1</tspan>');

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
    greys: ['#333333', '#666666', '#999999', '#bbbbbb']
  };
  const TGREY = ['#9a9a9a', '#b9a77c', '#7f9fb5', '#a88fb0'];
  const DEFAULT_TARGET = 'Target protein';
  const KNOWN_TYPES = ['salt bridge', 'h-bond', 'hydrophobic', 'other']; // types found from structures: fixed colour slots

  const DEF = Object.assign({
    binderWidth: 4, entGap: 1.5, resGap: 0.8, groupGap: 0, sideGap: 30, rot: 0, topDir: 'ltr', botDir: 'ltr',
    radius: 200, track: 9, linkGap: 2, resFill: 0.92, binFill: 0.95, bend: 0, opacity: 0.6, stroke: 0.6,
    weightMode: 'equal', single: '#7a7a7a', typeColors: '#c1121f, #0b4f8a, #d98a0b, #16865f, #6a4c93, #555555',
    minW: 0, hiddenTypes: [], chainPrefix: true, overlapColor: '#c1121f',
    font: 'Arial, Helvetica, sans-serif', resFont: 12, binFont: 12, nameFont: 16, titleFont: 20,
    labelPad: 5, titlePad: 10, labelColor: '#222222', titleColor: '#5a5a5a', showNames: true,
    widthMM: 89, dpi: '600', transparent: false
  }, clone(EXAMPLES[1]));

  const KEY = 'chord-map-v3';
  let S = clone(DEF);
  let firstVisit = false;
  try { firstVisit = !localStorage.getItem(KEY); } catch (e) {}
  let srcName = '';
  try { srcName = localStorage.getItem(KEY + '-src') || ''; } catch (e) {}
  function setSrc(n) { srcName = String(n || '').replace(/^.*[\\/]/, ''); try { localStorage.setItem(KEY + '-src', srcName); } catch (e) {} }
  try { const st = JSON.parse(localStorage.getItem(KEY)); if (st) S = Object.assign(clone(DEF), st); } catch (e) {}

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
  const PLAIN = ['topDir', 'botDir', 'colorBy', 'weightMode', 'single', 'typeColors', 'font', 'labelColor', 'titleColor', 'topTitle', 'botTitle', 'overlap', 'overlapColor', 'dpi'];
  const CHECKS = ['transparent', 'showNames', 'chainPrefix'];

  // ---------- parsing ----------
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
  function parseData(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && l[0] !== '#');
    if (!lines.length) return { error: 'No data yet: drop a structure file or paste a contact table.' };
    const d = lines[0].includes('\t') ? '\t' : lines[0].includes(',') ? ',' : lines[0].includes(';') ? ';' : null;
    const rows = lines.map(l => (d ? splitCSV(l, d) : l.split(/\s+/)).map(s => s.trim()));
    const h = rows[0].map(x => x.toLowerCase().replace(/[\s-]+/g, '_'));
    const col = re => h.findIndex(x => re.test(x));
    const ci = { a: col(/^(binder|source|partner|ligand|antibody|fab|nanobody|molecule_?a|chain_?a|entity_?a)$/), ar: col(/^(binder_?res(idue)?|paratope|res(idue)?_?a)$/),
      b: col(/^(target|target_?protein|antigen|protein|receptor|molecule_?b|chain_?b|entity_?b)$/), br: col(/^(residue|res|target_?res(idue)?|epitope|position|res(idue)?_?b)$/),
      w: col(/^(weight|value|count|contacts?|n_?contacts|atoms|bsa|area|score|n)$/), t: col(/^(type|interaction|class|kind)$/) };
    const out = [];
    const W = v => (isNum(v) ? +v : 1);
    if (ci.a >= 0 && (ci.br >= 0 || ci.b >= 0)) {
      rows.slice(1).forEach(r => {
        const a = r[ci.a]; if (!a) return;
        const br = ci.br >= 0 ? r[ci.br] || '' : '', b = ci.b >= 0 ? r[ci.b] || DEFAULT_TARGET : DEFAULT_TARGET;
        if (!br && ci.b < 0) return;
        out.push({ a, ar: ci.ar >= 0 ? r[ci.ar] || '' : '', b, br, w: ci.w >= 0 ? W(r[ci.w]) : 1, t: ci.t >= 0 ? r[ci.t] || '' : '' });
      });
    } else if (rows.length > 1 && rows[0].length > 2 && rows.slice(1).every(r => r.slice(1).every(c => c === '' || isNum(c)))) {
      const cols = rows[0].slice(1), rl = rows.slice(1).map(r => r[0]), down = rl.length >= cols.length;
      rows.slice(1).forEach((r, i) => r.slice(1).forEach((c, j) => {
        if (isNum(c) && +c > 0) out.push(down ? { a: cols[j], ar: '', b: DEFAULT_TARGET, br: rl[i], w: +c, t: '' } : { a: rl[i], ar: '', b: DEFAULT_TARGET, br: cols[j], w: +c, t: '' });
      }));
    } else {
      const body = /^(binder|residue)/.test(h[0]) ? rows.slice(1) : rows;
      body.forEach(r => { if (r.length >= 2 && r[0] && r[1]) out.push({ a: r[0], ar: '', b: DEFAULT_TARGET, br: r[1], w: W(r[2]), t: r[3] || '' }); });
    }
    if (!out.length) return { error: 'Could not read any contacts. Expected columns: binder, residue (and optional target, binder_residue, weight, type).' };
    return { rows: out };
  }
  const RE_RES = /^(?:([^:]+):)?(.*?)(-?\d+)([A-Za-z]?)$/;
  function resInfo(lab) { const m = RE_RES.exec(lab); return m ? { ch: m[1] || '', num: +m[3], ins: m[4] || '' } : { ch: '', num: NaN, ins: '' }; }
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
    S.order[side].forEach((n, i) => { if (!S.ents[n]) S.ents[n] = { color: defColor[i % defColor.length], exp: defExp, label: '' }; });
  }
  function buildModel() {
    const D = parseData(S.data);
    if (D.error) return D;
    const rows = D.rows;
    S.order = S.order || { top: [], bottom: [] };
    const topN = uniq(rows.map(r => r.a)), botN = uniq(rows.map(r => r.b));
    reconcile('top', topN, PAL.default, false);
    reconcile('bottom', botN, TGREY, true);
    const hasT = {}, hasB = {};
    topN.forEach(n => { hasT[n] = true; }); botN.forEach(n => { hasB[n] = true; });
    rows.forEach(r => { if (!r.ar) hasT[r.a] = false; if (!r.br) hasB[r.b] = false; });
    const expT = n => !!(S.ents[n].exp && hasT[n]), expB = n => !!(S.ents[n].exp && hasB[n]);
    // the four types found from structures keep a fixed order (and so fixed colours); other types follow in order of appearance
    const ki = t => { const k = KNOWN_TYPES.indexOf(t.toLowerCase()); return k < 0 ? 99 : k; };
    const types = uniq(rows.map(r => r.t).filter(Boolean)).map((t, i) => [t, i]).sort((a, b) => ki(a[0]) - ki(b[0]) || a[1] - b[1]).map(x => x[0]);
    const hidden = new Set(S.hiddenTypes);
    const agg = new Map();
    for (const r of rows) {
      if (r.t && hidden.has(r.t)) continue;
      const eA = expT(r.a), eB = expB(r.b);
      const ka = eA ? r.a + '\u0001' + r.ar : r.a, kb = eB ? r.b + '\u0001' + r.br : r.b, k = ka + '\u0002' + kb;
      let l = agg.get(k);
      if (!l) { l = { ka, kb, a: r.a, ar: eA ? r.ar : '', b: r.b, br: eB ? r.br : '', w: 0, tw: {} }; agg.set(k, l); }
      l.w += r.w; if (r.t) l.tw[r.t] = (l.tw[r.t] || 0) + r.w;
    }
    let links = [...agg.values()];
    links.forEach(l => { let bw = -1; l.t = ''; for (const t in l.tw) if (l.tw[t] > bw) { bw = l.tw[t]; l.t = t; } });
    const maxW = links.reduce((m, l) => Math.max(m, l.w), 0), intW = links.every(l => Number.isInteger(l.w));
    links = links.filter(l => l.w >= S.minW);
    const groups = parseGroups(S.groups);
    const groupOf = (ent, info) => groups.findIndex(g => (!g.ent || g.ent === ent.toLowerCase()) && (!g.ch || g.ch === info.ch) && info.num >= g.lo && info.num <= g.hi);
    const bySide = { t: new Map(), b: new Map() };
    links.forEach(l => {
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
    const base = { types, maxW, intW, nRows: rows.length };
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
    return `<text ${attr} x="${x.toFixed(2)}" y="${y.toFixed(2)}" transform="rotate(${rot.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})" text-anchor="${right ? 'start' : 'end'}" dominant-baseline="central" font-size="${size}">${html}</text>`;
  }

  // ---------- render ----------
  const svg = $('fig');
  let M = null, lastTypeSig = null;
  const entLabel = n => (S.ents[n] && S.ents[n].label) || n;
  const resLabel = lab => (S.chainPrefix ? lab : lab.replace(/^[^:]+:/, ''));
  function render() {
    M = buildModel();
    $('msg').textContent = M.error || '';
    renderEntTables();
    renderFilters();
    if (M.error) { svg.innerHTML = ''; $('stats').textContent = ''; $('printNote').textContent = ''; $('srcChip').textContent = srcName; closePop(); return; }
    const { items, links, groups } = M;
    const R = S.radius, T = S.track, rL = R - S.linkGap;
    const tcol = S.typeColors.split(/[,\s]+/).filter(c => /^#[0-9a-f]{3,8}$/i.test(c));
    // fixed slots only when the table uses the structure-derived type names; otherwise colours follow the order of appearance
    const anyKnown = M.types.some(x => KNOWN_TYPES.includes(x.toLowerCase()));
    const typeSlot = t => { if (!anyKnown) return M.types.indexOf(t); const k = KNOWN_TYPES.indexOf(t.toLowerCase()); return k >= 0 ? k : KNOWN_TYPES.length + M.types.filter(x => !KNOWN_TYPES.includes(x.toLowerCase())).indexOf(t); };
    const typeCol = t => (t ? tcol[typeSlot(t) % tcol.length] || '#888' : '#999');
    const itemCol = it => (it.res && it.g >= 0 && groups[it.g].color) || S.ents[it.ent].color;
    const color = l => S.colorBy === 'target' ? S.ents[l.b].color : S.colorBy === 'group' ? itemCol(l.B) : S.colorBy === 'type' ? typeCol(l.t) : S.colorBy === 'single' ? S.single : S.ents[l.a].color;
    const dot = S.overlap === 'dot' || S.overlap === 'both', bold = S.overlap === 'bold' || S.overlap === 'both';
    const dotR = Math.max(1.5, S.resFont * 0.2), rLab = R + T + S.labelPad + (dot ? 2 * dotR + 2 : 0);
    const shared = it => it.res && it.partners > 1;
    const tip = l => `${l.a}${l.ar ? ' ' + l.ar : ''} – ${l.b}${l.br ? ' ' + l.br : ''} (${+l.w.toFixed(2)}${l.t ? ', ' + l.t : ''})`;
    let o = `<rect id="bgRect" fill="#fff"/><g id="content" font-family="${esc(S.font)}">`;
    o += '<g>' + links.map(l => `<path class="rib" data-a="${l.A.i}" data-b="${l.B.i}" d="${ribbon(l.sa, l.sb, rL, S.bend)}" fill="${color(l)}" fill-opacity="${S.opacity}" stroke="#fff" stroke-width="${S.stroke}" stroke-opacity="${S.stroke > 0 ? 1 : 0}"><title>${esc(tip(l))}</title></path>`).join('') + '</g>';
    o += '<g>' + items.map(it => `<path data-i="${it.i}" d="${sector(it.a0, it.a1, R, R + T)}" fill="${itemCol(it)}"><title>${esc(it.res ? it.ent + ' ' + it.lab : it.ent)}</title></path>`).join('') + '</g>';
    if (dot) o += `<g fill="${S.overlapColor}">` + items.filter(shared).map(it => { const [x, y] = pt(it.mid, R + T + S.labelPad / 2 + dotR + 1); return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${dotR.toFixed(2)}"/>`; }).join('') + '</g>';
    o += `<g id="labels" fill="${S.labelColor}">` + items.map(it => it.res
      ? label(it.mid, rLab, esc(resLabel(it.lab)), S.resFont, `data-i="${it.i}" data-e="${esc(it.side + it.ent)}"${bold && shared(it) ? ` font-weight="bold" fill="${S.overlapColor}"` : ''}`)
      : label(it.mid, R + T + S.labelPad, rich(entLabel(it.ent)), S.binFont, `data-i="${it.i}"`)).join('') + '</g>';
    o += `<g id="names" fill="${S.titleColor}" font-size="${S.nameFont}"></g></g><g id="titles" font-family="${esc(S.font)}" fill="${S.titleColor}" font-size="${S.titleFont}" text-anchor="middle"></g><g id="legend" font-family="${esc(S.font)}"></g>`;
    svg.innerHTML = o;

    // names of molecules drawn as residues, just outside their longest label
    if (S.showNames) {
      const ents = new Map();
      items.filter(it => it.res).forEach(it => { const k = it.side + it.ent; const e = ents.get(k) || { ent: it.ent, a0: it.a0, a1: it.a1, ext: 0 }; e.a0 = Math.min(e.a0, it.a0); e.a1 = Math.max(e.a1, it.a1); ents.set(k, e); });
      svg.querySelectorAll('#labels text[data-e]').forEach(t => { const e = ents.get(t.dataset.e); if (e) e.ext = Math.max(e.ext, t.getComputedTextLength()); });
      $('names').innerHTML = [...ents.values()].map(e => {
        const mid = (e.a0 + e.a1) / 2, r = rLab + e.ext + S.titlePad * 0.6, [x, y] = pt(mid, r);
        const anchor = x > 0.3 * r ? 'start' : x < -0.3 * r ? 'end' : 'middle';
        const base = anchor !== 'middle' ? 'dominant-baseline="central"' : y > 0 ? `dy="${(S.nameFont * 0.8).toFixed(1)}"` : '';
        return `<text x="${x.toFixed(2)}" y="${y.toFixed(2)}" text-anchor="${anchor}" ${base}>${rich(entLabel(e.ent))}</text>`;
      }).join('');
    }
    let bb = $('content').getBBox();
    let tt = '';
    if (S.topTitle.trim()) tt += `<text data-title="top" x="0" y="${(bb.y - S.titlePad).toFixed(1)}">${rich(S.topTitle)}</text>`;
    if (S.botTitle.trim()) tt += `<text data-title="bottom" x="0" y="${(bb.y + bb.height + S.titlePad + S.titleFont * 0.8).toFixed(1)}">${rich(S.botTitle)}</text>`;
    $('titles').innerHTML = tt;
    if (S.colorBy === 'type' && M.types.length) {
      const fs = S.resFont, lx = bb.x + bb.width + 16;
      $('legend').innerHTML = M.types.filter(t => !S.hiddenTypes.includes(t)).map((t, i) => `<rect x="${lx}" y="${bb.y + i * fs * 1.6}" width="${fs}" height="${fs}" fill="${typeCol(t)}" fill-opacity="${Math.max(S.opacity, 0.5)}"/><text x="${lx + fs * 1.5}" y="${bb.y + i * fs * 1.6 + fs / 2}" dominant-baseline="central" font-size="${fs}" fill="${S.labelColor}">${esc(t)}</text>`).join('');
    }
    const all = [$('content'), $('titles'), $('legend')].map(g => g.getBBox()).filter(b => b.width || b.height);
    const x0 = Math.min(...all.map(b => b.x)), y0 = Math.min(...all.map(b => b.y)), x1 = Math.max(...all.map(b => b.x + b.width)), y1 = Math.max(...all.map(b => b.y + b.height));
    const pad = 12, vb = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad].map(v => +v.toFixed(1));
    svg.setAttribute('viewBox', vb.join(' '));
    const bg = $('bgRect');
    ['x', 'y', 'width', 'height'].forEach((k, i) => bg.setAttribute(k, vb[i]));
    bg.setAttribute('fill', S.transparent ? 'none' : '#fff');
    $('plate').classList.toggle('tr', S.transparent);
    $('plate').style.setProperty('--ar', (vb[2] / vb[3]).toFixed(4));
    $('plate').style.setProperty('--wmm', S.widthMM);
    M.vb = vb;
    const nT = new Set(items.filter(i => i.side === 't').map(i => i.ent)).size, nB = new Set(items.filter(i => i.side === 'b').map(i => i.ent)).size;
    const nR = items.filter(i => i.res).length, nS = items.filter(shared).length;
    const pl = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    $('stats').textContent = `${pl(nR, 'residue')} · ${pl(links.length, 'ribbon')}${nS ? ` · ${pl(nS, 'shared residue')}` : ''} · residue = ${M.u.toFixed(2)}°`;
    $('srcChip').textContent = (srcName ? srcName + ' · ' : '') + `${pl(nT, 'binder')} · ${pl(nB, 'target')}`;
    $('bSizeChip').textContent = `${S.widthMM} mm · ${S.widthMM <= 95 ? 'single column' : S.widthMM <= 140 ? '1.5 columns' : 'full width'}`;
    const k = S.widthMM / vb[2] / 0.35278, px = Math.round(S.widthMM / 25.4 * +S.dpi);
    $('printNote').textContent = `At ${S.widthMM} mm: residue labels ${(S.resFont * k).toFixed(1)} pt · sector labels ${(S.binFont * k).toFixed(1)} pt · names ${(S.nameFont * k).toFixed(1)} pt · titles ${(S.titleFont * k).toFixed(1)} pt · PNG ${px} × ${Math.round(px * vb[3] / vb[2])} px`;
    $('printNote').title = $('printNote').textContent;
    if (!$('pop').hidden) fillPop();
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
    SLIDERS.forEach(k => { $('c-' + k).value = S[k]; $('o-' + k).textContent = S[k] + UNITS[k]; });
    PLAIN.forEach(k => { $('c-' + k).value = S[k]; });
    CHECKS.forEach(k => { $('c-' + k).checked = !!S[k]; });
    $('data').value = S.data; $('groups').value = S.groups;
    $('entTop').innerHTML = ''; $('entBot').innerHTML = ''; lastTypeSig = null;
  }
  function applySettings(o) { S = Object.assign(clone(DEF), o); syncUI(); update(); }

  SLIDERS.forEach(k => $('c-' + k).addEventListener('input', e => {
    S[k] = +e.target.value; $('o-' + k).textContent = S[k] + UNITS[k];
    if (k === 'binderWidth') { $('entTop').innerHTML = ''; $('entBot').innerHTML = ''; }
    update();
  }));
  PLAIN.forEach(k => $('c-' + k).addEventListener('input', e => { S[k] = e.target.value; update(); }));
  CHECKS.forEach(k => $('c-' + k).addEventListener('change', e => { S[k] = e.target.checked; update(); }));
  $('data').addEventListener('input', e => { S.data = e.target.value; update(); });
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
    Object.assign(S, clone(ex), { minW: 0, hiddenTypes: [] }); setSrc('Synthetic example'); hideStart(); syncUI(); update(); toast('Example loaded');
  });
  $('bReset').addEventListener('click', () => { applySettings({}); toast('Reset to defaults'); });
  $('bUndo').addEventListener('click', undo);
  $('bRedo').addEventListener('click', redo);
  document.addEventListener('keydown', e => {
    if (!(e.metaKey || e.ctrlKey) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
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

  // ---------- structure files ----------
  let ST = null, stName = '', lastRun = '';
  function setStatus(t, err) { const el = $('stStatus'); el.textContent = t; el.classList.toggle('err', !!err); }
  async function loadStructure(text, name, preset) {
    setStatus('Reading ' + name + '…');
    await new Promise(r => setTimeout(r, 30));
    try { ST = window.ChordStruct.parse(text, name); stName = name; } catch (e) { setStatus('Could not read ' + name + ': ' + e.message, true); return; }
    const sug = window.ChordStruct.suggest(ST);
    if (preset) sug.forEach(c => {
      const nm = preset.names && preset.names[c.id];
      if (nm) { c.name = nm; if (c.role === 'ignore' && !preset.keepIgnored) return; }
      if (preset.roles && preset.roles[c.id]) c.role = preset.roles[c.id];
    });
    $('chainTable').innerHTML = sug.map(c => `<tr data-id="${esc(c.id)}">
      <td><div class="cid">${esc(c.id)}</div><div class="cdesc">${c.nres} res</div></td>
      <td><select data-k="role" aria-label="Role of chain ${esc(c.id)}">${['binder', 'target', 'ignore'].map(r => `<option value="${r}"${r === c.role ? ' selected' : ''}>${r[0].toUpperCase() + r.slice(1)}</option>`).join('')}</select></td>
      <td><input type="text" data-k="name" value="${esc(c.name)}" aria-label="Name for chain ${esc(c.id)}" spellcheck="false"><div class="cdesc">${esc(c.desc || (c.seq ? c.seq + '…' : 'no protein residues'))}</div></td></tr>`).join('');
    $('stPanel').hidden = false; hideStart(); showPanel('data'); setSrc(name);
    setStatus(`${name}: ${ST.format}, ${ST.natoms.toLocaleString()} atoms, ${ST.chains.length} chains.`);
    if (sug.some(c => c.role === 'binder') && sug.some(c => c.role === 'target')) runContacts(name);
    else setStatus(`${name}: ${ST.format}, ${ST.natoms.toLocaleString()} atoms. Set at least one binder and one target chain, then find contacts.`);
  }
  function runContacts(name) {
    if (!ST) return;
    const assign = [...$('chainTable').rows].map(tr => ({ id: tr.dataset.id, role: tr.querySelector('[data-k=role]').value, name: tr.querySelector('[data-k=name]').value }));
    const cut = +$('cutoff').value;
    let res;
    try { res = window.ChordStruct.contacts(ST, assign, { cutoff: cut, het: $('optHet').checked, water: $('optWater').checked, additives: $('optAdd').checked }); } catch (e) { setStatus(e.message, true); return; }
    if (!res.npairs) { setStatus('No contacts between the binder and target chains at ' + cut.toFixed(1) + ' Å.', true); return; }
    S.data = res.csv; S.groups = ''; S.minW = 0; S.hiddenTypes = []; S.botTitle = '';
    S.order = { top: res.binders.slice(), bottom: res.targets.slice() };
    // re-running on the same structure keeps colours, labels and expansion; a new structure starts fresh
    const keep = lastRun === stName; lastRun = stName;
    res.binders.forEach((n, i) => { S.ents[n] = Object.assign({ color: PAL.default[i % 8], exp: false, label: '' }, keep ? S.ents[n] : {}); });
    res.targets.forEach((n, i) => { S.ents[n] = Object.assign({ color: TGREY[i % 4], exp: true, label: '' }, keep ? S.ents[n] : {}); });
    S.ents = Object.fromEntries(Object.entries(S.ents).filter(([n]) => res.binders.includes(n) || res.targets.includes(n)));
    syncUI(); update();
    setStatus(`${typeof name === 'string' ? name + ': ' : ''}${res.npairs} residue pairs (${res.natom.toLocaleString()} atom contacts) within ${cut.toFixed(1)} Å, now in the contact table. Change roles or names and find contacts again if needed.`);
  }
  $('bContacts').addEventListener('click', () => runContacts());
  $('cutoff').addEventListener('input', e => { $('o-cutoff').textContent = (+e.target.value).toFixed(1) + ' Å'; });
  $('bFetch').addEventListener('click', async () => {
    const id = $('pdbId').value.trim().toUpperCase();
    if (!/^[0-9][A-Z0-9]{3}$/.test(id)) { setStatus('Enter a 4-character PDB code, e.g. 6YAX.', true); return; }
    setStatus('Fetching ' + id + ' from RCSB…');
    try {
      const r = await fetch(`https://files.rcsb.org/download/${id}.cif`);
      if (!r.ok) throw new Error(r.status === 404 ? 'not found' : 'HTTP ' + r.status);
      await loadStructure(await r.text(), id + '.cif');
    } catch (e) { setStatus(`Could not fetch ${id} (${e.message}). Where network access is blocked, download the file from rcsb.org and drop it here.`, true); }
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
    setStatus('Fetching ' + ex.id + ' from RCSB…');
    let text;
    try {
      const r = await fetch(`https://files.rcsb.org/download/${ex.id}.cif`);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      text = await r.text();
    } catch (e) { setStatus(`Could not fetch ${ex.id} (${e.message}). The examples need access to files.rcsb.org.`, true); return; }
    await loadStructure(text, ex.id + '.cif', ex);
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
    return JSON.parse(b64dec(m[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim()));
  }
  async function handleFile(f) {
    try {
      const { name, text } = await readFile(f);
      if (/\.svg$/i.test(name)) { applySettings(settingsFromSVG(text)); setSrc(name); hideStart(); toast('Figure settings restored from SVG'); return; }
      if (/\.json$/i.test(name)) { applySettings(JSON.parse(text)); hideStart(); toast('Settings loaded'); return; }
      if (/\.(pdb|ent|cif|mmcif)$/i.test(name) || (!/\.(csv|tsv|txt|dat)$/i.test(name) && /^(HEADER|ATOM {2}|HETATM|data_)/m.test(text.slice(0, 20000)))) { await loadStructure(text, name); return; }
      S.data = text; $('data').value = text; setSrc(name); hideStart(); update(); toast('Table loaded');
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
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2600); }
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
    c.querySelectorAll('*').forEach(el => { ['data-a', 'data-b', 'data-i', 'data-e', 'data-title', 'class'].forEach(a => el.removeAttribute(a)); if (el.id) el.removeAttribute('id'); });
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


  // ---------- studio layout: panels, export menu, zoom, start screen ----------
  const PANELS = ['data', 'mols', 'res', 'layout', 'rib', 'lab', 'export'];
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
  const plain = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };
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
  svg.addEventListener('click', e => {
    const t = e.target.closest('[data-title]');
    if (t) { closePop(); showPanel('lab'); const inp = $(t.dataset.title === 'top' ? 'c-topTitle' : 'c-botTitle'); inp.focus(); inp.select(); return; }
    const el = e.target.closest('[data-i]'); if (!el || !M || !M.items) return;
    const it = M.items.find(x => String(x.i) === el.dataset.i); if (!it) return;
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
  window.ChordMap = { state: () => S, model: () => M, showStart, showPanel, openPop, loadStructure, runContacts, loadPdbExample, PDB_EXAMPLES, svgText, setPngDpi, handleFile };

  syncUI();
  render();
  undoBtns();
  if (firstVisit) showStart();
})();
