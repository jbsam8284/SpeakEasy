/* SpeakEasy maths: reading a script, and measuring a recording from its sound alone.
   No page code here, so it can be tested on its own with Node.
   Methods: voice activity from the short-time level with an adaptive threshold; pauses as silent gaps
   of 0.25 s or more (De Jong and Bosker 2013); syllables as level peaks in voiced sound
   (after De Jong and Wempe 2009); pitch by normalised autocorrelation (after Boersma 1993). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SEMaths = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- the script ----------
  // Lines starting with # are headings; text in [square brackets] is a cue (shown, not read).
  function syllables(w) {
    w = String(w).toLowerCase().replace(/[^a-z]/g, '');
    if (!w) return 0;
    if (w.length <= 3) return 1;
    w = w.replace(/(?:[^laeiouy]es|[^laeiouy]ed|[^laeiouy]e)$/, '').replace(/^y/, '');
    var m = w.match(/[aeiouy]{1,2}/g);
    return Math.max(1, m ? m.length : 1);
  }
  var NUM_SYL = { 0: 2, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1, 7: 2, 8: 1, 9: 1 };
  function wordSyl(w) {
    if (/^[\d,.]+%?$/.test(w)) { // numbers: a rough count when read aloud
      var digits = w.replace(/\D/g, '');
      if (!digits) return 1;
      var s = 0;
      for (var i = 0; i < Math.min(digits.length, 4); i++) s += NUM_SYL[digits[i]] || 1;
      return s + (digits.length > 2 ? digits.length - 2 : 0) + (/%$/.test(w) ? 2 : 0);
    }
    return syllables(w);
  }
  function parseScript(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    var blocks = [], words = [], cues = 0, sentences = 0;
    lines.forEach(function (line) {
      var raw = line.trim();
      if (!raw) { blocks.push({ kind: 'gap' }); return; }
      if (/^#+\s*/.test(raw)) { blocks.push({ kind: 'head', text: raw.replace(/^#+\s*/, '') }); return; }
      var parts = [], re = /\[([^\]]*)\]/g, last = 0, m;
      while ((m = re.exec(raw))) {
        if (m.index > last) parts.push({ kind: 'say', text: raw.slice(last, m.index) });
        parts.push({ kind: 'cue', text: m[1].trim() }); cues++;
        last = re.lastIndex;
      }
      if (last < raw.length) parts.push({ kind: 'say', text: raw.slice(last) });
      var para = { kind: 'para', parts: [] };
      parts.forEach(function (p) {
        if (p.kind === 'cue') { para.parts.push({ kind: 'cue', text: p.text, at: words.length }); return; }
        p.text.split(/\s+/).forEach(function (tok) {
          if (!tok) return;
          var core = tok.replace(/^[^\w\d₹$£€]+|[^\w\d%]+$/g, '');
          if (!core) { para.parts.push({ kind: 'punct', text: tok }); return; }
          var end = /[.?!]["'”’)]*$/.test(tok) ? 'stop' : /[,;:—–-]["'”’)]*$/.test(tok) ? 'comma' : '';
          if (end === 'stop') sentences++;
          var w = { i: words.length, text: tok, core: core, syl: wordSyl(core), end: end };
          words.push(w);
          para.parts.push({ kind: 'word', w: w });
        });
      });
      // a line that ends without punctuation still ends a thought (lists, headings in the text)
      if (words.length && !words[words.length - 1].end && para.parts.some(function (p) { return p.kind === 'word'; })) words[words.length - 1].end = 'line';
      blocks.push(para);
    });
    var syl = words.reduce(function (s, w) { return s + w.syl; }, 0);
    if (words.length && !sentences) sentences = 1;
    return { blocks: blocks, words: words, wordCount: words.length, syl: syl, sylPerWord: words.length ? syl / words.length : 1.45, cues: cues, sentences: sentences };
  }

  // ---------- sound ----------
  // Average channels and reduce to `rate` samples a second (box filter, enough for speech level and pitch).
  function resample(chans, sr, rate) {
    var n = chans[0].length, nc = chans.length, ratio = sr / rate, out = new Float32Array(Math.floor(n / ratio)), peak = 0, clip = 0;
    for (var i = 0; i < n; i++) {
      for (var c = 0; c < nc; c++) { var a = Math.abs(chans[c][i]); if (a > peak) peak = a; if (a >= 0.99) clip++; }
    }
    for (var j = 0; j < out.length; j++) {
      var a0 = Math.floor(j * ratio), a1 = Math.max(a0 + 1, Math.floor((j + 1) * ratio)), s = 0, k = 0;
      for (var x = a0; x < a1 && x < n; x++) { for (c = 0; c < nc; c++) s += chans[c][x]; k += nc; }
      out[j] = k ? s / k : 0;
    }
    return { data: out, rate: rate, peak: peak, clipShare: clip / Math.max(1, n * nc) };
  }
  // Streaming version for the microphone: keeps a running remainder between chunks.
  function Resampler(sr, rate) { this.ratio = sr / rate; this.acc = 0; this.cnt = 0; this.pos = 0; this.peak = 0; this.clip = 0; this.n = 0; this.out = []; this.len = 0; }
  Resampler.prototype.push = function (buf) {
    var r = this.ratio, chunk = new Float32Array(Math.ceil(buf.length / r) + 2), m = 0;
    for (var i = 0; i < buf.length; i++) {
      var v = buf[i], a = v < 0 ? -v : v;
      if (a > this.peak) this.peak = a;
      if (a >= 0.99) this.clip++;
      this.acc += v; this.cnt++; this.pos += 1;
      if (this.pos >= r) { chunk[m++] = this.acc / this.cnt; this.acc = 0; this.cnt = 0; this.pos -= r; }
    }
    this.n += buf.length;
    if (m) { this.out.push(chunk.subarray(0, m)); this.len += m; }
  };
  Resampler.prototype.result = function (rate) {
    var data = new Float32Array(this.len), o = 0;
    this.out.forEach(function (c) { data.set(c, o); o += c.length; });
    return { data: data, rate: rate, peak: this.peak, clipShare: this.clip / Math.max(1, this.n) };
  };

  function pctile(arr, p) {
    if (!arr.length) return NaN;
    var a = Array.prototype.slice.call(arr).sort(function (x, y) { return x - y; });
    var k = (a.length - 1) * p, lo = Math.floor(k), hi = Math.ceil(k);
    return a[lo] + (a[hi] - a[lo]) * (k - lo);
  }
  function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return a.length ? s / a.length : NaN; }
  function sd(a) { if (a.length < 2) return 0; var m = mean(a), s = 0; for (var i = 0; i < a.length; i++) s += (a[i] - m) * (a[i] - m); return Math.sqrt(s / (a.length - 1)); }

  // Pitch of one frame by normalised autocorrelation; 0 if not voiced.
  function framePitch(x, start, N, minLag, maxLag, rate) {
    var e0 = 0, i, m = 0;
    for (i = 0; i < N; i++) m += x[start + i];
    m /= N;
    var y = new Float32Array(N + maxLag);
    for (i = 0; i < N + maxLag && start + i < x.length; i++) y[i] = x[start + i] - m;
    for (i = 0; i < N; i++) e0 += y[i] * y[i];
    if (e0 <= 1e-10) return 0;
    var best = 0, bestLag = 0, r = new Float32Array(maxLag + 2);
    for (var lag = minLag; lag <= maxLag + 1; lag++) {
      var s = 0, e1 = 0;
      for (i = 0; i < N; i++) { s += y[i] * y[i + lag]; e1 += y[i + lag] * y[i + lag]; }
      r[lag] = e1 > 0 ? s / Math.sqrt(e0 * e1) : 0;
    }
    for (lag = minLag + 1; lag <= maxLag; lag++) if (r[lag] > best && r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1]) { best = r[lag]; bestLag = lag; }
    if (best < 0.5) return 0;
    // prefer the shortest period whose peak is nearly as strong (avoids picking a multiple of the period)
    for (lag = minLag + 1; lag < bestLag; lag++) {
      if (r[lag] >= r[lag - 1] && r[lag] >= r[lag + 1] && r[lag] >= 0.88 * best) { bestLag = lag; break; }
    }
    var a = r[bestLag - 1], b = r[bestLag], c = r[bestLag + 1], den = a - 2 * b + c, shift = den !== 0 ? 0.5 * (a - c) / den : 0;
    if (!isFinite(shift) || Math.abs(shift) > 1) shift = 0;
    return rate / (bestLag + shift);
  }

  var DEF = { sens: 1, minPause: 0.25, longPause: 1.5, minWords: 0 };

  // Measure a recording. snd: {data: Float32Array, rate (16000 is best), peak, clipShare}
  function analyse(snd, opt) {
    opt = opt || {};
    var sens = opt.sens || DEF.sens, minPause = opt.minPause || DEF.minPause, longPause = opt.longPause || DEF.longPause;
    var x = snd.data, rate = snd.rate, hop = Math.round(rate * 0.01), win = Math.round(rate * 0.025);
    var nf = Math.max(0, Math.floor((x.length - win) / hop) + 1), db = new Float32Array(nf);
    for (var f = 0; f < nf; f++) {
      var s = 0, o = f * hop;
      for (var i = 0; i < win; i++) { var v = x[o + i]; s += v * v; }
      db[f] = 10 * Math.log10(s / win + 1e-12);
    }
    var res = { duration: x.length / rate, frames: nf, hop: 0.01 };
    if (nf < 20) { res.noSpeech = true; return res; }
    var floor = pctile(db, 0.10), loud = pctile(db, 0.97);
    res.floorDb = floor; res.loudDb = loud;
    var spread = loud - floor;
    if (spread < 12 || loud < -62) { res.noSpeech = true; res.reason = loud < -62 ? 'quiet' : 'flat'; return res; }
    var thrOn = Math.min(loud - 10, Math.max(floor + 9, loud - 30 * sens)), thrOff = thrOn - 4;
    // voice activity with hysteresis
    var vad = new Uint8Array(nf), on = false;
    for (f = 0; f < nf; f++) { if (!on && db[f] > thrOn) on = true; else if (on && db[f] < thrOff) on = false; vad[f] = on ? 1 : 0; }
    // bridge very short silences (stops inside words), drop very short bursts (clicks)
    function runs(arr, val) { var out = [], st = -1; for (var k = 0; k <= arr.length; k++) { var cur = k < arr.length ? arr[k] : (val ? 0 : 1); if (cur === val && st < 0) st = k; else if (cur !== val && st >= 0) { out.push([st, k]); st = -1; } } return out; }
    runs(vad, 0).forEach(function (r) { if (r[0] > 0 && r[1] < nf && r[1] - r[0] < 12) for (var k = r[0]; k < r[1]; k++) vad[k] = 1; });
    runs(vad, 1).forEach(function (r) { if (r[1] - r[0] < 6) for (var k = r[0]; k < r[1]; k++) vad[k] = 0; });
    var segs = runs(vad, 1).map(function (r) { return { s: r[0] * 0.01, e: r[1] * 0.01 + 0.015 }; });
    if (!segs.length) { res.noSpeech = true; res.reason = 'flat'; return res; }
    var t0 = segs[0].s, t1 = segs[segs.length - 1].e;
    var pauses = [];
    for (var g = 1; g < segs.length; g++) {
      var len = segs[g].s - segs[g - 1].e;
      if (len >= minPause) pauses.push({ t: segs[g - 1].e, len: len, long: len >= longPause });
    }
    var talk = t1 - t0, pauseTime = pauses.reduce(function (a, p) { return a + p.len; }, 0);
    // phrases = speech between pauses
    var phrases = [], ps = t0;
    pauses.forEach(function (p) { phrases.push({ s: ps, e: p.t }); ps = p.t + p.len; });
    phrases.push({ s: ps, e: t1 });

    // pitch every 10 ms at 8 kHz-equivalent work: use a decimated copy for speed
    var dec = rate >= 16000 ? Math.floor(rate / 8000) : 1, pr = rate / dec, xd = x;
    if (dec > 1) { xd = new Float32Array(Math.floor(x.length / dec)); for (i = 0; i < xd.length; i++) { var a = 0; for (var k2 = 0; k2 < dec; k2++) a += x[i * dec + k2]; xd[i] = a / dec; } }
    var N = Math.round(pr * 0.04), minLag = Math.floor(pr / 420), maxLag = Math.ceil(pr / 65);
    var f0 = new Float32Array(nf);
    for (f = 0; f < nf; f++) {
      if (!vad[f] || db[f] < thrOn - 2) continue;
      var st = Math.round((f * hop + win / 2) / dec - N / 2);
      if (st < 0 || st + N + maxLag + 1 >= xd.length) continue;
      f0[f] = framePitch(xd, st, N, minLag, maxLag, pr);
    }
    // clean the pitch track: median-of-5 and fold octave jumps toward the median
    var voicedF0 = []; for (f = 0; f < nf; f++) if (f0[f] > 0) voicedF0.push(f0[f]);
    var med = voicedF0.length ? pctile(voicedF0, 0.5) : 0;
    if (med) {
      for (f = 0; f < nf; f++) {
        if (!f0[f]) continue;
        var ratio = f0[f] / med;
        if (ratio > 1.75) f0[f] /= 2; else if (ratio < 0.58) f0[f] *= 2;
      }
      var f0b = new Float32Array(nf);
      for (f = 0; f < nf; f++) {
        if (!f0[f]) continue;
        var w5 = []; for (var q = f - 2; q <= f + 2; q++) if (q >= 0 && q < nf && f0[q]) w5.push(f0[q]);
        f0b[f] = w5.length >= 3 ? pctile(w5, 0.5) : 0;
      }
      f0 = f0b;
    }
    var semis = [], pv = 0;
    for (f = 0; f < nf; f++) if (f0[f] > 0) { pv++; }
    var medF0 = 0;
    if (pv) { var ff = []; for (f = 0; f < nf; f++) if (f0[f] > 0) ff.push(f0[f]); medF0 = pctile(ff, 0.5); ff.forEach(function (h) { semis.push(12 * Math.log2(h / medF0)); }); }
    var voicedShare = pv / Math.max(1, vad.reduce(function (a, b) { return a + b; }, 0));

    // syllable nuclei: level peaks (smoothed) in voiced sound with a dip of 2 dB or more between them
    var sm = new Float32Array(nf);
    for (f = 0; f < nf; f++) { var acc = 0, cnt = 0; for (q = f - 1; q <= f + 1; q++) if (q >= 0 && q < nf) { acc += db[q]; cnt++; } sm[f] = acc / cnt; }
    var usePitch = voicedShare > 0.25, peaks = [];
    var minPeak = Math.max(thrOn + 3, loud - 28);
    for (f = 2; f < nf - 2; f++) {
      if (!vad[f] || sm[f] < minPeak) continue;
      if (!(sm[f] >= sm[f - 1] && sm[f] > sm[f + 1])) continue;
      if (usePitch) { var vv = false; for (q = f - 3; q <= f + 3; q++) if (q >= 0 && q < nf && f0[q] > 0) { vv = true; break; } if (!vv) continue; }
      if (peaks.length) {
        var pf = peaks[peaks.length - 1], lowest = Infinity;
        for (q = pf; q <= f; q++) if (sm[q] < lowest) lowest = sm[q];
        var gap = f - pf;
        if (gap < 7 || Math.min(sm[pf], sm[f]) - lowest < 1.25) { // too close or no real dip: keep the louder one
          if (sm[f] > sm[pf]) peaks[peaks.length - 1] = f;
          continue;
        }
      }
      peaks.push(f);
    }
    var nuclei = peaks.map(function (p) { return Math.round(p) / 100; });

    // level of the voice
    var vdb = []; for (f = 0; f < nf; f++) if (vad[f]) vdb.push(db[f]);
    var phraseDb = [], endDrops = [];
    phrases.forEach(function (p) {
      var a0 = Math.round(p.s * 100), a1 = Math.round(p.e * 100), all = [];
      for (var k = a0; k < a1 && k < nf; k++) if (vad[k]) all.push(db[k]);
      if (all.length < 30) return;
      var m = pctile(all, 0.8);
      phraseDb.push(m);
      if (p.e - p.s >= 1.0) {
        var tail = []; for (k = Math.max(a0, a1 - 35); k < a1 && k < nf; k++) if (vad[k]) tail.push(db[k]);
        var head = all.slice(0, Math.max(1, all.length - tail.length));
        if (tail.length >= 8) endDrops.push(pctile(tail, 0.8) - pctile(head, 0.8));
      }
    });
    var levelMean = pctile(vdb, 0.8);

    // envelope and pitch at 10 points a second, for charts
    var env = [], pitch = [];
    for (var b = 0; b * 10 < nf; b++) {
      var mx = -120, ps2 = [];
      for (q = b * 10; q < b * 10 + 10 && q < nf; q++) { if (db[q] > mx) mx = db[q]; if (f0[q] > 0) ps2.push(f0[q]); }
      env.push(Math.round(Math.max(-90, mx)));
      pitch.push(ps2.length >= 3 ? Math.round(pctile(ps2, 0.5)) : 0);
    }

    res.t0 = t0; res.t1 = t1; res.talk = talk; res.pauseTime = pauseTime; res.speaking = talk - pauseTime;
    res.leadIn = t0; res.tail = res.duration - t1;
    res.pauses = pauses.map(function (p) { return { t: +p.t.toFixed(2), len: +p.len.toFixed(2) }; });
    res.longPauses = pauses.filter(function (p) { return p.len >= longPause; }).length;
    res.phrases = phrases.length;
    res.syl = nuclei.length; res.nuclei = nuclei;
    res.sylRate = res.speaking > 0 ? nuclei.length / res.speaking : NaN; // articulation rate, syllables a second
    res.levelDb = levelMean; res.levelSd = sd(phraseDb); res.endDrop = endDrops.length ? mean(endDrops) : 0;
    res.peak = snd.peak; res.clipShare = snd.clipShare || 0;
    res.f0 = medF0; res.f0Sd = semis.length > 20 ? sd(semis) : NaN;
    res.f0Range = semis.length > 20 ? pctile(semis, 0.9) - pctile(semis, 0.1) : NaN;
    res.voicedShare = voicedShare;
    res.env = env; res.pitch = pitch;
    res.thr = thrOn;
    return res;
  }

  // ---------- reading the measurements against a script ----------
  // Map a time to a word of the script through the syllables heard before that time.
  function wordAt(res, script, t) {
    if (!script || !script.wordCount || !res.syl) return null;
    var k = 0; while (k < res.nuclei.length && res.nuclei[k] < t) k++;
    var target = k / res.syl * script.syl, acc = 0;
    for (var i = 0; i < script.words.length; i++) { acc += script.words[i].syl; if (acc >= target - 0.5) return script.words[i]; }
    return script.words[script.words.length - 1];
  }
  // Place each pause in the script: scale the syllables heard before it to the script's syllables,
  // then move it to the nearest punctuation or line end if that is close, keeping the order.
  function placePauses(res, sc) {
    var breaks = [], acc = 0;
    sc.words.forEach(function (w) { acc += w.syl; if (w.end) breaks.push({ pos: acc, w: w }); });
    var ratio = res.syl ? sc.syl / res.syl : 1, tol = sc.syl < 80 ? 3 : 5;
    var lastPos = 0, baseK = 0, basePos = 0, out = [];
    res.pauses.forEach(function (p) {
      var k = 0; while (k < res.nuclei.length && res.nuclei[k] < p.t + 0.05) k++;
      // mostly the overall count, partly the count since the last pause placed at a break
      var local = basePos + (k - baseK) * ratio, glob = k * ratio;
      var est = 0.3 * local + 0.7 * glob, best = null;
      breaks.forEach(function (b) { if (b.pos > lastPos && Math.abs(b.pos - est) <= tol && (!best || Math.abs(b.pos - est) < Math.abs(best.pos - est))) best = b; });
      if (best) { lastPos = basePos = best.pos; baseK = k; out.push({ w: best.w, atBreak: true }); return; }
      var target = Math.max(est, lastPos + 0.5), a = 0, w = sc.words[sc.words.length - 1];
      for (var i = 0; i < sc.words.length; i++) { a += sc.words[i].syl; if (a >= target - 0.5) { w = sc.words[i]; lastPos = a; break; } }
      out.push({ w: w, atBreak: !!w.end });
    });
    return out;
  }
  // Pace over time: split the talk into parts and give syllables a second for each.
  function paceParts(res, parts) {
    if (!res.talk) return [];
    var n = parts || Math.max(3, Math.min(10, Math.round(res.talk / 15))), out = [];
    for (var i = 0; i < n; i++) {
      var a = res.t0 + res.talk * i / n, b = res.t0 + res.talk * (i + 1) / n, syl = 0, pz = 0;
      res.nuclei.forEach(function (t) { if (t >= a && t < b) syl++; });
      res.pauses.forEach(function (p) { var s = Math.max(a, p.t), e = Math.min(b, p.t + p.len); if (e > s) pz += e - s; });
      out.push({ a: a, b: b, syl: syl, rate: syl / (b - a), artic: (b - a - pz) > 0.5 ? syl / (b - a - pz) : NaN });
    }
    return out;
  }

  // Full reading of one take against the script and the targets.
  // tk: {res, whole}; sc: parseScript(); tg: {wpm, sec, longPause}
  function evaluate(res, sc, tg, whole) {
    var out = { ok: !res.noSpeech };
    if (res.noSpeech) return out;
    var spw = sc && sc.wordCount ? sc.sylPerWord : 1.45;
    var estWords = res.syl / spw;
    var useScript = !!(sc && sc.wordCount && whole);
    var words = useScript ? sc.wordCount : estWords;
    out.words = words; out.wordsFromScript = useScript; out.estWords = estWords;
    out.wpm = res.talk > 0 ? words / (res.talk / 60) : NaN;
    out.artic = res.speaking > 0 ? words / (res.speaking / 60) : NaN; // words a minute while sounding
    out.coverage = sc && sc.syl ? res.syl / sc.syl : NaN;
    out.pausesPerMin = res.talk > 0 ? res.pauses.length / (res.talk / 60) : NaN;
    out.wordsPerRun = words / (res.pauses.length + 1);
    out.pauseShare = res.talk > 0 ? res.pauseTime / res.talk : NaN;
    out.meanPause = res.pauses.length ? res.pauseTime / res.pauses.length : 0;
    // where the pauses fall in the script (only when the whole script was read)
    var placed = [], atBreak = 0, midSent = 0, longP = tg.longPause || DEF.longPause;
    if (useScript && res.syl >= 5) {
      placePauses(res, sc).forEach(function (m, i) {
        var p = res.pauses[i], w = m.w;
        if (m.atBreak) atBreak++; else midSent++;
        placed.push({ t: p.t, len: p.len, word: w ? w.core : '', wi: w ? w.i : -1, atBreak: m.atBreak, long: p.len >= longP });
      });
    } else res.pauses.forEach(function (p) { placed.push({ t: p.t, len: p.len, word: '', wi: -1, atBreak: null, long: p.len >= longP }); });
    out.placed = placed; out.atBreak = atBreak; out.midSent = midSent;
    out.breakShare = atBreak + midSent ? atBreak / (atBreak + midSent) : NaN;
    out.longCount = placed.filter(function (p) { return p.long; }).length;
    out.cues = sc ? sc.cues : 0;
    out.longExtra = Math.max(0, out.longCount - out.cues);

    // scorecard: good 1, check 0.6, work on 0.2
    var card = [];
    function grade(v, goodLo, goodHi, warnLo, warnHi) { if (!isFinite(v)) return null; if (v >= goodLo && v <= goodHi) return 'good'; if (v >= warnLo && v <= warnHi) return 'warn'; return 'bad'; }
    if (tg.sec) card.push({ key: 'time', g: grade(res.talk / tg.sec, 0.9, 1.1, 0.8, 1.2) });
    if (tg.wpm) card.push({ key: 'pace', g: grade(out.wpm / tg.wpm, 0.9, 1.1, 0.8, 1.2) });
    card.push({ key: 'pauses', g: grade(out.wordsPerRun, 4, 16, 2.5, 25) });
    card.push({ key: 'long', g: out.longExtra <= 1 ? 'good' : out.longExtra <= 3 ? 'warn' : 'bad' });
    if (isFinite(out.breakShare) && atBreak + midSent >= 3) card.push({ key: 'place', g: grade(out.breakShare, 0.6, 1, 0.4, 1) });
    if (isFinite(res.f0Sd)) card.push({ key: 'voice', g: grade(res.f0Sd, 2.2, 99, 1.4, 99) });
    var vol = res.levelDb < -42 || res.clipShare > 0.002 || res.endDrop < -8 ? 'bad' : (res.levelDb < -36 || res.clipShare > 0.0003 || res.endDrop < -5 || res.levelSd > 5) ? 'warn' : 'good';
    card.push({ key: 'volume', g: vol });
    card = card.filter(function (c) { return c.g; });
    var pts = { good: 1, warn: 0.6, bad: 0.2 }, sum = 0;
    card.forEach(function (c) { sum += pts[c.g]; });
    out.card = card; out.score = card.length ? Math.round(sum / card.length * 100) : NaN;
    return out;
  }

  // ---------- WAV ----------
  function wav16(data, rate) {
    var n = data.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    function s(o, t) { for (var i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); }
    s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVE'); s(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true);
    for (var i = 0; i < n; i++) { var x = Math.max(-1, Math.min(1, data[i])); v.setInt16(44 + i * 2, x < 0 ? x * 32768 : x * 32767, true); }
    return buf;
  }

  return { syllables: syllables, wordSyl: wordSyl, parseScript: parseScript, resample: resample, Resampler: Resampler, analyse: analyse, evaluate: evaluate,
    wordAt: wordAt, placePauses: placePauses, paceParts: paceParts, pctile: pctile, mean: mean, sd: sd, wav16: wav16, DEF: DEF };
});
