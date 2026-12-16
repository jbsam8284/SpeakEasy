/* SpeakEasy app: screens, teleprompter, recording, saving and reports.
   The sound measurements live in speech.js, the charts in charts.js, the practice scripts in templates.js. */
(function () {
  'use strict';

  var M = window.SEMaths, D = window.SEData, C = window.SECharts, esc = C.esc, clock = C.clock;
  var STORE = 'se-practices-v1', THEME = 'se-theme', RATE = 16000;
  var MAX_TAKES = 30, KEEP_AUDIO = 6, MAX_REC = 15 * 60, MAX_SCRIPT = 20000;
  var main = document.getElementById('main');
  var STEPS = [['script', 'Script'], ['practice', 'Practise'], ['results', 'Results'], ['takes', 'Takes'], ['report', 'Report']];
  var current = { d: null, step: null };

  // ---------- saving ----------
  var items = load();
  function load() {
    try {
      var a = JSON.parse(localStorage.getItem(STORE) || '[]');
      return Array.isArray(a) ? a.map(clean).filter(Boolean) : [];
    } catch (e) { return []; }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(items)); }
    catch (e) { toast('This device has no room to save more. Delete old takes, or save the practice as a file.'); }
  }
  var saveTimer = null;
  function touch(d) { d.updated = new Date().toISOString(); clearTimeout(saveTimer); saveTimer = setTimeout(save, 300); }
  function find(id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i]; return null; }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
  function str(v, max, d) { return typeof v === 'string' ? v.slice(0, max) : (d || ''); }
  function num(v, d, lo, hi) { if (typeof v !== 'number' || !isFinite(v)) return d; return Math.min(hi, Math.max(lo, v)); }
  function pick(v, list, d) { return list.indexOf(v) >= 0 ? v : d; }
  function numArr(a, max, lo, hi, dp) {
    if (!Array.isArray(a)) return [];
    var f = Math.pow(10, dp || 0);
    return a.slice(0, max).map(function (v) { return typeof v === 'number' && isFinite(v) ? Math.round(Math.min(hi, Math.max(lo, v)) * f) / f : 0; });
  }
  var RES_NUM = ['duration', 'floorDb', 'loudDb', 't0', 't1', 'talk', 'pauseTime', 'speaking', 'leadIn', 'tail', 'longPauses', 'phrases', 'syl', 'sylRate', 'levelDb', 'levelSd', 'endDrop', 'peak', 'clipShare', 'f0', 'f0Sd', 'f0Range', 'voicedShare', 'thr'];
  function cleanRes(r) {
    r = r || {};
    var o = { noSpeech: !!r.noSpeech, reason: str(r.reason, 20) };
    RES_NUM.forEach(function (k) { o[k] = typeof r[k] === 'number' && isFinite(r[k]) ? r[k] : NaN; });
    o.duration = num(r.duration, 0, 0, MAX_REC + 60);
    var n = Math.ceil(o.duration * 10) + 2;
    o.env = numArr(r.env, n, -120, 10, 0); o.pitch = numArr(r.pitch, n, 0, 1000, 0);
    o.nuclei = numArr(r.nuclei, 20000, 0, o.duration, 2);
    o.pauses = (Array.isArray(r.pauses) ? r.pauses : []).slice(0, 3000).map(function (p) { return { t: num(p && p.t, 0, 0, o.duration), len: num(p && p.len, 0, 0, o.duration) }; });
    return o;
  }
  function compactRes(r) {
    var o = {};
    RES_NUM.forEach(function (k) { if (typeof r[k] === 'number' && isFinite(r[k])) o[k] = Math.round(r[k] * 10000) / 10000; });
    o.noSpeech = !!r.noSpeech; if (r.reason) o.reason = r.reason;
    o.env = r.env || []; o.pitch = r.pitch || []; o.nuclei = r.nuclei || []; o.pauses = r.pauses || [];
    return o;
  }
  function clean(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var Df = D.DEFAULTS, d = {};
    d.id = typeof raw.id === 'string' && /^[a-z0-9]{4,20}$/.test(raw.id) ? raw.id : uid();
    d.title = str(raw.title, 120, 'Speaking practice') || 'Speaking practice';
    d.template = str(raw.template, 20, 'custom');
    d.guide = str(raw.guide, 1200);
    d.created = str(raw.created, 40, new Date().toISOString());
    d.updated = str(raw.updated, 40, d.created);
    d.example = !!raw.example; d.hideExample = !!raw.hideExample;
    d.script = str(raw.script, MAX_SCRIPT);
    d.wpm = Math.round(num(raw.wpm, Df.wpm, 60, 260));
    d.sec = Math.round(num(raw.sec, Df.sec, 10, MAX_REC));
    d.longPause = pick(raw.longPause, [1, 1.2, 1.5, 2, 3], Df.longPause);
    d.sens = pick(raw.sens, [0.8, 1, 1.25], Df.sens);
    var p = raw.prompter || {}, pd = Df.prompter;
    d.prompter = { mode: pick(p.mode, ['steady', 'voice', 'hand'], pd.mode), size: pick(p.size, [26, 34, 44, 56], pd.size), mirror: !!p.mirror,
      countdown: pick(p.countdown, [0, 3, 5], pd.countdown), record: typeof p.record === 'boolean' ? p.record : pd.record };
    d.takes = (Array.isArray(raw.takes) ? raw.takes : []).slice(-MAX_TAKES).map(function (t) {
      t = t || {};
      return { id: typeof t.id === 'string' && /^[a-z0-9]{4,20}$/.test(t.id) ? t.id : uid(), n: Math.round(num(t.n, 1, 1, 9999)), date: str(t.date, 40, d.created),
        source: pick(t.source, ['mic', 'file'], 'mic'), name: str(t.name, 120), whole: t.whole !== false, audio: !!t.audio, res: cleanRes(t.res) };
    });
    d.sel = str(raw.sel, 20);
    return d;
  }
  function fromTemplate(t) {
    var now = new Date().toISOString(), Df = D.DEFAULTS;
    return clean({ id: uid(), title: t.id === 'custom' ? 'My speech' : t.title, template: t.id, guide: t.guide, created: now, updated: now, example: t.id !== 'custom',
      script: t.script, wpm: t.wpm, sec: t.sec, longPause: t.longPause, sens: Df.sens, prompter: Df.prompter, takes: [] });
  }

  // ---------- recordings (kept in the browser's own database) ----------
  var dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('none')); return; }
      var rq = indexedDB.open('speakeasy', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('audio'); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
    return dbP;
  }
  function idb(mode, fn) {
    return db().then(function (x) {
      return new Promise(function (res, rej) {
        var tx = x.transaction('audio', mode), st = tx.objectStore('audio'), out = fn(st);
        tx.oncomplete = function () { res(out && out.result); };
        tx.onerror = function () { rej(tx.error); };
        tx.onabort = function () { rej(tx.error); };
      });
    });
  }
  function audioPut(id, blob) { return idb('readwrite', function (s) { s.put(blob, id); }); }
  function audioGet(id) { return idb('readonly', function (s) { return s.get(id); }); }
  function audioDel(id) { return idb('readwrite', function (s) { s.delete(id); }).catch(function () {}); }
  function pruneAudio(d) {
    var withAudio = d.takes.filter(function (t) { return t.audio; });
    withAudio.slice(0, Math.max(0, withAudio.length - KEEP_AUDIO)).forEach(function (t) { t.audio = false; audioDel(t.id); });
  }

  // ---------- helpers ----------
  function go(h) { if (location.hash === h) route(); else location.hash = h; }
  function n0(v) { return isFinite(v) ? Math.round(v).toLocaleString('en-IN') : '–'; }
  function n1(v) { return isFinite(v) ? (Math.round(v * 10) / 10).toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '–'; }
  function plural(n, one, many) { return n0(n) + ' ' + (n === 1 ? one : many); }
  function slug(s) { return (s || 'speaking-practice').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'speaking-practice'; }
  function dateText(iso) { try { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } }
  function dateTime(iso) { try { var x = new Date(iso); return x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + x.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }); } catch (e) { return ''; } }
  function q(s) { return '“' + s + '”'; }
  function listPlain(arr) { if (arr.length <= 1) return arr.join(''); return arr.slice(0, -1).join(', ') + ' and ' + arr[arr.length - 1]; }
  function secWords(s) {
    s = Math.round(s);
    if (s < 60) return plural(s, 'second', 'seconds');
    var m = Math.floor(s / 60), r = s % 60;
    return plural(m, 'minute', 'minutes') + (r ? ' ' + plural(r, 'second', 'seconds') : '');
  }
  function toast(msg, ms) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast.timer); toast.timer = setTimeout(function () { t.hidden = true; }, ms || 4200);
  }
  function download(name, data, type) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function csv(rows) {
    return '﻿' + rows.map(function (r) {
      return r.map(function (c) { c = c == null ? '' : String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',');
    }).join('\r\n');
  }
  function seg(path, cur, opts) {
    return '<div class="seg" role="group">' + opts.map(function (o) {
      return '<button type="button" data-set="' + esc(path) + '" data-val="' + esc(JSON.stringify(o[0])) + '" aria-pressed="' + (o[0] === cur) + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div>';
  }
  function plainBox(sentences, title) {
    return '<div class="plain-words"><p class="eyebrow">' + esc(title || 'In plain words') + '</p>' + sentences.map(function (s) { return '<p>' + s + '</p>'; }).join('') + '</div>';
  }
  function tiles(list) {
    return '<div class="tiles">' + list.map(function (t) {
      return '<div class="tile ' + (t.cls || '') + '"><span class="t-label">' + esc(t.label) + '</span><span class="t-value">' + esc(t.value) + '</span>' + (t.sub ? '<span class="t-sub">' + esc(t.sub) + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  }

  // ---------- reading a take ----------
  var scriptCache = { text: null, sc: null };
  function script(d) {
    if (scriptCache.text !== d.script) { scriptCache.text = d.script; scriptCache.sc = M.parseScript(d.script); }
    return scriptCache.sc;
  }
  function targets(d) { return { wpm: d.wpm, sec: d.sec, longPause: d.longPause }; }
  function evalTake(d, t) {
    var key = t.id + '|' + d.wpm + '|' + d.sec + '|' + d.longPause + '|' + t.whole + '|' + d.script.length + '|' + (t.res.syl || 0);
    if (t._k === key && t._ev) return t._ev;
    var sc = script(d), ev = M.evaluate(t.res, sc, targets(d), t.whole && sc.wordCount > 0);
    if (ev.ok) {
      var parts = M.paceParts(t.res), spw = sc.wordCount ? sc.sylPerWord : 1.4, adj = ev.wordsFromScript && t.res.syl ? sc.syl / t.res.syl : 1;
      parts.forEach(function (p) { p.wpm = p.rate * 60 / spw * adj; });
      ev.parts = parts;
    }
    Object.defineProperty(t, '_ev', { value: ev, writable: true, configurable: true, enumerable: false });
    Object.defineProperty(t, '_k', { value: key, writable: true, configurable: true, enumerable: false });
    return ev;
  }
  function selTake(d) {
    if (!d.takes.length) return null;
    for (var i = 0; i < d.takes.length; i++) if (d.takes[i].id === d.sel) return d.takes[i];
    return d.takes[d.takes.length - 1];
  }
  function takeName(t) { return 'Take ' + t.n + (t.source === 'file' && t.name ? ' (' + t.name + ')' : '') + ' · ' + dateTime(t.date); }

  var CRIT = {
    time: ['Time', 'Finish close to the target time.'],
    pace: ['Pace', 'Speak at about the target pace.'],
    pauses: ['Pausing', 'Pause every few words, not too often and not too rarely.'],
    long: ['Long pauses', 'Avoid long gaps where the listener waits.'],
    place: ['Where you paused', 'Pause at full stops, commas and line ends.'],
    voice: ['Voice variety', 'Let your pitch rise and fall so you do not sound flat.'],
    volume: ['Volume', 'Keep a clear, steady volume to the end of each phrase.']
  };
  var GRADE = { good: ['Good', 'good'], warn: ['Check', 'warn'], bad: ['Work on this', 'bad'] };

  function paceTrend(ev) {
    var p = ev.parts || [];
    if (p.length < 3) return null;
    var k = Math.max(1, Math.floor(p.length / 3)), a = 0, b = 0, na = 0, nb = 0;
    p.slice(0, k).forEach(function (x) { if (x.syl > 3) { a += x.wpm; na++; } });
    p.slice(-k).forEach(function (x) { if (x.syl > 3) { b += x.wpm; nb++; } });
    if (!na || !nb) return null;
    a /= na; b /= nb;
    return { first: a, last: b, change: b / a - 1 };
  }
  // The feedback in plain words: one sentence for each thing measured, and one tip.
  function feedback(d, t) {
    var r = t.res, ev = evalTake(d, t), sc = script(d), out = { lines: [], tip: '', grades: {} };
    if (!ev.ok) {
      out.lines.push(r.reason === 'quiet' ? 'SpeakEasy could hardly hear anything in this take. Check that the right microphone is on and not muted, and move closer to it.' :
        'SpeakEasy could not tell speech from silence in this take: the sound stayed at about the same level throughout. Record again in a quieter place, closer to the microphone.');
      return out;
    }
    ev.card.forEach(function (c) { out.grades[c.key] = c.g; });
    var about = ev.wordsFromScript ? '' : 'about ';
    var wsrc = ev.wordsFromScript ? 'the ' + n0(sc.wordCount) + ' words of the script' : 'about ' + n0(ev.estWords) + ' words, estimated from the syllables SpeakEasy heard';
    // time
    var diff = r.talk - d.sec;
    out.lines.push('You spoke for <strong>' + clock(r.talk) + '</strong> against a target of ' + clock(d.sec) + (Math.abs(diff) <= d.sec * 0.1 ? ', which is about right.' :
      diff > 0 ? ': ' + secWords(diff) + ' too long.' : ': ' + secWords(-diff) + ' short.'));
    // pace
    var ratio = ev.wpm / d.wpm;
    out.lines.push('Your pace was ' + about + '<strong>' + n0(ev.wpm) + ' words a minute</strong> (' + wsrc + '). The target is ' + d.wpm + ', so you were ' +
      (Math.abs(ratio - 1) <= 0.1 ? 'on target.' : ratio > 1 ? Math.round((ratio - 1) * 100) + '% too fast.' : Math.round((1 - ratio) * 100) + '% too slow.'));
    var tr = paceTrend(ev);
    if (tr && Math.abs(tr.change) >= 0.15) out.lines.push('You ' + (tr.change > 0 ? 'sped up' : 'slowed down') + ' as you went on, from about ' + n0(tr.first) + ' to ' + n0(tr.last) + ' words a minute' + (tr.change > 0 ? ', which often happens when nerves take over.' : '.'));
    else if (tr) out.lines.push('Your pace stayed steady from start to finish.');
    // pauses
    var np = r.pauses.length;
    if (!np) out.lines.push('You did not pause at all (no silence of a quarter of a second or more). Listeners need short pauses to follow you.');
    else out.lines.push('You paused <strong>' + plural(np, 'time', 'times') + '</strong>, about once every ' + n0(ev.wordsPerRun) + ' words' +
      (ev.wordsPerRun < 4 ? ', which is very often and can sound hesitant.' : ev.wordsPerRun > 16 ? ', which is not often enough: take a breath at each full stop.' : ', which gives listeners time to follow.'));
    if (ev.atBreak + ev.midSent >= 3) {
      var mids = ev.placed.filter(function (p) { return !p.atBreak && p.word; }).map(function (p) { return q(p.word); });
      out.lines.push(n0(ev.atBreak) + ' of these pauses came at a full stop, comma or line end, where a pause helps the listener' +
        (ev.midSent ? '; ' + n0(ev.midSent) + ' came in the middle of a phrase' + (mids.length ? ', for example after ' + listPlain(mids.slice(0, 3)) : '') + '.' : '.'));
    }
    var longs = ev.placed.filter(function (p) { return p.long; });
    if (longs.length) {
      out.lines.push('There ' + (longs.length === 1 ? 'was one long pause' : 'were ' + longs.length + ' long pauses') + ' (' + n1(d.longPause) + ' seconds or more)' +
        (longs[0].word ? ': ' + listPlain(longs.slice(0, 3).map(function (p) { return 'after ' + q(p.word) + ' at ' + clock(p.t); })) + (longs.length > 3 ? ' and others' : '') : '') + '.' +
        (ev.cues ? ' Your script has ' + plural(ev.cues, 'cue', 'cues') + ', so ' + (ev.cues === 1 ? 'one long pause is' : 'up to ' + ev.cues + ' long pauses are') + ' expected.' : ''));
    } else out.lines.push('There were no long pauses of ' + n1(d.longPause) + ' seconds or more.');
    // voice
    if (isFinite(r.f0Sd)) {
      out.lines.push('Your voice moved up and down by about <strong>' + n1(r.f0Sd) + ' semitones</strong> on average around its usual pitch of ' + n0(r.f0) + ' Hz' +
        (r.f0Sd >= 2.2 ? ', which sounds lively and natural.' : r.f0Sd >= 1.4 ? ', which is a little flat.' : ', which sounds flat (monotone).'));
    }
    // volume
    var vol = [];
    if (r.levelDb < -36) vol.push('The recording is quiet; move closer to the microphone or speak up.');
    if (r.clipShare > 0.0003) vol.push('Some parts were too loud for the microphone and may sound distorted; hold it a little further away.');
    if (r.endDrop < -5) vol.push('Your voice dropped by about ' + n0(-r.endDrop) + ' decibels at the ends of phrases, so the last words may be hard to hear.');
    if (r.levelSd > 5) vol.push('Your loudness changed a lot from phrase to phrase.');
    out.lines.push(vol.length ? vol.join(' ') : 'Your volume was clear and steady, including at the ends of phrases.');
    if (sc.wordCount && t.whole && isFinite(ev.coverage) && ev.coverage < 0.7) out.lines.push('SpeakEasy heard far fewer syllables than the script has. If you left parts out, untick “I read the whole script” so the pace is estimated from the sound.');
    // one tip: the weakest point
    var order = ['pace', 'time', 'pauses', 'place', 'long', 'voice', 'volume'], worst = null;
    ['bad', 'warn'].some(function (g) { return order.some(function (k) { if (out.grades[k] === g) { worst = k; return true; } return false; }); });
    var TIPS = {
      pace: ratio > 1 ? 'Slow down: read the next take with the teleprompter at ' + d.wpm + ' words a minute and stay with it, pausing at every full stop.' : 'Pick up the pace a little: practise with the teleprompter at ' + d.wpm + ' words a minute and keep up with the reading line.',
      time: diff > 0 ? 'You ran over time. Cut a sentence you do not need, or speed up the parts the listener already knows.' : 'You finished early. Slow down for the important points and give each one a short pause.',
      pauses: ev.wordsPerRun < 4 ? 'Read each phrase in one breath. Mark the script with a slash where you will breathe, and do not stop between those marks.' : 'Breathe at every full stop. A pause of half a second feels long to you but sounds natural to the listener.',
      place: 'Move your pauses to the punctuation. Pausing in the middle of a phrase breaks the meaning; pausing at a comma or full stop helps it.',
      long: 'Long gaps usually mean a lost place or a search for words. Read the script twice before recording, and look ahead on the teleprompter.',
      voice: 'Stress the key word in each sentence by raising your pitch on it, and let your voice fall at the end of each statement.',
      volume: r.endDrop < -5 ? 'Keep enough breath for the last words of each sentence: they often carry the point.' : r.levelDb < -36 ? 'Sit closer to the microphone, about a hand’s width away, and speak to the back of the room.' : 'Keep the microphone at the same distance throughout and speak at an even level.'
    };
    out.tip = worst ? TIPS[worst] : 'Everything measured is on target. Try the same script without the teleprompter, or raise the target pace a little.';
    out.worst = worst;
    return out;
  }
  function headlineOf(d, t) {
    var ev = evalTake(d, t);
    if (!ev.ok) return 'No speech found';
    return clock(t.res.talk) + ' · ' + n0(ev.wpm) + ' words a minute · score ' + ev.score;
  }

  window.SEApp = { feedback: feedback, evalTake: evalTake }; // for tests
  // (screens follow)
  // ---------- screens ----------
  function route() {
    stopEverything();
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    window.scrollTo(0, 0);
    if (parts[0] === 'p' && parts[1]) {
      var d = find(parts[1]);
      if (!d) { go('#/'); return; }
      var step = STEPS.some(function (s) { return s[0] === parts[2]; }) ? parts[2] : 'script';
      renderItem(d, step);
    } else if (parts[0] === 'about') renderAbout();
    else renderHome();
  }
  function renderHome() {
    current.d = null;
    document.title = 'SpeakEasy';
    var list = items.slice().sort(function (a, b) { return a.updated < b.updated ? 1 : -1; }), html = [];
    html.push('<section class="hero"><h1>Practise speaking with a teleprompter, then see how you really sounded.</h1>' +
      '<p>Read your script from a scrolling teleprompter at the pace you choose, with a timer. SpeakEasy records your voice and measures your pace, your pauses and where they fall, the rise and fall of your voice and your volume, then tells you in plain words what to work on next.</p>' +
      '<div class="hero-actions"><button type="button" class="primary" data-act="new" data-t="custom">New practice</button>' +
      '<button type="button" class="secondary" data-act="import">Open a practice file</button></div></section>');
    html.push('<section class="install-banner" id="install-banner" hidden><div><strong>Install SpeakEasy</strong><p>Add it to your home screen. It works without internet.</p></div><button type="button" class="primary" id="install-main">Install app</button></section>');
    if (list.length) {
      html.push('<h2 class="section-title">Your practices</h2><ul class="decision-list">');
      list.forEach(function (d) {
        var t = d.takes[d.takes.length - 1];
        html.push('<li class="decision-card"><a href="#/p/' + esc(d.id) + '/' + (d.takes.length ? 'results' : 'script') + '"><strong>' + esc(d.title) + '</strong><span class="muted small">' +
          esc(plural(d.takes.length, 'take', 'takes') + ' · ' + dateText(d.updated)) + '</span>' +
          (t ? '<span class="small res-line">Last take: ' + esc(headlineOf(d, t)) + '</span>' : '') + '</a><button type="button" class="icon-btn" data-act="delete" data-id="' + esc(d.id) + '" aria-label="Delete ' + esc(d.title) + '" title="Delete">✕</button></li>');
      });
      html.push('</ul>');
    }
    html.push('<h2 class="section-title">Start from a real-life example</h2><ul class="template-grid">');
    D.TEMPLATES.forEach(function (t) {
      var sc = M.parseScript(t.script);
      html.push('<li><button type="button" class="template" data-act="new" data-t="' + t.id + '"><span class="t-mark" aria-hidden="true">' + esc(t.mark) + '</span><strong>' + esc(t.title) + '</strong><span class="muted small">' + esc(t.blurb) + '</span>' +
        (sc.wordCount ? '<span class="small t-meta">' + esc(clock(t.sec) + ' · ' + t.wpm + ' words a minute') + '</span>' : '') + '</button></li>');
    });
    html.push('</ul><p class="footnote">Your recordings stay on this device. Nothing is uploaded or sent anywhere. The practice scripts were written for SpeakEasy; the people, companies and news in them are invented. <a href="#/about">How SpeakEasy works</a></p>');
    main.innerHTML = html.join('');
    refreshInstall();
  }
  function renderAbout() {
    current.d = null;
    document.title = 'How it works · SpeakEasy';
    main.innerHTML = '<article class="prose"><p><a href="#/" class="back">← All practices</a></p><h1>How SpeakEasy works</h1>' +
      '<p>SpeakEasy listens to the sound of your voice, not to your words. It does not turn speech into text, and nothing is sent to a server: all the measuring happens in your browser.</p>' +
      '<h2>Speech and silence</h2><p>The recording is cut into frames of 25 milliseconds, every 10 milliseconds, and the loudness of each frame is measured. SpeakEasy finds the level of the background noise (the quietest tenth of the frames) and of your voice (the loudest frames), and sets a line between them: frames above it are speech. Short gaps inside words (under 0.12 seconds) are filled in, and clicks shorter than 0.06 seconds are ignored. You can make it more or less sensitive on the Practise tab.</p>' +
      '<h2>Pauses</h2><p>A pause is a silence of 0.25 seconds or more between stretches of speech. This is the threshold most often used in research on fluency (De Jong and Bosker 2013). A long pause is one of 1.5 seconds or more by default; you can change this for each practice. Silence before your first word and after your last word is not counted.</p>' +
      '<h2>Time and pace</h2><p>Speaking time runs from your first sound to your last. Pace is words a minute over that time, pauses included, which is how pace is usually quoted. When you read the whole script, the words are counted from the script itself. When you speak freely, or tell SpeakEasy you left parts out, it estimates the words from the syllables it heard. Typical paces: conversation and interviews about 120 to 150 words a minute, presentations 120 to 140, newsreaders about 150 to 170.</p>' +
      '<h2>Syllables</h2><p>Each syllable has a vowel at its heart, and vowels are the loudest part of speech. SpeakEasy counts peaks in loudness, while the voice is sounding, that stand at least 1.25 decibels above the dip before them and at least 70 milliseconds apart, after the method of De Jong and Wempe (2009). This count is an estimate: it can be off by 10 to 15 percent. SpeakEasy uses it for the pace in each part of your talk, and to place your pauses in the script by counting syllables along it. Syllables in the script are counted by a rule of thumb for English spelling.</p>' +
      '<h2>Voice variety</h2><p>Pitch is found by autocorrelation (after Boersma 1993): a voiced sound repeats itself every vocal-fold cycle, so SpeakEasy looks for the delay at which each 40 millisecond piece of the sound best matches itself, between 65 and 420 cycles a second. Voice variety is the standard deviation of pitch in semitones around your usual pitch. Lively speech usually varies by 2 to 4 semitones; less than about 1.5 sounds flat.</p>' +
      '<h2>Volume</h2><p>SpeakEasy reports how loud your voice was (in decibels below the loudest the microphone can record), whether the sound was clipped, how much your loudness changed from phrase to phrase, and how far it fell in the last third of a second of each phrase compared with the rest.</p>' +
      '<h2>Score</h2><p>Each point on the scorecard counts 1 if it is good, 0.6 if it needs a check and 0.2 if it needs work, and the score is the average out of 100. Time and pace are good within 10 percent of the target and need a check within 20 percent. Pausing is good when there are between 4 and 16 words between pauses. Where you paused is good when at least 60 percent of pauses fall at punctuation or a line end.</p>' +
      '<h2>Recording</h2><p>The microphone is recorded at 16,000 samples a second, which keeps all of the speech, and kept in your browser’s storage on this device, for the last ' + KEEP_AUDIO + ' takes of each practice. You can play a take, click a pause to hear it, and download the recording as a WAV file. You can also open a recording made on another app (MP3, M4A, WAV, OGG or WebM) and SpeakEasy will measure it the same way.</p>' +
      '<p class="muted">SpeakEasy measures sound. A good score shows good delivery, not good content: ask a listener what they understood too.</p></article>';
  }
  function itemHeader(d, step) {
    var tabs = STEPS.map(function (s, i) {
      return '<a href="#/p/' + esc(d.id) + '/' + s[0] + '" class="tab' + (s[0] === step ? ' active' : '') + '"' + (s[0] === step ? ' aria-current="page"' : '') + '><span class="n">' + (i + 1) + '</span>' + s[1] +
        (s[0] === 'takes' && d.takes.length ? ' <span class="count">' + d.takes.length + '</span>' : '') + '</a>';
    }).join('');
    return '<div class="dhead"><a href="#/" class="back">← All practices</a>' +
      '<div class="title-row"><input class="title-input" data-path="title" data-kind="str" value="' + esc(d.title) + '" aria-label="Practice name" maxlength="120">' +
      '<details class="menu"><summary aria-label="More actions">⋯</summary><div class="menu-list">' +
      '<button type="button" data-act="export">Save as a file</button><button type="button" data-act="csv">Download the results (CSV)</button>' +
      '<button type="button" data-act="duplicate">Make a copy</button><button type="button" data-act="delete" data-id="' + esc(d.id) + '">Delete</button></div></details></div>' +
      '<nav class="tabs" aria-label="Steps">' + tabs + '</nav></div>' +
      (d.example && !d.hideExample && step === 'script' ? '<div class="example-banner" role="note"><p>This is a ready-made example. Change the script or the targets to suit you.</p><div><button type="button" class="link-btn" data-act="hide-example">Hide this</button></div></div>' : '');
  }
  function stepNav(d, step) {
    var i = STEPS.findIndex(function (s) { return s[0] === step; }), prev = STEPS[i - 1], next = STEPS[i + 1];
    return '<div class="step-nav">' + (prev ? '<a class="secondary btn" href="#/p/' + esc(d.id) + '/' + prev[0] + '">← ' + prev[1] + '</a>' : '<span></span>') +
      (next ? '<a class="primary btn" href="#/p/' + esc(d.id) + '/' + next[0] + '">' + next[1] + ' →</a>' : '<span></span>') + '</div>';
  }
  var STEP_FN = {};
  function renderItem(d, step) {
    current.d = d; current.step = step;
    document.title = d.title + ' · SpeakEasy';
    main.innerHTML = itemHeader(d, step) + '<div id="step" class="step step-' + step + '"></div>' + (step === 'practice' ? '' : stepNav(d, step));
    renderStep();
    var act = main.querySelector('.tab.active');
    if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function renderStep() {
    var el = document.getElementById('step');
    if (!el || !current.d) return;
    var y = window.scrollY;
    el.innerHTML = STEP_FN[current.step](current.d);
    window.scrollTo(0, y);
    if (current.step === 'practice') setupPrompter(current.d);
    if (current.step === 'results') setupPlayer(current.d);
  }

  // Script
  function scriptStats(d) {
    var sc = script(d);
    if (!sc.wordCount) return '<p class="muted small">No script yet. You can still record yourself speaking freely: SpeakEasy will estimate your words from the sound.</p>';
    var t = sc.wordCount / d.wpm * 60;
    return tiles([
      { label: 'Words to read', value: n0(sc.wordCount), sub: plural(sc.sentences, 'sentence', 'sentences') + (sc.cues ? ' · ' + plural(sc.cues, 'cue', 'cues') : '') },
      { label: 'At ' + d.wpm + ' words a minute', value: clock(t), sub: 'speaking time, pauses included' },
      { label: 'Target time', value: clock(d.sec), cls: Math.abs(t / d.sec - 1) <= 0.1 ? 'good' : Math.abs(t / d.sec - 1) <= 0.2 ? 'warn' : 'bad', sub: Math.abs(t / d.sec - 1) <= 0.1 ? 'the script fits' : t > d.sec ? 'the script is long for this time' : 'the script is short for this time' },
      { label: 'Pace that fits the time', value: n0(sc.wordCount / d.sec * 60), sub: 'words a minute' }
    ]);
  }
  STEP_FN.script = function (d) {
    var m = Math.floor(d.sec / 60), s = d.sec % 60;
    return (d.guide ? '<div class="guide"><p>' + esc(d.guide) + '</p></div>' : '') +
      '<section class="card"><h2>Targets</h2><div class="form-grid three">' +
      '<label class="field"><span>Target pace</span><span class="in-unit"><input type="number" inputmode="numeric" class="num-in" min="60" max="260" step="5" data-path="wpm" data-kind="num" value="' + d.wpm + '"><span class="u">words a minute</span></span><small>Interviews 130–150, talks 120–140, news 150–170.</small></label>' +
      '<div class="field"><span>Target time</span><span class="in-unit"><input type="number" inputmode="numeric" class="num-in short" min="0" max="15" data-path="sec.m" data-kind="num" value="' + m + '" aria-label="Minutes"><span class="u">min</span><input type="number" inputmode="numeric" class="num-in short" min="0" max="59" data-path="sec.s" data-kind="num" value="' + s + '" aria-label="Seconds"><span class="u">s</span></span></div>' +
      '<div class="field"><span>A long pause is</span>' + seg('longPause', d.longPause, [[1, '1 s'], [1.2, '1.2 s'], [1.5, '1.5 s'], [2, '2 s'], [3, '3 s']]) + '<small>or more of silence.</small></div>' +
      '</div><div id="script-stats">' + scriptStats(d) + '</div></section>' +
      '<section class="card"><h2>Script</h2><p class="small muted">Paste or type what you will say. A line starting with <code>#</code> is a heading, and <code>[text in square brackets]</code> is a cue, such as a slide change or another speaker: both are shown on the teleprompter but not counted as words.</p>' +
      '<textarea class="script-in" data-path="script" data-kind="script" aria-label="Script" spellcheck="true" placeholder="Paste your script here, or leave it empty to speak freely.">' + esc(d.script) + '</textarea>' +
      '<div class="btn-row"><button type="button" class="secondary small-btn" data-act="open-txt">Open a text file</button><a class="primary btn" href="#/p/' + esc(d.id) + '/practice">Practise now →</a></div></section>';
  };
  // Practise: teleprompter, timer and recording
  function prompterText(d) {
    var sc = script(d), h = [];
    if (!sc.wordCount) return '<p class="p-empty">No script: speak freely. The timer runs, and if recording is on, SpeakEasy listens and measures your pace and pauses.</p>';
    sc.blocks.forEach(function (b) {
      if (b.kind === 'gap') return;
      if (b.kind === 'head') { h.push('<p class="p-head">' + esc(b.text) + '</p>'); return; }
      var ps = b.parts.map(function (p) {
        if (p.kind === 'cue') return '<span class="p-cue" data-cue="' + p.at + '">' + esc(p.text) + '</span>';
        if (p.kind === 'punct') return '<span class="p-punct">' + esc(p.text) + '</span>';
        return '<span class="w" data-i="' + p.w.i + '">' + esc(p.w.text) + '</span>';
      });
      h.push('<p>' + ps.join(' ') + '</p>');
    });
    return h.join('');
  }
  STEP_FN.practice = function (d) {
    var p = d.prompter, rec = p.record;
    var secure = window.isSecureContext !== false && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    return '<section class="card pr-settings"><div class="controls">' +
      '<div class="field"><span>Teleprompter pace</span><span class="stepper"><button type="button" class="secondary small-btn" data-act="wpm-down" aria-label="Slower">−</button><span class="stepper-v" id="wpm-v">' + d.wpm + '</span><button type="button" class="secondary small-btn" data-act="wpm-up" aria-label="Faster">+</button><span class="u">words a minute</span></span></div>' +
      '<div class="field"><span>Scrolling</span>' + seg('prompter.mode', p.mode, [['steady', 'Steady'], ['voice', 'Follows my voice'], ['hand', 'By hand']]) + '</div>' +
      '<div class="field"><span>Text size</span>' + seg('prompter.size', p.size, [[26, 'S'], [34, 'M'], [44, 'L'], [56, 'XL']]) + '</div>' +
      '<div class="field"><span>Countdown</span>' + seg('prompter.countdown', p.countdown, [[0, 'Off'], [3, '3 s'], [5, '5 s']]) + '</div>' +
      '</div><div class="toggles">' +
      '<label class="check"><input type="checkbox" data-path="prompter.record" data-kind="bool"' + (rec ? ' checked' : '') + (secure ? '' : ' disabled') + '> Record my voice for feedback</label>' +
      '<label class="check"><input type="checkbox" data-path="prompter.mirror" data-kind="bool"' + (p.mirror ? ' checked' : '') + '> Mirror the text (for a teleprompter glass)</label>' +
      '</div>' + (secure ? '' : '<p class="small warn-text">Recording needs a secure (https) page. The teleprompter and timer still work.</p>') + '</section>' +
      '<div class="prompter-wrap" id="pw">' +
      '<div class="prompter' + (p.mirror ? ' mirror' : '') + (p.mode === 'hand' ? ' by-hand' : '') + '" id="prompter" tabindex="0" aria-label="Teleprompter" style="--pfs:' + p.size + 'px">' +
      '<div class="readline" aria-hidden="true"></div><div class="ptext" id="ptext">' + prompterText(d) + '<div class="p-end">End of script</div></div>' +
      '<div class="countdown" id="cd" hidden></div><div class="pr-state" id="pr-state" hidden></div></div>' +
      '<div class="pbar"><div class="timer"><span class="t-big" id="t-el">0:00</span><span class="t-of">of ' + clock(d.sec) + '</span><span class="tprog"><span id="t-prog"></span></span></div>' +
      '<div class="meter-box"><span class="meter" aria-hidden="true"><span id="meter"></span></span><span class="small" id="rec-label">' + (rec && secure ? 'Records when you start' : 'Not recording') + '</span></div>' +
      '<div class="pbtns"><button type="button" class="primary" id="pr-start" data-act="pr-start">' + (rec && secure ? '● Start and record' : '▶ Start') + '</button>' +
      '<button type="button" class="secondary" id="pr-pause" data-act="pr-pause" hidden>Pause</button>' +
      '<button type="button" class="primary stop" id="pr-stop" data-act="pr-stop" hidden>■ Finish</button>' +
      '<button type="button" class="secondary" id="pr-full" data-act="pr-full">Full screen</button></div></div></div>' +
      '<p class="small muted keys">Keys: Space to pause or go on, ↑ and ↓ to change the pace, ← and → to move back or forward, Esc to finish. In full screen, tap the text to pause.</p>' +
      '<section class="card"><h2>Measure a recording you already have</h2><p class="small muted">Recorded yourself on your phone’s voice recorder, or have a video’s sound? Open it here (MP3, M4A, WAV, OGG or WebM) and SpeakEasy measures it against this script and these targets.</p>' +
      '<div class="btn-row"><button type="button" class="secondary" data-act="open-audio">Open a recording</button>' +
      '<div class="field inline"><span>Microphone sensitivity</span>' + seg('sens', d.sens, [[0.8, 'Low'], [1, 'Normal'], [1.25, 'High']]) + '</div></div>' +
      '<p class="small muted">Use Low in a noisy room if background noise is taken for speech, and High if quiet words are missed.</p></section>';
  };

  var P = null; // prompter state
  function setupPrompter(d) {
    var box = document.getElementById('prompter'), txt = document.getElementById('ptext');
    if (!box) return;
    P = { d: d, box: box, txt: txt, pos: 0, running: false, paused: false, elapsed: 0, last: 0, hold: 0, raf: 0, rec: null, words: [], lines: [], cues: {}, done: false };
    Array.prototype.forEach.call(txt.querySelectorAll('.w'), function (el) { P.words[+el.getAttribute('data-i')] = el; });
    Array.prototype.forEach.call(txt.querySelectorAll('.p-cue'), function (el) { P.cues[+el.getAttribute('data-cue')] = true; });
    measureLines();
    placeText();
  }
  function measureLines() {
    if (!P) return;
    P.lines = [];
    var lastTop = null;
    P.words.forEach(function (el, i) {
      var top = el.offsetTop;
      if (lastTop === null || Math.abs(top - lastTop) > 4) { P.lines.push({ top: top, first: i, n: 1 }); lastTop = top; }
      else P.lines[P.lines.length - 1].n++;
    });
    P.endTop = P.txt.querySelector('.p-end') ? P.txt.querySelector('.p-end').offsetTop : 0;
  }
  function yAt(pos) {
    var L = P.lines;
    if (!L.length) return 0;
    var k = 0;
    while (k < L.length - 1 && L[k + 1].first <= pos) k++;
    var line = L[k], next = L[k + 1], frac = Math.min(1, Math.max(0, (pos - line.first) / line.n));
    return line.top + frac * ((next ? next.top : P.endTop) - line.top);
  }
  var lastMark = -1;
  function placeText() {
    if (!P) return;
    if (P.d.prompter.mode !== 'hand') {
      var readY = P.box.clientHeight * 0.32;
      P.txt.style.transform = 'translateY(' + (readY - yAt(P.pos) - P.d.prompter.size * 0.15).toFixed(1) + 'px)';
    } else P.txt.style.transform = '';
    var cur = Math.floor(P.pos);
    if (cur !== lastMark) {
      var a = Math.min(cur, lastMark < 0 ? 0 : lastMark), b = Math.max(cur, lastMark);
      for (var i = Math.max(0, a - 1); i <= b + 1 && i < P.words.length; i++) {
        if (!P.words[i]) continue;
        P.words[i].classList.toggle('past', i < cur);
        P.words[i].classList.toggle('now', i === cur);
      }
      lastMark = cur;
    }
  }
  function tick(ts) {
    if (!P || !P.running) return;
    var dt = P.last ? Math.min(0.25, (ts - P.last) / 1000) : 0;
    P.last = ts;
    if (!P.paused) {
      P.elapsed += dt;
      var d = P.d, mode = d.prompter.mode, rate = d.wpm / 60;
      if (P.hold > 0) P.hold -= dt;
      else if (mode === 'steady') P.pos += dt * rate;
      else if (mode === 'voice' && P.rec && P.rec.voice) P.pos += dt * rate * 1.3;
      else if (mode === 'voice' && !P.rec) P.pos += dt * rate;
      var wi = Math.floor(P.pos);
      if (P.cues[wi] && P.cueDone !== wi && mode !== 'hand') { P.cueDone = wi; P.hold = 2.5; }
      P.pos = Math.min(P.pos, P.words.length);
      placeText();
      updateTimer();
      if (P.rec && P.elapsed >= MAX_REC) { toast('Recording stopped at ' + (MAX_REC / 60) + ' minutes, the longest take SpeakEasy keeps.'); finishRun(); return; }
    }
    P.raf = requestAnimationFrame(tick);
  }
  function updateTimer() {
    var el = document.getElementById('t-el'), pr = document.getElementById('t-prog');
    if (!el || !P) return;
    el.textContent = clock(P.elapsed);
    var f = P.elapsed / P.d.sec;
    pr.style.width = Math.min(100, f * 100).toFixed(1) + '%';
    pr.className = f > 1 ? 'over' : f > 0.9 ? 'near' : '';
    if (P.rec) {
      var m = document.getElementById('meter'), v = Math.max(0, Math.min(1, (P.rec.db + 60) / 55));
      m.style.width = (v * 100).toFixed(0) + '%';
      m.className = P.rec.db > -3 ? 'hot' : P.rec.voice ? 'on' : '';
    }
  }
  function setButtons(state) {
    var s = document.getElementById('pr-start'), pa = document.getElementById('pr-pause'), st = document.getElementById('pr-stop'), lab = document.getElementById('pr-state');
    if (!s) return;
    s.hidden = state !== 'idle'; pa.hidden = state === 'idle'; st.hidden = state === 'idle';
    pa.textContent = state === 'paused' ? 'Go on' : 'Pause';
    lab.hidden = state !== 'paused'; lab.textContent = 'Paused';
    document.getElementById('pw').classList.toggle('live', state !== 'idle');
    var rl = document.getElementById('rec-label');
    if (rl) rl.textContent = P && P.rec ? (state === 'paused' ? 'Recording paused' : '● Recording') : (state === 'idle' ? (P && P.d.prompter.record ? 'Records when you start' : 'Not recording') : 'Not recording');
  }
  function startRun() {
    if (!P || P.running || P.starting) return;
    var d = P.d;
    P.starting = true;
    var pwEl = document.getElementById('pw');
    if (pwEl && !pwEl.classList.contains('full')) { var r0 = pwEl.getBoundingClientRect(); if (r0.top < 56 || r0.bottom > window.innerHeight) pwEl.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
    var wantRec = d.prompter.record && window.isSecureContext !== false && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    var ready = wantRec ? openMic().catch(function (e) {
      toast(e && e.name === 'NotAllowedError' ? 'The microphone is blocked, so this run is not recorded. Allow the microphone for this site to get feedback.' : 'No microphone could be opened, so this run is not recorded.', 6000);
      return null;
    }) : Promise.resolve(null);
    ready.then(function (rec) {
      if (!P || P.d !== d) { if (rec) closeMic(rec); return; }
      P.rec = rec;
      if (rec) rec.capture = false;
      P.pos = 0; P.elapsed = 0; P.cueDone = -1; P.hold = 0; lastMark = -1;
      measureLines(); placeText();
      wakeLock(true);
      var n = d.prompter.countdown, cd = document.getElementById('cd');
      setButtons('run'); P.running = true; P.paused = true; P.starting = false;
      document.getElementById('pr-pause').disabled = true;
      function go2() {
        cd.hidden = true; P.paused = false; P.last = 0; document.getElementById('pr-pause').disabled = false;
        if (P.rec) { P.rec.capture = true; P.rec.started = Date.now(); }
        setButtons('run');
        P.raf = requestAnimationFrame(tick);
      }
      if (!n) { go2(); return; }
      cd.hidden = false; cd.textContent = n;
      var left = n, iv = setInterval(function () {
        left--;
        if (!P || !P.running) { clearInterval(iv); return; }
        if (left <= 0) { clearInterval(iv); go2(); } else cd.textContent = left;
      }, 1000);
      P.cdTimer = iv;
    });
  }
  function pauseRun() {
    if (!P || !P.running) return;
    P.paused = !P.paused; P.last = 0;
    if (P.rec) P.rec.capture = !P.paused;
    setButtons(P.paused ? 'paused' : 'run');
    if (!P.paused) P.raf = requestAnimationFrame(tick);
  }
  function finishRun() {
    if (!P || !P.running) return;
    P.running = false; cancelAnimationFrame(P.raf); clearInterval(P.cdTimer);
    wakeLock(false);
    var rec = P.rec, d = P.d, elapsed = P.elapsed;
    P.rec = null;
    setButtons('idle');
    if (document.fullscreenElement) document.exitFullscreen().catch(function () {});
    document.getElementById('pw').classList.remove('full');
    if (!rec) { toast('Finished in ' + clock(elapsed) + '. Turn on recording to get feedback on your delivery.'); return; }
    var snd = rec.rs.result(RATE);
    closeMic(rec);
    if (snd.data.length < RATE * 2) { toast('That take was too short to measure.'); return; }
    busy(true, 'Listening back to your take…');
    var reached = P && P.words && P.words.length ? P.pos / P.words.length : 0;
    setTimeout(function () { addTake(d, snd, 'mic', '', reached); }, 30);
  }
  function stopEverything() {
    if (P) {
      P.running = false; cancelAnimationFrame(P.raf); clearInterval(P.cdTimer);
      if (P.rec) { closeMic(P.rec); P.rec = null; }
      wakeLock(false);
    }
    P = null;
    stopPlayer();
  }
  function openMic() {
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: false, channelCount: 1 } }).then(function (stream) {
      var AC = window.AudioContext || window.webkitAudioContext, ctx = new AC();
      var src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain();
      mute.gain.value = 0;
      var rec = { ctx: ctx, stream: stream, src: src, proc: proc, rs: new M.Resampler(ctx.sampleRate, RATE), db: -90, floor: -50, voice: false, capture: false, quiet: 0 };
      proc.onaudioprocess = function (e) {
        var x = e.inputBuffer.getChannelData(0), s = 0;
        for (var i = 0; i < x.length; i++) s += x[i] * x[i];
        var db = 10 * Math.log10(s / x.length + 1e-12);
        rec.db = db;
        rec.floor = Math.min(db, rec.floor + 0.05);
        rec.voice = db > rec.floor + 12 && db > -62;
        if (rec.capture) rec.rs.push(x);
      };
      src.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      return rec;
    });
  }
  function closeMic(rec) {
    try { rec.proc.onaudioprocess = null; rec.src.disconnect(); rec.proc.disconnect(); } catch (e) {}
    try { rec.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { rec.ctx.close(); } catch (e) {}
  }
  var lock = null;
  function wakeLock(on) {
    try {
      if (on && navigator.wakeLock && !lock) navigator.wakeLock.request('screen').then(function (l) { lock = l; }).catch(function () {});
      if (!on && lock) { lock.release().catch(function () {}); lock = null; }
    } catch (e) {}
  }
  function busy(on, msg) {
    var b = document.getElementById('busy');
    if (!b) return;
    b.hidden = !on;
    if (msg) b.querySelector('p').textContent = msg;
  }

  // A new take from sound (microphone or file)
  function addTake(d, snd, source, name, reached) {
    var res;
    try { res = M.analyse(snd, { sens: d.sens }); }
    catch (e) { busy(false); toast('The take could not be measured.'); return; }
    var n = d.takes.reduce(function (m, t) { return Math.max(m, t.n); }, 0) + 1;
    var t = { id: uid(), n: n, date: new Date().toISOString(), source: source, name: name, whole: true, audio: false, res: cleanRes(compactRes(res)) };
    var sc = script(d);
    if (sc.wordCount && res.syl) t.whole = reached >= 0.95 ? res.syl / sc.syl >= 0.6 : res.syl / sc.syl >= 0.8;
    d.takes.push(t);
    while (d.takes.length > MAX_TAKES) { var old = d.takes.shift(); if (old.audio) audioDel(old.id); }
    d.sel = t.id;
    touch(d); save();
    var blob = new Blob([M.wav16(snd.data, snd.rate)], { type: 'audio/wav' });
    audioPut(t.id, blob).then(function () { t.audio = true; pruneAudio(d); touch(d); if (current.d === d && current.step === 'results') setupPlayer(d); })
      .catch(function () { toast('The recording could not be kept on this device, but its results are saved.'); });
    busy(false);
    if (current.d === d) go('#/p/' + d.id + '/results');
  }
  function analyseFile(d, file) {
    if (file.size > 80e6) { toast('That file is too large. Open a recording under 80 MB.'); return; }
    busy(true, 'Reading the recording…');
    var fr = new FileReader();
    fr.onload = function () {
      var AC = window.AudioContext || window.webkitAudioContext, ctx;
      try { ctx = new AC(); } catch (e) { busy(false); toast('This browser cannot read audio files.'); return; }
      var done = function (buf) {
        try { ctx.close(); } catch (e) {}
        if (buf.duration > MAX_REC + 1) { busy(false); toast('That recording is longer than ' + (MAX_REC / 60) + ' minutes. Trim it and try again.'); return; }
        var ch = []; for (var c = 0; c < buf.numberOfChannels; c++) ch.push(buf.getChannelData(c));
        busy(true, 'Listening to the recording…');
        setTimeout(function () { addTake(d, M.resample(ch, buf.sampleRate, RATE), 'file', file.name.replace(/\.[^.]+$/, '').slice(0, 80)); }, 30);
      };
      var fail = function () { try { ctx.close(); } catch (e) {} busy(false); toast('That file could not be read as audio. Try MP3, M4A, WAV, OGG or WebM.'); };
      try { var p = ctx.decodeAudioData(fr.result, done, fail); if (p && p.catch) p.catch(function () {}); } catch (e) { fail(); }
    };
    fr.onerror = function () { busy(false); toast('That file could not be opened.'); };
    fr.readAsArrayBuffer(file);
  }
  function wavToSnd(buf) {
    var v = new DataView(buf), o = 12, rate = RATE, data = null;
    while (o + 8 <= v.byteLength) {
      var id = String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)), sz = v.getUint32(o + 4, true);
      if (id === 'fmt ') rate = v.getUint32(o + 12, true);
      if (id === 'data') { var n = Math.floor(Math.min(sz, v.byteLength - o - 8) / 2); data = new Float32Array(n); for (var i = 0; i < n; i++) data[i] = v.getInt16(o + 8 + i * 2, true) / 32768; break; }
      o += 8 + sz;
    }
    if (!data) return null;
    var peak = 0, clip = 0; for (i = 0; i < data.length; i++) { var a = Math.abs(data[i]); if (a > peak) peak = a; if (a >= 0.99) clip++; }
    return { data: data, rate: rate, peak: peak, clipShare: clip / Math.max(1, data.length) };
  }
  function recheck(d, t) {
    busy(true, 'Measuring the take again…');
    audioGet(t.id).then(function (blob) {
      if (!blob) throw new Error('gone');
      return blob.arrayBuffer ? blob.arrayBuffer() : new Response(blob).arrayBuffer();
    }).then(function (buf) {
      var snd = wavToSnd(buf);
      if (!snd) throw new Error('bad');
      t.res = cleanRes(compactRes(M.analyse(snd, { sens: d.sens })));
      t._k = null; touch(d); save(); busy(false); renderStep(); toast('Measured again at ' + ({ 0.8: 'low', 1: 'normal', 1.25: 'high' })[d.sens] + ' sensitivity.');
    }).catch(function () { busy(false); toast('The recording of this take is no longer on this device.'); });
  }
  // Results
  function scorecard(d, t, fb) {
    var ev = evalTake(d, t);
    return '<ul class="scorecard">' + ev.card.map(function (c) {
      var g = GRADE[c.g];
      return '<li class="sc-row ' + g[1] + '"><span class="sc-badge">' + g[0] + '</span><span class="sc-name">' + esc(CRIT[c.key][0]) + '</span><span class="sc-what small muted">' + esc(CRIT[c.key][1]) + '</span></li>';
    }).join('') + '</ul>';
  }
  function resultTiles(d, t) {
    var r = t.res, ev = evalTake(d, t), g = {};
    ev.card.forEach(function (c) { g[c.key] = c.g; });
    var cls = function (k) { return g[k] === 'good' ? 'good' : g[k] === 'warn' ? 'warn' : g[k] === 'bad' ? 'bad' : ''; };
    return tiles([
      { label: 'Time', value: clock(r.talk), sub: 'target ' + clock(d.sec), cls: cls('time') },
      { label: 'Pace', value: (ev.wordsFromScript ? '' : '≈ ') + n0(ev.wpm), sub: 'words a minute · target ' + d.wpm, cls: cls('pace') },
      { label: 'Pauses', value: n0(r.pauses.length), sub: 'one every ' + n0(ev.wordsPerRun) + ' words', cls: cls('pauses') },
      { label: 'Long pauses', value: n0(ev.longCount), sub: n1(d.longPause) + ' s or more' + (ev.cues ? ' · ' + ev.cues + ' expected' : ''), cls: cls('long') },
      { label: 'Paused at punctuation', value: isFinite(ev.breakShare) ? Math.round(ev.breakShare * 100) + '%' : '–', sub: isFinite(ev.breakShare) ? ev.atBreak + ' of ' + (ev.atBreak + ev.midSent) + ' pauses' : 'needs a script', cls: cls('place') },
      { label: 'Voice variety', value: isFinite(r.f0Sd) ? n1(r.f0Sd) : '–', sub: 'semitones · lively is 2 or more', cls: cls('voice') },
      { label: 'Voice level', value: isFinite(r.levelDb) ? n0(r.levelDb) + ' dB' : '–', sub: 'end of phrases ' + (r.endDrop >= 0 ? '+' : '−') + n1(Math.abs(r.endDrop)) + ' dB', cls: cls('volume') },
      { label: 'Speaking without pauses', value: n0(ev.artic), sub: 'words a minute while sounding' }
    ]);
  }
  function scriptWithPauses(d, t, forFile) {
    var sc = script(d), ev = evalTake(d, t);
    if (!sc.wordCount || !ev.ok || !t.res.syl) return '';
    if (!t.whole) return '<p class="small muted">Pauses are placed in the script only when you read all of it. Tick “I read the whole script” above if you did.</p>';
    var after = {};
    ev.placed.forEach(function (p) { if (p.wi >= 0) (after[p.wi] = after[p.wi] || []).push(p); });
    var h = [];
    sc.blocks.forEach(function (b) {
      if (b.kind === 'head') { h.push('<p class="sp-head">' + esc(b.text) + '</p>'); return; }
      if (b.kind !== 'para') return;
      h.push('<p>' + b.parts.map(function (p) {
        if (p.kind === 'cue') return '<span class="sp-cue">[' + esc(p.text) + ']</span>';
        if (p.kind === 'punct') return esc(p.text);
        var s = esc(p.w.text);
        (after[p.w.i] || []).forEach(function (z) {
          s += ' <span class="pm' + (z.long ? ' long' : '') + (z.atBreak ? '' : ' mid') + '"' + (forFile ? '' : ' data-seek="' + z.t.toFixed(2) + '" role="button" tabindex="0"') + ' title="' + esc('Pause of ' + z.len.toFixed(1) + ' s at ' + clock(z.t)) + '">' + (z.long ? '⏸ ' : '‖ ') + n1(z.len) + ' s</span>';
        });
        return s;
      }).join(' ') + '</p>');
    });
    return '<div class="script-pauses">' + h.join('') + '</div>' +
      '<p class="legend small"><span><span class="pm">‖ 0.4 s</span> pause at punctuation</span><span><span class="pm mid">‖ 0.4 s</span> pause in the middle of a phrase</span><span><span class="pm long">⏸ 2.0 s</span> long pause</span></p>' +
      '<p class="small muted">Positions are estimated by counting syllables along the script, so a mark can be a word or two out.</p>';
  }
  function pauseTable(d, t, forFile) {
    var ev = evalTake(d, t), rows = ev.placed.filter(function (p) { return p.long || p.atBreak === false; });
    if (!rows.length) return '<p class="small muted">No long pauses and no pauses in the middle of a phrase.</p>';
    return '<div class="table-wrap"><table class="mini"><thead><tr><th class="num">At</th><th class="num">Length</th><th>After the word</th><th>Kind</th>' + (forFile ? '' : '<th></th>') + '</tr></thead><tbody>' +
      rows.slice(0, 40).map(function (p) {
        return '<tr><td class="num">' + clock(p.t) + '</td><td class="num">' + n1(p.len) + ' s</td><td>' + (p.word ? esc(q(p.word)) : '–') + '</td><td>' + (p.long ? 'Long pause' : 'Pause') + (p.atBreak === false ? ' in a phrase' : p.atBreak ? ' at punctuation' : '') + '</td>' +
          (forFile ? '' : '<td><button type="button" class="link-btn" data-seek="' + p.t.toFixed(2) + '">Play</button></td>') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  STEP_FN.results = function (d) {
    var t = selTake(d);
    if (!t) return '<section class="card empty-state"><h2>No takes yet</h2><p>Read your script on the Practise tab with recording on, or open a recording you already have. Your results appear here.</p>' +
      '<div class="btn-row"><a class="primary btn" href="#/p/' + esc(d.id) + '/practice">Practise now</a><button type="button" class="secondary" data-act="open-audio">Open a recording</button></div></section>';
    var ev = evalTake(d, t), fb = feedback(d, t), sc = script(d), h = [];
    if (d.takes.length > 1) h.push('<div class="take-pick"><label class="field inline"><span>Take</span><select data-act-change="sel" aria-label="Take">' + d.takes.slice().reverse().map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === t.id ? ' selected' : '') + '>' + esc(takeName(x)) + '</option>';
    }).join('') + '</select></label></div>');
    h.push('<section class="card"><div class="player" id="player"><p class="small muted">' + (t.audio ? 'Loading the recording…' : 'The recording of this take is not kept on this device; its results are.') + '</p></div>');
    if (!ev.ok) { h.push(plainBox(fb.lines) + '<div class="btn-row"><a class="primary btn" href="#/p/' + esc(d.id) + '/practice">Try again</a>' + (t.audio ? '<button type="button" class="secondary" data-act="recheck">Measure again (sensitivity: ' + ({ 0.8: 'low', 1: 'normal', 1.25: 'high' })[d.sens] + ')</button>' : '') + '<button type="button" class="secondary" data-act="del-take">Delete this take</button></div></section>'); return h.join(''); }
    h.push('<div class="summary"><div class="ring-box">' + C.ring(ev.score) + '</div><div class="summary-text"><p class="eyebrow">' + esc(takeName(t)) + '</p><h2>' + esc(fb.worst ? 'Work next on: ' + CRIT[fb.worst][0].toLowerCase() : 'Everything measured is on target') + '</h2>' +
      '<p class="tip"><strong>Try this next time:</strong> ' + esc(fb.tip) + '</p></div></div>');
    h.push(resultTiles(d, t));
    if (sc.wordCount) h.push('<label class="check small-check"><input type="checkbox" data-take-whole' + (t.whole ? ' checked' : '') + '> I read the whole script (untick if you left parts out; pace is then estimated from the sound)</label>');
    h.push('</section>');
    h.push('<section class="card"><h2>Feedback</h2>' + plainBox(fb.lines) + '<h3>Scorecard</h3>' + scorecard(d, t, fb) + '</section>');
    h.push('<section class="card"><h2>Your take, second by second</h2><p class="small muted">Loudness of your voice. Shaded bands are pauses; orange bands are long pauses. ' + (t.audio ? 'Tap a band to hear that moment.' : '') + '</p>' + C.timeline(t.res, ev.placed) + '</section>');
    var sp = scriptWithPauses(d, t, false);
    if (sp) h.push('<section class="card"><h2>Where you paused in the script</h2>' + sp + '</section>');
    h.push('<section class="card"><h2>Pace through the take</h2><p class="small muted">Estimated from the syllables in each part, including pauses.</p>' + C.paceBars(ev.parts || [], d.wpm) + '</section>');
    if (t.res.f0) h.push('<section class="card"><h2>Rise and fall of your voice</h2><p class="small muted">Your pitch around your usual pitch of ' + n0(t.res.f0) + ' Hz. A flat line sounds monotone; rises and falls keep listeners with you.</p>' + C.pitch(t.res) + '</section>');
    h.push('<section class="card"><h2>Pauses to look at</h2>' + pauseTable(d, t, false) + '</section>');
    h.push('<div class="btn-row"><a class="primary btn" href="#/p/' + esc(d.id) + '/practice">Another take</a>' + (t.audio ? '<button type="button" class="secondary" data-act="recheck">Measure again (sensitivity: ' + ({ 0.8: 'low', 1: 'normal', 1.25: 'high' })[d.sens] + ')</button>' : '') + '<button type="button" class="secondary" data-act="del-take">Delete this take</button></div>');
    return h.join('');
  };
  var player = { url: null, audio: null };
  function stopPlayer() {
    if (player.audio) { try { player.audio.pause(); } catch (e) {} }
    if (player.url) URL.revokeObjectURL(player.url);
    player = { url: null, audio: null };
  }
  function setupPlayer(d) {
    var t = selTake(d), box = document.getElementById('player');
    if (!t || !box || !t.audio) return;
    stopPlayer();
    var id = t.id;
    audioGet(id).then(function (blob) {
      var box2 = document.getElementById('player');
      if (!box2 || selTake(d) !== t) return;
      if (!blob) { t.audio = false; touch(d); box2.innerHTML = '<p class="small muted">The recording of this take is no longer on this device.</p>'; return; }
      player.url = URL.createObjectURL(blob);
      box2.innerHTML = '<audio controls preload="metadata" src="' + player.url + '" id="take-audio"></audio><button type="button" class="secondary small-btn" data-act="dl-audio">Download recording</button>';
      player.audio = document.getElementById('take-audio');
      player.audio.addEventListener('timeupdate', movePlayhead);
      player.audio.addEventListener('seeked', movePlayhead);
    }).catch(function () { var b = document.getElementById('player'); if (b) b.innerHTML = '<p class="small muted">The recording could not be loaded on this device.</p>'; });
  }
  function movePlayhead() {
    var ph = main.querySelector('.timeline .playhead');
    if (!ph || !player.audio) return;
    var l = +ph.getAttribute('data-l'), pw = +ph.getAttribute('data-pw'), dur = +ph.getAttribute('data-dur'), x = l + Math.min(1, player.audio.currentTime / dur) * pw;
    ph.setAttribute('x1', x.toFixed(1)); ph.setAttribute('x2', x.toFixed(1)); ph.removeAttribute('hidden');
  }

  // Takes
  STEP_FN.takes = function (d) {
    if (!d.takes.length) return '<section class="card empty-state"><h2>No takes yet</h2><p>Each time you practise with recording on, a take is added here so you can see your progress.</p><div class="btn-row"><a class="primary btn" href="#/p/' + esc(d.id) + '/practice">Practise now</a></div></section>';
    var rows = d.takes.map(function (t) { var ev = evalTake(d, t); return { t: t, ev: ev, n: t.n, wpm: ev.ok ? ev.wpm : NaN, score: ev.ok ? ev.score : NaN }; });
    var ok = rows.filter(function (x) { return x.ev.ok; }), h = [];
    h.push('<section class="card"><h2>Your progress</h2>' + plainBox(progressWords(d, ok)) + C.trend(ok, d.wpm) + '</section>');
    h.push('<section class="card"><h2>All takes</h2>' + takesTable(d, rows, false) + '</section>');
    return h.join('');
  };
  function takesTable(d, rows, forFile) {
    return '<div class="table-wrap"><table class="mini takes"><thead><tr><th>Take</th><th class="num">Time</th><th class="num">Pace</th><th class="num">Pauses</th><th class="num">Long</th><th class="num">At punctuation</th><th class="num">Variety</th><th class="num">Score</th>' + (forFile ? '' : '<th></th>') + '</tr></thead><tbody>' +
      rows.slice().reverse().map(function (x) {
        var t = x.t, ev = x.ev, r = t.res;
        return '<tr' + (t.id === (selTake(d) || {}).id && !forFile ? ' class="sel"' : '') + '><td>' + (forFile ? esc(takeName(t)) : '<button type="button" class="link-btn" data-act="open-take" data-id="' + esc(t.id) + '">' + esc(takeName(t)) + '</button>') + '</td>' +
          (ev.ok ? '<td class="num">' + clock(r.talk) + '</td><td class="num">' + (ev.wordsFromScript ? '' : '≈') + n0(ev.wpm) + '</td><td class="num">' + n0(r.pauses.length) + '</td><td class="num">' + n0(ev.longCount) + '</td><td class="num">' + (isFinite(ev.breakShare) ? Math.round(ev.breakShare * 100) + '%' : '–') + '</td><td class="num">' + n1(r.f0Sd) + '</td><td class="num"><strong>' + ev.score + '</strong></td>'
            : '<td colspan="7" class="muted">No speech found</td>') +
          (forFile ? '' : '<td><button type="button" class="icon-btn" data-act="del-take" data-id="' + esc(t.id) + '" aria-label="Delete take ' + t.n + '" title="Delete">✕</button></td>') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function progressWords(d, ok) {
    if (!ok.length) return ['No take could be measured yet.'];
    if (ok.length === 1) return ['One take so far, with a score of ' + ok[0].score + ' and a pace of ' + n0(ok[0].wpm) + ' words a minute. Record more takes to see how you improve.'];
    var a = ok[0], b = ok[ok.length - 1], out = [];
    out.push('Over ' + ok.length + ' takes your score went from ' + a.score + ' to <strong>' + b.score + '</strong>' + (b.score > a.score ? ', a gain of ' + (b.score - a.score) + ' points.' : b.score < a.score ? '. The last take was weaker than the first; look at its feedback.' : ', no change yet.'));
    var da = Math.abs(a.wpm - d.wpm), db2 = Math.abs(b.wpm - d.wpm);
    out.push('Your pace moved from ' + n0(a.wpm) + ' to ' + n0(b.wpm) + ' words a minute (target ' + d.wpm + ')' + (db2 < da - 3 ? ', closer to the target.' : db2 > da + 3 ? ', further from the target.' : '.'));
    var best = ok.reduce(function (m, x) { return x.score > m.score ? x : m; }, ok[0]);
    out.push('Your best take so far is take ' + best.n + ', with ' + best.score + '.');
    return out;
  }

  // Report
  function reportBody(d) {
    var t = selTake(d), sc = script(d), parts = [];
    parts.push('<header class="r-head"><p class="r-brand">SpeakEasy report</p><h1>' + esc(d.title) + '</h1><p class="muted">' + esc(dateText(new Date().toISOString())) + ' · ' + esc(plural(d.takes.length, 'take', 'takes')) +
      ' · target ' + clock(d.sec) + ' at ' + d.wpm + ' words a minute</p></header>');
    if (!t) { parts.push('<p>No takes yet.</p>'); return '<article class="report">' + parts.join('') + '</article>'; }
    var ev = evalTake(d, t), fb = feedback(d, t);
    parts.push('<section><h2>' + esc(takeName(t)) + '</h2>');
    if (!ev.ok) { parts.push(plainBox(fb.lines) + '</section>'); }
    else {
      parts.push('<div class="summary"><div class="ring-box">' + C.ring(ev.score) + '</div><div class="summary-text"><h3>' + esc(fb.worst ? 'Work next on: ' + CRIT[fb.worst][0].toLowerCase() : 'Everything measured is on target') + '</h3><p class="tip"><strong>Try this next time:</strong> ' + esc(fb.tip) + '</p></div></div>');
      parts.push(resultTiles(d, t) + plainBox(fb.lines) + '<h3>Scorecard</h3>' + scorecard(d, t, fb) + '</section>');
      parts.push('<section><h2>The take, second by second</h2><p class="small muted">Loudness of the voice; shaded bands are pauses and orange bands are long pauses.</p>' + C.timeline(t.res, ev.placed) + '</section>');
      var sp = scriptWithPauses(d, t, true);
      if (sp) parts.push('<section><h2>Where the pauses fell in the script</h2>' + sp + '</section>');
      parts.push('<section><h2>Pace through the take</h2>' + C.paceBars(ev.parts || [], d.wpm) + '</section>');
      if (t.res.f0) parts.push('<section><h2>Rise and fall of the voice</h2><p class="small muted">Pitch around the usual pitch of ' + n0(t.res.f0) + ' Hz.</p>' + C.pitch(t.res) + '</section>');
      parts.push('<section><h2>Pauses to look at</h2>' + pauseTable(d, t, true) + '</section>');
    }
    if (d.takes.length > 1) {
      var rows = d.takes.map(function (x) { var e = evalTake(d, x); return { t: x, ev: e, n: x.n, wpm: e.ok ? e.wpm : NaN, score: e.ok ? e.score : NaN }; }), ok = rows.filter(function (x) { return x.ev.ok; });
      parts.push('<section><h2>Progress over takes</h2>' + plainBox(progressWords(d, ok)) + C.trend(ok, d.wpm) + takesTable(d, rows, true) + '</section>');
    }
    if (sc.wordCount) parts.push('<section><h2>Script</h2><p class="small muted">' + n0(sc.wordCount) + ' words' + (sc.cues ? ', ' + plural(sc.cues, 'cue', 'cues') : '') + '.</p><div class="script-plain">' + esc(d.script).replace(/\n/g, '<br>') + '</div></section>');
    parts.push('<footer class="r-foot"><p>Made with SpeakEasy. Speech and pauses are found from the loudness of the sound (pauses are silences of 0.25 s or more); syllables are counted as loudness peaks in voiced sound after De Jong and Wempe (2009); pitch by autocorrelation after Boersma (1993). Pace counts the words of the script when the whole script was read, and is otherwise estimated from the syllables. Pause positions in the script are estimates. ' +
      (d.example ? 'The practice script was written for SpeakEasy; the people, companies and news in it are invented. ' : '') + 'SpeakEasy measures delivery, not content.</p></footer>');
    return '<article class="report">' + parts.join('') + '</article>';
  }
  STEP_FN.report = function (d) {
    return '<div class="btn-row report-actions"><button type="button" class="primary" data-act="report-download">Download report</button><button type="button" class="secondary" data-act="print">Print or save as PDF</button>' +
      '<button type="button" class="secondary" data-act="csv">Download results (CSV)</button><button type="button" class="secondary" data-act="export">Save practice as a file</button></div>' +
      '<p class="small muted">The report covers the take chosen on the Results tab' + (d.takes.length > 1 ? ' and your progress over all takes' : '') + '. It is a web page you can open on any device, email or print. The practice file keeps the script, targets and results (not the recordings) and opens again in SpeakEasy.</p>' + reportBody(d);
  };
  var reportCss = null;
  function getReportCss() {
    if (reportCss) return Promise.resolve(reportCss);
    return fetch('css/report.css').then(function (r) { return r.text(); }).then(function (t) { reportCss = t; return t; });
  }
  function csvAll(d) {
    var rows = [['SpeakEasy', d.title], ['Target pace (words a minute)', d.wpm], ['Target time (s)', d.sec], ['Long pause from (s)', d.longPause], [],
      ['Take', 'Date', 'Source', 'Whole script', 'Speaking time (s)', 'Pace (words a minute)', 'Words counted from', 'Pauses', 'Long pauses', 'Pauses at punctuation', 'Pauses in a phrase', 'Words between pauses', 'Time in pauses (%)', 'Syllables heard', 'Usual pitch (Hz)', 'Voice variety (semitones)', 'Voice level (dB)', 'End of phrase drop (dB)', 'Score']];
    d.takes.forEach(function (t) {
      var ev = evalTake(d, t), r = t.res;
      if (!ev.ok) { rows.push([t.n, t.date, t.source, t.whole ? 'yes' : 'no', 'no speech found']); return; }
      rows.push([t.n, t.date, t.source + (t.name ? ': ' + t.name : ''), t.whole ? 'yes' : 'no', r.talk.toFixed(2), ev.wpm.toFixed(1), ev.wordsFromScript ? 'script' : 'syllables', r.pauses.length, ev.longCount, ev.atBreak, ev.midSent, ev.wordsPerRun.toFixed(1), (ev.pauseShare * 100).toFixed(1), r.syl, r.f0 ? Math.round(r.f0) : '', isFinite(r.f0Sd) ? r.f0Sd.toFixed(2) : '', r.levelDb.toFixed(1), r.endDrop.toFixed(1), ev.score]);
    });
    var t = selTake(d);
    if (t && evalTake(d, t).ok) {
      rows.push([], ['Pauses in take ' + t.n], ['Start (s)', 'Length (s)', 'After the word', 'At punctuation', 'Long']);
      evalTake(d, t).placed.forEach(function (p) { rows.push([p.t.toFixed(2), p.len.toFixed(2), p.word, p.atBreak == null ? '' : p.atBreak ? 'yes' : 'no', p.long ? 'yes' : '']); });
    }
    return rows;
  }
  // ---------- input ----------
  function applyInput(t, final) {
    var d = current.d, path = t.getAttribute('data-path');
    if (!d || !path) return;
    var kind = t.getAttribute('data-kind');
    if (path === 'title') { d.title = t.value.slice(0, 120) || 'Speaking practice'; document.title = d.title + ' · SpeakEasy'; touch(d); return; }
    if (kind === 'script') {
      d.script = t.value.slice(0, MAX_SCRIPT); touch(d);
      var st = document.getElementById('script-stats'); if (st) st.innerHTML = scriptStats(d);
      return;
    }
    if (kind === 'bool') {
      var ks = path.split('.'); d[ks[0]][ks[1]] = t.checked; touch(d);
      if (path === 'prompter.mirror') { var pr = document.getElementById('prompter'); if (pr) pr.classList.toggle('mirror', t.checked); }
      if (path === 'prompter.record') {
        var sb = document.getElementById('pr-start'); if (sb) sb.textContent = t.checked ? '● Start and record' : '▶ Start';
        var rl = document.getElementById('rec-label'); if (rl) rl.textContent = t.checked ? 'Records when you start' : 'Not recording';
      }
      return;
    }
    if (kind === 'num') {
      if (!final && t.value === '') return;
      var v = Number(t.value);
      if (!isFinite(v)) return;
      if (path === 'wpm') d.wpm = Math.round(Math.min(260, Math.max(60, v)));
      else if (path === 'sec.m' || path === 'sec.s') {
        var m = Math.floor(d.sec / 60), s = d.sec % 60;
        if (path === 'sec.m') m = Math.min(15, Math.max(0, Math.round(v))); else s = Math.min(59, Math.max(0, Math.round(v)));
        d.sec = Math.max(10, Math.min(MAX_REC, m * 60 + s));
      }
      touch(d);
      if (final) { var ss = document.getElementById('script-stats'); if (ss) ss.innerHTML = scriptStats(d); }
      else { var s2 = document.getElementById('script-stats'); if (s2) s2.innerHTML = scriptStats(d); }
    }
  }
  main.addEventListener('input', function (e) { if (e.target.matches('[data-path]')) applyInput(e.target, false); });
  main.addEventListener('change', function (e) {
    var t = e.target, d = current.d;
    if (t.matches('[data-path]')) { applyInput(t, true); if (t.getAttribute('data-kind') === 'num' && t.getAttribute('data-path') !== 'title') { if (t.getAttribute('data-path') === 'wpm') t.value = d.wpm; } return; }
    if (t.matches('[data-take-whole]') && d) { var tk = selTake(d); if (tk) { tk.whole = t.checked; tk._k = null; touch(d); renderStep(); } return; }
    if (t.getAttribute('data-act-change') === 'sel' && d) { d.sel = t.value; touch(d); stopPlayer(); renderStep(); }
  });
  main.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && e.target.matches('input[data-path]')) { e.preventDefault(); applyInput(e.target, true); e.target.blur(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.pm[data-seek]')) { e.preventDefault(); seekTo(+e.target.getAttribute('data-seek')); }
  });
  document.addEventListener('keydown', function (e) {
    if (!P || current.step !== 'practice') return;
    if (e.target.matches('input, textarea, select, button') && e.target.id !== 'prompter' && e.key !== 'Escape') return;
    if (e.key === ' ') { e.preventDefault(); if (P.running) pauseRun(); else startRun(); }
    else if (e.key === 'Escape') { if (P.running) { e.preventDefault(); finishRun(); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); changeWpm(5); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); changeWpm(-5); }
    else if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); nudge(e.key === 'PageDown' ? 25 : 6); }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); nudge(e.key === 'PageUp' ? -25 : -6); }
  });
  function focusPrompter() { var b = document.getElementById('prompter'); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }
  document.addEventListener('fullscreenchange', function () {
    var pw = document.getElementById('pw'), fb = document.getElementById('pr-full');
    if (!document.fullscreenElement && pw && pw.classList.contains('full')) { pw.classList.remove('full'); if (fb) fb.textContent = 'Full screen'; setTimeout(function () { if (P) { measureLines(); placeText(); } }, 120); }
  });
  function nudge(n) {
    if (!P) return;
    if (P.d.prompter.mode === 'hand') { P.box.scrollBy({ top: n * P.d.prompter.size * 0.6, behavior: 'smooth' }); return; }
    P.pos = Math.max(0, Math.min(P.words.length, P.pos + n)); placeText();
  }
  function changeWpm(delta) {
    var d = current.d;
    if (!d) return;
    d.wpm = Math.min(260, Math.max(60, d.wpm + delta)); touch(d);
    var v = document.getElementById('wpm-v'); if (v) v.textContent = d.wpm;
  }
  function seekTo(t) {
    if (!player.audio) { toast('The recording of this take is not on this device.'); return; }
    try { player.audio.currentTime = Math.max(0, t - 1); var p = player.audio.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    var box = document.getElementById('player'); if (box && box.scrollIntoView && window.innerWidth < 700) box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  function closeMenus() { main.querySelectorAll('details.menu[open]').forEach(function (m) { m.open = false; }); }

  document.addEventListener('click', function (e) {
    if (!e.target.closest('details.menu')) closeMenus();
    var seek = e.target.closest('[data-seek]');
    if (seek && main.contains(seek)) { seekTo(+seek.getAttribute('data-seek')); return; }
    var setb = e.target.closest('[data-set]');
    if (setb && current.d) {
      var d0 = current.d, path = setb.getAttribute('data-set'), val = JSON.parse(setb.getAttribute('data-val')), ks = path.split('.');
      if (P && P.running && path !== 'prompter.size') { toast('Finish or pause the run before changing this.'); return; }
      if (ks.length === 2) d0[ks[0]][ks[1]] = val; else d0[path] = val;
      touch(d0);
      setb.parentNode.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b === setb)); });
      if (path === 'prompter.size' && P) { P.box.style.setProperty('--pfs', val + 'px'); measureLines(); placeText(); }
      else if (path === 'prompter.mode' && P) { P.box.classList.toggle('by-hand', val === 'hand'); P.box.scrollTop = 0; placeText(); }
      else if (path === 'longPause') { var st = document.getElementById('script-stats'); if (st) st.innerHTML = scriptStats(d0); }
      return;
    }
    if (e.target.closest('#ptext') && P && P.running && document.getElementById('pw').classList.contains('full')) { pauseRun(); return; }
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var act = btn.getAttribute('data-act'), d = current.d;
    if (act === 'new') {
      var t = D.TEMPLATES.filter(function (x) { return x.id === btn.getAttribute('data-t'); })[0] || D.TEMPLATES[D.TEMPLATES.length - 1];
      var nd = fromTemplate(t); items.push(nd); save(); go('#/p/' + nd.id + '/script');
    } else if (act === 'import') document.getElementById('import-file').click();
    else if (act === 'open-txt') document.getElementById('txt-file').click();
    else if (act === 'open-audio') document.getElementById('audio-file').click();
    else if (act === 'delete') {
      var id = btn.getAttribute('data-id'), it = find(id);
      if (it && confirm('Delete “' + it.title + '” and all its takes? This cannot be undone.')) {
        it.takes.forEach(function (x) { if (x.audio) audioDel(x.id); });
        items = items.filter(function (x) { return x.id !== id; }); save(); closeMenus(); go('#/');
      }
    } else if (act === 'hide-example' && d) { d.hideExample = true; touch(d); var b = main.querySelector('.example-banner'); if (b) b.remove(); }
    else if (act === 'duplicate' && d) {
      var cp = clean(JSON.parse(JSON.stringify(d))); cp.id = uid(); cp.title = (d.title + ' (copy)').slice(0, 120); cp.takes = []; cp.sel = ''; cp.created = cp.updated = new Date().toISOString();
      items.push(cp); save(); closeMenus(); toast('Copied, without the takes.'); go('#/p/' + cp.id + '/script');
    } else if (act === 'export' && d) {
      download(slug(d.title) + '.speakeasy.json', JSON.stringify({ app: 'SpeakEasy', version: 1, practice: d }), 'application/json'); closeMenus();
    } else if (act === 'csv' && d) { download(slug(d.title) + '-results.csv', csv(csvAll(d)), 'text/csv;charset=utf-8'); closeMenus(); }
    else if (act === 'wpm-up') changeWpm(5);
    else if (act === 'wpm-down') changeWpm(-5);
    else if (act === 'pr-start') { startRun(); focusPrompter(); }
    else if (act === 'pr-pause') { pauseRun(); focusPrompter(); }
    else if (act === 'pr-stop') finishRun();
    else if (act === 'pr-full') {
      var pw = document.getElementById('pw');
      if (pw.classList.contains('full')) { if (document.fullscreenElement) document.exitFullscreen().catch(function () {}); pw.classList.remove('full'); btn.textContent = 'Full screen'; }
      else { pw.classList.add('full'); btn.textContent = 'Exit full screen'; if (pw.requestFullscreen) pw.requestFullscreen().catch(function () {}); }
      setTimeout(function () { measureLines(); placeText(); }, 120);
      focusPrompter();
    }
    else if (act === 'recheck' && d) { var tk = selTake(d); if (tk) recheck(d, tk); }
    else if (act === 'del-take' && d) {
      var tid = btn.getAttribute('data-id') || (selTake(d) || {}).id, tk2 = d.takes.filter(function (x) { return x.id === tid; })[0];
      if (tk2 && confirm('Delete take ' + tk2.n + '? This cannot be undone.')) {
        if (tk2.audio) audioDel(tk2.id);
        d.takes = d.takes.filter(function (x) { return x.id !== tid; }); if (d.sel === tid) d.sel = ''; touch(d); save(); stopPlayer(); renderItem(d, current.step);
      }
    } else if (act === 'open-take' && d) { d.sel = btn.getAttribute('data-id'); touch(d); go('#/p/' + d.id + '/results'); }
    else if (act === 'dl-audio' && d) {
      var tk3 = selTake(d);
      audioGet(tk3.id).then(function (blob) { if (blob) download(slug(d.title) + '-take-' + tk3.n + '.wav', blob); }).catch(function () { toast('The recording could not be found.'); });
    }
    else if (act === 'print') window.print();
    else if (act === 'report-download' && d) {
      getReportCss().then(function (css) {
        var html = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(d.title) + ' · SpeakEasy report</title><style>' + css + '</style></head><body>' + reportBody(d) + '</body></html>';
        download(slug(d.title) + '-report.html', html, 'text/html');
      }).catch(function () { toast('The report could not be made. Try again.'); });
    }
  });
  window.addEventListener('resize', function () { if (P) { measureLines(); placeText(); } });
  document.addEventListener('fullscreenchange', function () {
    var pw = document.getElementById('pw'), b = document.getElementById('pr-full');
    if (!document.fullscreenElement && pw && pw.classList.contains('full')) { pw.classList.remove('full'); if (b) b.textContent = 'Full screen'; }
    setTimeout(function () { if (P) { measureLines(); placeText(); } }, 120);
  });
  document.addEventListener('visibilitychange', function () { if (document.hidden && P && P.running && !P.paused) pauseRun(); });

  document.getElementById('txt-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0], d = current.d;
    e.target.value = '';
    if (!f || !d) return;
    if (f.size > 400000) { toast('That file is too large for a script.'); return; }
    var r = new FileReader();
    r.onload = function () { d.script = String(r.result || '').slice(0, MAX_SCRIPT); touch(d); renderStep(); toast('Script opened.'); };
    r.readAsText(f);
  });
  document.getElementById('audio-file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0], d = current.d;
    e.target.value = '';
    if (f && d) analyseFile(d, f);
  });
  document.getElementById('import-file').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 8e6) { toast('That file is too large to be a SpeakEasy practice.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!data || data.app !== 'SpeakEasy' || !data.practice) throw new Error('bad');
        var d = clean(data.practice);
        if (!d) throw new Error('bad');
        d.takes.forEach(function (t) { t.audio = false; });
        if (find(d.id)) d.id = uid();
        items.push(d); save(); toast('Opened “' + d.title + '”.'); go('#/p/' + d.id + '/' + (d.takes.length ? 'results' : 'script'));
      } catch (err) { toast('That file is not a SpeakEasy practice.'); }
    };
    reader.readAsText(file);
  });

  // ---------- theme ----------
  var themeBtn = document.getElementById('theme');
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme');
    themeBtn.textContent = t === 'light' ? 'Light' : t === 'dark' ? 'Dark' : 'Auto';
    themeBtn.setAttribute('aria-label', 'Theme: ' + themeBtn.textContent + '. Change theme');
  }
  themeBtn.addEventListener('click', function () {
    var cur = localStorage.getItem(THEME) || 'auto', next = cur === 'auto' ? 'light' : cur === 'light' ? 'dark' : 'auto';
    try { localStorage.setItem(THEME, next); } catch (e) {}
    applyTheme(next);
  });
  applyTheme(localStorage.getItem(THEME) || 'auto');

  // ---------- install ----------
  var installPrompt = null, workerReady = !('serviceWorker' in navigator), ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function isInstalled() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function refreshInstall() {
    var can = !isInstalled() && ((installPrompt !== null && workerReady) || isIOS);
    var banner = document.getElementById('install-banner'), top = document.getElementById('install-top');
    if (banner) banner.hidden = !can;
    if (top) top.hidden = !can || !!banner;
  }
  function startInstall() {
    if (installPrompt) { var p = installPrompt; p.prompt(); p.userChoice.then(function (c) { if (c && c.outcome === 'accepted') installPrompt = null; refreshInstall(); }); return; }
    if (isIOS) { var dlg = document.getElementById('ios-install'); if (dlg && dlg.showModal) dlg.showModal(); else alert('To install: tap Share, then Add to Home Screen.'); }
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installPrompt = e; refreshInstall(); });
  window.addEventListener('appinstalled', function () { installPrompt = null; refreshInstall(); });
  document.addEventListener('click', function (e) { var t = e.target; if (t && (t.id === 'install-main' || t.id === 'install-top')) startInstall(); });
  window.addEventListener('hashchange', function () { refreshInstall(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
    navigator.serviceWorker.ready.then(function () { workerReady = true; refreshInstall(); });
  }

  window.addEventListener('hashchange', route);
  route();
})();
