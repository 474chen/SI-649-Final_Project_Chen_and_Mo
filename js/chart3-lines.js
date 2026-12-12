// Act 3 (test) — the same playtime axis, but the reader decides which lines exist.
// The live Act 3 keeps its three hand-made groups. This section keeps those groups
// as buttons and adds the 19 single tags behind them, so the grouping claim can be
// checked tag by tag.
//
// A line is only drawn where it has at least 25 games in a bin; 12–24 games are a
// hollow dot and no segment; below 12 nothing is drawn at all. The ragged right
// edge is the point: most tags run out of data before the tail.

import { data, onReady } from './data.js';

const INK = '#1c1c1c';
const MUTED = '#6b6b6b';
const GRID = '#e6e6e6';
const ACCENT = '#c0392b';
const BLUE = '#2c7fb8';

const W = 820;
const H = 560;
const M = { top: 54, right: 22, bottom: 104, left: 62 };
const PW = W - M.left - M.right;
const PH = H - M.top - M.bottom;

const MIN_CELL = 25;
const MIN_HOLLOW = 12;
const MAX_LINES = 5;

// Groups are darker and thicker than the tags inside them, so a tag never
// disappears into its own group's colour.
const GROUP_COLOR = { 'Open-ended': '#7b241c', 'Chaptered': '#1b4f72', 'Other kinds': '#4d4d4d' };
// The composition strip is a background fact, not a highlighted line, so it keeps
// the light palette even though the group lines above it are dark.
const STRIP_COLOR = { 'Open-ended': '#c0392b', 'Chaptered': '#2c7fb8', 'Other kinds': '#b0b0b0' };
const TAG_COLOR = {
  // One bright hue per tag: five lines is the ceiling, so the picker never has to
  // tell sixteen colours apart at once - the legend does the rest.
  'open world': '#ef5350', survival: '#ff7043', FPS: '#ffa726', sandbox: '#ffca28',
  puzzle: '#42a5f5', 'visual novel': '#29b6f6', 'point & click': '#26c6da',
  platformer: '#26a69a',
  roguelike: '#66bb6a', stealth: '#c0ca33', rts: '#5c6bc0', horror: '#ec407a',
  'turn-based': '#ab47bc', racing: '#ff8a65', management: '#8d6e63', sports: '#78909c',
};

const view = { mode: 'all', selected: new Set(['Open-ended', 'Chaptered']) };

let svg, gGrid, gGhost, gLines, gDots, gRule, gAxis, gStrips;
let chartEl, noteEl, legendEl, chipsEl, hintEl;
let x, y, N_Y, N_H, MIX_Y, MIX_H;
let hit = -1;

const fmt = d3.format(',');
const data_ = () => data.act3tags;

function groups() {
  return Object.keys(data_().groups);
}

function lines() {
  const d = data_();
  if (view.mode === 'all') {
    return [{ key: 'all', label: 'All games', color: INK, rows: d.all, meta: null, ghost: false }];
  }
  if (view.mode === 'crowd') {
    return d.bands.map((b, i) => ({
      key: b, label: `${b} reviews`, color: d3.interpolateBlues(0.35 + 0.13 * i),
      rows: d.crowd[b], meta: null, ghost: true,
    }));
  }
  const out = [];
  for (const g of groups()) {
    if (!view.selected.has(g)) continue;
    out.push({ key: g, label: g, color: GROUP_COLOR[g], rows: d.groups[g].series,
               meta: d.meta[g], ghost: true, group: true, members: d.groups[g].members });
  }
  for (const t of d.tags) {
    if (!view.selected.has(t)) continue;
    out.push({ key: t, label: t, color: TAG_COLOR[t] || MUTED, rows: d.tag_series[t].series,
               meta: d.meta[t], ghost: true, members: null });
  }
  return out;
}

function solid(rows) {
  return rows.filter(r => r.median != null && r.n >= MIN_CELL);
}

function runs(rows) {
  // contiguous stretches of readable bins, so a line does not jump a gap
  const out = [];
  let cur = [];
  rows.forEach((r, i) => {
    if (r.median != null && r.n >= MIN_CELL) {
      cur.push({ i, v: r.median });
    } else if (cur.length) {
      out.push(cur); cur = [];
    }
  });
  if (cur.length) out.push(cur);
  return out.filter(c => c.length > 1);
}

function describe(i) {
  const d = data_();
  const els = lines();
  const head = `${d.bins[i]} · ${fmt(d.all[i].n)} games`;
  const parts = els.map(s => {
    const r = s.rows[i];
    if (!r || r.median == null) return null;
    const thin = r.n < MIN_CELL ? ' · too few' : '';
    return `<span class="serie"><i style="background:${s.color}"></i>${s.label} `
      + `<b>${r.median.toFixed(1)}</b><em>${fmt(r.n)}${thin}</em></span>`;
  }).filter(Boolean);
  return `<b>${head}</b><span class="serie-key">${parts.join('')}</span>`;
}

function draw() {
  const d = data_();
  const els = lines();

  gGhost.selectAll('path').remove();
  if (view.mode !== 'all') {
    const g = []; d.all.forEach((r, i) => { if (r.median != null) g.push({ i, v: r.median }); });
    gGhost.append('path')
      .attr('d', d3.line().x(p => x(p.i)).y(p => y(p.v)).curve(d3.curveMonotoneX)(g))
      .attr('fill', 'none').attr('stroke', '#9a9a9a').attr('stroke-width', 1.6)
      .attr('stroke-dasharray', '6 5').attr('opacity', 0.8);
  }

  const sel = gLines.selectAll('g.serie').data(els, s => s.key);
  sel.exit().remove();
  const enter = sel.enter().append('g').attr('class', 'serie');
  enter.append('g').attr('class', 'lines');
  const merged = enter.merge(sel);

  merged.each(function (s) {
    const g = d3.select(this);
    g.select('g.lines').selectAll('path')
      .data(runs(s.rows))
      .join('path')
      .attr('d', seg => d3.line().x(p => x(p.i)).y(p => y(p.v))
        .curve(d3.curveMonotoneX)(seg))
      .attr('fill', 'none').attr('stroke', s.color)
      .attr('stroke-width', s.group ? 3 : 1.9)
      .attr('stroke-linecap', 'round').attr('opacity', 0.95);
  });

  const dots = gDots.selectAll('g.dots').data(els, s => s.key);
  dots.exit().remove();
  const dotsEnter = dots.enter().append('g').attr('class', 'dots');
  const dotsMerge = dotsEnter.merge(dots);

  dotsMerge.each(function (s) {
    const rows = s.rows.map((r, i) => ({ ...r, i }))
      .filter(r => r.median != null && r.n >= MIN_HOLLOW);
    d3.select(this).selectAll('circle')
      .data(rows)
      .join('circle')
      .attr('cx', r => x(r.i)).attr('cy', r => y(r.median))
      .attr('r', r => (r.n >= MIN_CELL ? (s.group ? 4.2 : 3.4) : 3.3))
      .attr('fill', r => (r.n >= MIN_CELL ? s.color : '#ffffff'))
      .attr('stroke', s.color).attr('stroke-width', r => (r.n >= MIN_CELL ? 1.2 : 1.5));
  });

  // bottom strips: how many games per bin, and which group they belong to
  const nMax = d3.max(d.all, r => r.n);
  gStrips.selectAll('rect.n')
    .data(d.all)
    .join('rect')
    .attr('class', 'n')
    .attr('x', (r, i) => x(i) - 17).attr('width', 34)
    .attr('y', r => N_Y + N_H - Math.sqrt(r.n / nMax) * N_H)
    .attr('height', r => Math.sqrt(r.n / nMax) * N_H)
    .attr('fill', '#dcdcdc');

  // Every bar carries its count. A bar whose height can only be read by
  // hovering is not a scale, it is a decoration.
  gStrips.selectAll('text.n')
    .data(d.all)
    .join('text')
    .attr('class', 'n')
    .attr('x', (r, i) => x(i)).attr('text-anchor', 'middle')
    .attr('y', r => N_Y + N_H - Math.sqrt(r.n / nMax) * N_H - 5)
    .attr('font-size', 8.5).attr('fill', MUTED)
    .text(r => fmt(r.n));

  gStrips.selectAll('text.rowlab')
    .data([{ t: 'games', yy: N_Y + 12 }, { t: 'Ratio', yy: MIX_Y + 10 }])
    .join('text')
    .attr('class', 'rowlab')
    .attr('x', -10).attr('y', d2 => d2.yy).attr('text-anchor', 'end')
    .attr('font-size', 9.5).attr('fill', MUTED)
    .text(d2 => d2.t);

  const mix = d.mix;
  const parts = ['Open-ended', 'Chaptered', 'Other kinds'];
  const msel = gStrips.selectAll('g.mix').data(d.bins).join('g').attr('class', 'mix');
  msel.each(function (lab, i) {
    const g = d3.select(this);
    let cx = x(i) - 20;
    const row = mix[i];
    for (const p of parts) {
      const w = Math.max(0, row.share[p] * 40);
      g.append('rect')
        .attr('x', cx).attr('y', MIX_Y).attr('width', w).attr('height', MIX_H)
        .attr('fill', STRIP_COLOR[p]).attr('opacity', 0.9);
      cx += w;
    }
  });

  gRule.attr('opacity', hit >= 0 ? 1 : 0)
    .attr('x1', hit >= 0 ? x(hit) : 0).attr('x2', hit >= 0 ? x(hit) : 0)
    .attr('y1', 0).attr('y2', PH);

  if (hit >= 0) noteEl.innerHTML = describe(hit);

  drawLegend(els);
  hintEl.textContent = view.mode === 'tag'
    ? `${els.length} of ${MAX_LINES} lines · ${d.tags.length} tags and 3 groups to choose from`
    : (view.mode === 'crowd'
      ? 'Five crowd bands · the grey dashed line is all games'
      : 'One line · switch the cut to split it');
}

function drawLegend(els) {
  legendEl.innerHTML = '';
  for (const s of els) {
    const row = document.createElement('div');
    row.className = 'legend-row';
    const sw = document.createElement('span');
    sw.className = 'legend-swatch';
    sw.style.background = s.color;
    row.appendChild(sw);

    const body = document.createElement('div');
    body.className = 'legend-body';
    const name = document.createElement('span');
    name.className = 'legend-name';
    name.textContent = s.label;
    body.appendChild(name);

    const meta = document.createElement('span');
    meta.className = 'legend-meta';
    if (s.meta) {
      const read = `${s.meta.readable}/${data_().bins.length} bins`;
      meta.textContent = `${fmt(s.meta.n)} games · peak ${s.meta.peak ? s.meta.peak.label : '—'} · ${read}`;
    } else if (s.members) {
      meta.textContent = s.members.join(' · ');
    }
    body.appendChild(meta);
    row.appendChild(body);

    if (view.mode === 'tag') {
      const btn = document.createElement('button');
      btn.className = 'legend-remove';
      btn.type = 'button';
      btn.setAttribute('aria-label', `Remove ${s.label}`);
      btn.textContent = '×';
      btn.addEventListener('click', () => toggle(s.key));
      row.appendChild(btn);
    }
    legendEl.appendChild(row);
  }
  const foot = document.createElement('p');
  foot.className = 'legend-foot';
  foot.textContent = 'Tags overlap — one game can carry several.';
  legendEl.appendChild(foot);
}

function toggle(key) {
  if (view.selected.has(key)) {
    view.selected.delete(key);
  } else {
    if (view.selected.size >= MAX_LINES) {
      hintEl.textContent = `Five lines is the limit — remove one first.`;
      return;
    }
    view.selected.add(key);
  }
  view.mode = 'tag';
  paintModeButtons();
  paintChips();
  draw();
}

function paintChips() {
  chipsEl.querySelectorAll('button.tag-chip').forEach(b => {
    const on = view.selected.has(b.dataset.key);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.classList.toggle('is-on', on);
  });
}

function paintModeButtons() {
  document.querySelectorAll('#act3 .seg-btn').forEach(b => {
    const on = b.dataset.mode === view.mode;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  // The tag picker has no meaning in the other two modes, so it is not shown
  // there — an inert row of buttons above the chart reads as clutter.
  chipsEl.hidden = view.mode !== 'tag';
}

function buildChips() {
  const d = data_();
  const mk = (key, text, family) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tag-chip' + (family ? ' is-group' : '');
    b.dataset.key = key;
    if (family) b.style.setProperty('--chip', GROUP_COLOR[family]);
    b.innerHTML = `<span class="chip-dot"></span>${text}`;
    b.addEventListener('click', () => toggle(key));
    return b;
  };

  // One row per group: the group button, a colon, then the tags that belong to it.
  const rows = [
    ['Open-ended', d.groups['Open-ended'].members],
    ['Chaptered', d.groups['Chaptered'].members],
    ['Other kinds', d.groups['Other kinds'].members],
  ];
  const byLabel = new Map(d.tags.map(t => [t.toLowerCase(), t]));
  for (const [gname, members] of rows) {
    const row = document.createElement('div');
    row.className = 'chip-row';
    row.style.setProperty('--chip', GROUP_COLOR[gname]);
    row.appendChild(mk(gname, gname, gname));
    const colon = document.createElement('span');
    colon.className = 'chip-colon';
    colon.textContent = ':';
    colon.setAttribute('aria-hidden', 'true');
    row.appendChild(colon);
    for (const m of members) {
      const key = byLabel.get(m.toLowerCase());
      if (key) row.appendChild(mk(key, key, null));
    }
    chipsEl.appendChild(row);
  }

  const left = (d.setting_excluded || []).map(t => t.replace('sci fi', 'sci-fi'));
  if (left.length) {
    const note = document.createElement('p');
    note.className = 'chips-note';
    note.textContent = `Setting words — ${left.join(', ')} — are left out: they describe a world, `
      + 'not a way of playing.';
    chipsEl.appendChild(note);
  }
}

function build() {
  const d = data_();
  chartEl = d3.select('#chart3');
  noteEl = document.getElementById('act3-note');
  legendEl = document.getElementById('act3-legend');
  chipsEl = document.getElementById('act3-chips');
  hintEl = document.getElementById('act3-hint');

  svg = chartEl.append('svg')
    .attr('viewBox', `0 0 ${W} ${H}`)
    .attr('role', 'img')
    .attr('aria-label', 'Median review score by playtime, split into the lines the reader chooses');

  const g = svg.append('g').attr('transform', `translate(${M.left},${M.top})`);
  gGrid = g.append('g');
  gGhost = g.append('g');
  gLines = g.append('g');
  gDots = g.append('g');
  gRule = g.append('line').attr('stroke', INK).attr('stroke-width', 1)
    .attr('stroke-dasharray', '4 4').attr('opacity', 0);
  gAxis = g.append('g');
  gStrips = g.append('g');

  x = d3.scalePoint().domain(d3.range(d.bins.length)).range([0, PW]).padding(0.45);
  y = d3.scaleLinear().domain([55, 95]).range([PH, 0]);
  N_Y = PH + 40; N_H = 20; MIX_Y = PH + 70; MIX_H = 12;

  const yt = [60, 70, 80, 90];
  gGrid.selectAll('line')
    .data(yt).join('line')
    .attr('x1', 0).attr('x2', PW).attr('y1', v => y(v)).attr('y2', v => y(v))
    .attr('stroke', GRID);
  gGrid.selectAll('text')
    .data(yt).join('text')
    .attr('x', -10).attr('y', v => y(v) + 4).attr('text-anchor', 'end')
    .attr('font-size', 11).attr('fill', MUTED)
    .text(v => v);

  gAxis.append('line').attr('x1', 0).attr('x2', PW)
    .attr('y1', PH).attr('y2', PH).attr('stroke', '#c9c9c9');
  gAxis.selectAll('text.bin')
    .data(d.bins).join('text')
    .attr('class', 'bin')
    .attr('x', (_, i) => x(i)).attr('y', PH + 18)
    .attr('text-anchor', 'middle').attr('font-size', 10.5).attr('fill', MUTED)
    .text(v => v);
  gAxis.append('text')
    .attr('x', PW).attr('y', PH + 100)
    .attr('text-anchor', 'end').attr('font-size', 11.5).attr('fill', INK)
    .text('median playtime of owners');

  gAxis.append('text')
    .attr('x', -46).attr('y', PH / 2)
    .attr('transform', `rotate(-90,-46,${PH / 2})`)
    .attr('text-anchor', 'middle').attr('font-size', 11).attr('fill', MUTED)
    .text('% positive reviews');

  // The bin index rides on the datum: d3 hands listeners (event, datum) and the
  // index argument is not reliable outside a joined selection (and not at all in
  // jsdom), so never read it from the arguments.
  const hits = gAxis.append('g').attr('class', 'hits');
  hits.selectAll('rect')
    .data(d.bins.map((label, i) => ({ label, i }))).join('rect')
    .attr('x', d2 => x(d2.i) - 30).attr('width', 60)
    .attr('y', -20).attr('height', PH + 100)
    .attr('fill', 'transparent').attr('tabindex', 0).attr('class', 'bin-hit')
    .attr('data-bin', d2 => d2.i)
    .on('pointerenter', (ev, d2) => { hit = d2.i; draw(); })
    .on('pointerleave', () => { hit = -1; draw(); })
    .on('focus', (ev, d2) => { hit = d2.i; draw(); })
    .on('blur', () => { hit = -1; draw(); });

  buildChips();
  paintChips();
  paintModeButtons();

  document.querySelectorAll('#act3 .seg-btn').forEach(b => {
    b.addEventListener('click', () => {
      view.mode = b.dataset.mode;
      paintModeButtons();
      draw();
    });
  });

  draw();
}

onReady(build);
