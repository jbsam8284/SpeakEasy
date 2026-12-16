/* SpeakEasy charts: plain SVG, no chart library. Colours come from the CSS variables, so they follow light and dark themes. */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function clock(t) {
    if (!isFinite(t)) return '–';
    t = Math.max(0, Math.round(t));
    return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2);
  }
  function niceStep(span, n) {
    var raw = span / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p;
  }
  function timeTicks(dur) {
    var cands = [1, 2, 5, 10, 15, 20, 30, 60, 120, 300], step = 300;
    for (var i = 0; i < cands.length; i++) if (dur / cands[i] <= 8) { step = cands[i]; break; }
    var out = []; for (var t = 0; t <= dur + 1e-6; t += step) out.push(t);
    return out;
  }

  // Sound of the whole take: level, with pauses shaded and long pauses marked.
  // res: analysis; placed: pauses with words; o: {id}
  function timeline(res, placed, o) {
    o = o || {};
    var W = 760, H = 210, l = 40, r = 12, t = 14, b = 34, pw = W - l - r, ph = H - t - b, dur = Math.max(1, res.duration);
    var lo = Math.max(-80, Math.floor((res.floorDb || -70) / 10) * 10), hi = 0;
    function X(s) { return l + s / dur * pw; }
    function Y(d) { return t + ph - Math.max(0, Math.min(1, (d - lo) / (hi - lo))) * ph; }
    var s = ['<svg class="chart timeline" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Loudness over time, with pauses shaded') + '">'];
    // pauses
    (placed || []).forEach(function (p, i) {
      s.push('<rect class="pz' + (p.long ? ' long' : '') + '" data-seek="' + p.t.toFixed(2) + '" x="' + X(p.t).toFixed(1) + '" y="' + t + '" width="' + Math.max(1.5, X(p.t + p.len) - X(p.t)).toFixed(1) + '" height="' + ph + '"><title>' +
        esc((p.long ? 'Long pause' : 'Pause') + ' of ' + p.len.toFixed(1) + ' s at ' + clock(p.t) + (p.word ? ', after “' + p.word + '”' : '')) + '</title></rect>');
    });
    for (var k = 0; k <= 4; k++) {
      var dv = lo + (hi - lo) * k / 4, y = Y(dv);
      s.push('<line class="grid" x1="' + l + '" x2="' + (W - r) + '" y1="' + y.toFixed(1) + '" y2="' + y.toFixed(1) + '"/>');
    }
    s.push('<text class="tick" x="' + (l - 6) + '" y="' + (t + 10) + '" text-anchor="end">loud</text><text class="tick" x="' + (l - 6) + '" y="' + (t + ph) + '" text-anchor="end">quiet</text>');
    timeTicks(dur).forEach(function (tt) {
      s.push('<text class="tick" x="' + X(tt).toFixed(1) + '" y="' + (H - b + 18) + '" text-anchor="middle">' + clock(tt) + '</text>');
    });
    var env = res.env || [], pts = [];
    env.forEach(function (d, i) { pts.push(X(i / 10 + 0.05).toFixed(1) + ',' + Y(d).toFixed(1)); });
    if (pts.length) {
      s.push('<path class="env" d="M' + X(0.05).toFixed(1) + ',' + (t + ph) + ' L' + pts.join(' L') + ' L' + X(env.length / 10).toFixed(1) + ',' + (t + ph) + ' Z"/>');
    }
    if (isFinite(res.thr)) s.push('<line class="refline thin" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(res.thr).toFixed(1) + '" y2="' + Y(res.thr).toFixed(1) + '"><title>Below this line counts as silence</title></line>');
    s.push('<line class="playhead" x1="' + l + '" x2="' + l + '" y1="' + t + '" y2="' + (t + ph) + '" data-l="' + l + '" data-pw="' + pw + '" data-dur="' + dur + '" hidden/>');
    s.push('</svg>');
    return '<div class="chart-box">' + s.join('') + '</div>';
  }

  // Pitch of the voice over time, in semitones around the speaker's usual pitch.
  function pitch(res, o) {
    o = o || {};
    var W = 760, H = 170, l = 40, r = 12, t = 12, b = 32, pw = W - l - r, ph = H - t - b, dur = Math.max(1, res.duration), med = res.f0;
    if (!med) return '';
    function X(s) { return l + s / dur * pw; }
    function Y(st) { return t + ph / 2 - Math.max(-8, Math.min(8, st)) / 8 * ph / 2; }
    var s = ['<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Pitch of the voice over time') + '">'];
    [-8, -4, 0, 4, 8].forEach(function (v) {
      s.push('<line class="grid' + (v === 0 ? ' zero' : '') + '" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/>');
    });
    s.push('<text class="tick" x="' + (l - 6) + '" y="' + (Y(8) + 10) + '" text-anchor="end">high</text><text class="tick" x="' + (l - 6) + '" y="' + (Y(0) + 4) + '" text-anchor="end">usual</text><text class="tick" x="' + (l - 6) + '" y="' + Y(-8) + '" text-anchor="end">low</text>');
    timeTicks(dur).forEach(function (tt) { s.push('<text class="tick" x="' + X(tt).toFixed(1) + '" y="' + (H - b + 18) + '" text-anchor="middle">' + clock(tt) + '</text>'); });
    var path = [], open = false;
    (res.pitch || []).forEach(function (hz, i) {
      if (!hz) { open = false; return; }
      var st = 12 * Math.log2(hz / med);
      path.push((open ? 'L' : 'M') + X(i / 10 + 0.05).toFixed(1) + ',' + Y(st).toFixed(1)); open = true;
    });
    s.push('<path class="series-line pitch-line" d="' + path.join(' ') + '"/>');
    s.push('</svg>');
    return '<div class="chart-box">' + s.join('') + '</div>';
  }

  // Pace in each part of the take (words a minute), with the target band.
  function paceBars(parts, target, o) {
    o = o || {};
    if (!parts.length) return '';
    var W = 760, H = 210, l = 44, r = 12, t = 14, b = 34, pw = W - l - r, ph = H - t - b;
    var max = Math.max(target ? target * 1.3 : 0, parts.reduce(function (m, p) { return Math.max(m, p.wpm || 0); }, 0)) * 1.08 || 200;
    var step = niceStep(max, 4); max = Math.ceil(max / step) * step;
    function Y(v) { return t + ph - v / max * ph; }
    var bw = pw / parts.length;
    var s = ['<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Pace in each part of the talk') + '">'];
    if (target) s.push('<rect class="band" x="' + l + '" y="' + Y(target * 1.1).toFixed(1) + '" width="' + pw + '" height="' + (Y(target * 0.9) - Y(target * 1.1)).toFixed(1) + '"><title>Target pace ±10%</title></rect>');
    for (var v = 0; v <= max + 1e-6; v += step) s.push('<line class="grid" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="tick" x="' + (l - 6) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + Math.round(v) + '</text>');
    parts.forEach(function (p, i) {
      var x = l + i * bw + bw * 0.15, w = bw * 0.7, v2 = p.wpm || 0, cls = !target ? 's1' : Math.abs(v2 / target - 1) <= 0.1 ? 'ok' : Math.abs(v2 / target - 1) <= 0.2 ? 'warn' : 'bad';
      s.push('<rect class="bar-r ' + cls + '" x="' + x.toFixed(1) + '" y="' + Y(v2).toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + (t + ph - Y(v2)).toFixed(1) + '"><title>' + clock(p.a) + '–' + clock(p.b) + ': about ' + Math.round(v2) + ' words a minute</title></rect>');
      if (parts.length <= 12) s.push('<text class="tick" x="' + (x + w / 2).toFixed(1) + '" y="' + (H - b + 18) + '" text-anchor="middle">' + clock(p.a) + '</text>');
    });
    if (target) s.push('<line class="refline" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(target).toFixed(1) + '" y2="' + Y(target).toFixed(1) + '"/><text class="tick strong" x="' + (W - r) + '" y="' + (Y(target * 1.1) - 4).toFixed(1) + '" text-anchor="end">target ' + target + '</text>');
    s.push('<text class="axis-title" x="' + l + '" y="' + (t - 2) + '">words a minute</text>');
    s.push('</svg>');
    return '<div class="chart-box">' + s.join('') + '</div>';
  }

  // Progress over takes: pace (line) and score (bars).
  function trend(rows, target, o) {
    o = o || {};
    if (rows.length < 2) return '';
    var W = 760, H = 220, l = 44, r = 44, t = 18, b = 34, pw = W - l - r, ph = H - t - b;
    var max = Math.max(target ? target * 1.25 : 0, rows.reduce(function (m, x) { return Math.max(m, x.wpm || 0); }, 0)) * 1.1 || 200;
    var step = niceStep(max, 4); max = Math.ceil(max / step) * step;
    function Y(v) { return t + ph - v / max * ph; }
    function Ys(v) { return t + ph - v / 100 * ph; }
    var bw = pw / rows.length;
    function X(i) { return l + (i + 0.5) * bw; }
    var s = ['<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Pace and score in each take') + '">'];
    for (var v = 0; v <= max + 1e-6; v += step) s.push('<line class="grid" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text class="tick" x="' + (l - 6) + '" y="' + (Y(v) + 4).toFixed(1) + '" text-anchor="end">' + Math.round(v) + '</text>');
    [0, 50, 100].forEach(function (sv) { s.push('<text class="tick" x="' + (W - r + 6) + '" y="' + (Ys(sv) + 4).toFixed(1) + '">' + sv + '</text>'); });
    rows.forEach(function (x, i) {
      if (isFinite(x.score)) s.push('<rect class="bar-r score-bar" x="' + (X(i) - bw * 0.3).toFixed(1) + '" y="' + Ys(x.score).toFixed(1) + '" width="' + (bw * 0.6).toFixed(1) + '" height="' + (t + ph - Ys(x.score)).toFixed(1) + '"><title>Take ' + x.n + ': score ' + x.score + '</title></rect>');
      s.push('<text class="tick" x="' + X(i).toFixed(1) + '" y="' + (H - b + 18) + '" text-anchor="middle">' + x.n + '</text>');
    });
    if (target) s.push('<line class="refline" x1="' + l + '" x2="' + (W - r) + '" y1="' + Y(target).toFixed(1) + '" y2="' + Y(target).toFixed(1) + '"/>');
    var pts = rows.map(function (x, i) { return isFinite(x.wpm) ? X(i).toFixed(1) + ',' + Y(x.wpm).toFixed(1) : null; }).filter(Boolean);
    s.push('<polyline class="series-line" points="' + pts.join(' ') + '"/>');
    rows.forEach(function (x, i) { if (isFinite(x.wpm)) s.push('<circle class="dot" cx="' + X(i).toFixed(1) + '" cy="' + Y(x.wpm).toFixed(1) + '" r="5"><title>Take ' + x.n + ': ' + Math.round(x.wpm) + ' words a minute</title></circle>'); });
    s.push('<text class="axis-title" x="' + l + '" y="' + (t - 6) + '">words a minute (line)</text><text class="axis-title" x="' + (W - r + 4) + '" y="' + (t - 6) + '" text-anchor="end">score (bars)</text>');
    s.push('<text class="axis-title" x="' + (l + pw / 2) + '" y="' + (H - 2) + '" text-anchor="middle">take</text>');
    s.push('</svg>');
    return '<div class="chart-box">' + s.join('') + '</div>';
  }

  // Score as a ring.
  function ring(score, o) {
    o = o || {};
    var R = 44, C = 2 * Math.PI * R, v = isFinite(score) ? Math.max(0, Math.min(100, score)) : 0;
    var cls = v >= 80 ? 'ok' : v >= 60 ? 'warn' : 'bad';
    return '<svg class="ring ' + cls + '" viewBox="0 0 110 110" role="img" aria-label="Score ' + (isFinite(score) ? score : 'not available') + ' out of 100">' +
      '<circle class="ring-bg" cx="55" cy="55" r="' + R + '"/><circle class="ring-fg" cx="55" cy="55" r="' + R + '" stroke-dasharray="' + (C * v / 100).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 55 55)"/>' +
      '<text x="55" y="58" text-anchor="middle" class="ring-num">' + (isFinite(score) ? score : '–') + '</text><text x="55" y="76" text-anchor="middle" class="ring-sub">out of 100</text></svg>';
  }

  root.SECharts = { esc: esc, clock: clock, timeline: timeline, pitch: pitch, paceBars: paceBars, trend: trend, ring: ring };
})(typeof self !== 'undefined' ? self : this);
