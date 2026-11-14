(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const screens = { setup: $('setup'), play: $('play'), done: $('done') };

  const els = {
    words: $('words'), wordCount: $('wordCount'),
    interval: $('interval'), intervalValue: $('intervalValue'),
    rate: $('rate'), rateValue: $('rateValue'), voice: $('voice'),
    showWord: $('showWord'), repeatTwice: $('repeatTwice'),
    startBtn: $('startBtn'), warn: $('warn'),
    bar: $('bar'), counter: $('counter'), display: $('display'), status: $('status'),
    progress: $('progress'), calls: $('calls'), nonstop: $('nonstop'), backBtn: $('backBtn'),
    replayBtn: $('replayBtn'), pauseBtn: $('pauseBtn'), skipBtn: $('skipBtn'), stopBtn: $('stopBtn'),
    doneCount: $('doneCount'), doneList: $('doneList'), againBtn: $('againBtn'), editBtn: $('editBtn'),
  };

  const synth = window.speechSynthesis;
  const STORE_KEY = 'wordCaller.settings.v1';

  // ---------- Settings persistence ----------
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        words: els.words.value,
        interval: els.interval.value,
        rate: els.rate.value,
        voice: els.voice.value,
        showWord: els.showWord.checked,
        repeatTwice: els.repeatTwice.checked,
        calls: els.calls.value,
        nonstop: els.nonstop.checked,
      }));
    } catch (_) { /* storage unavailable */ }
  }
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch (_) { saved = {}; }
  if (saved.words) els.words.value = saved.words;
  if (saved.interval) els.interval.value = saved.interval;
  if (saved.rate) els.rate.value = saved.rate;
  if (typeof saved.showWord === 'boolean') els.showWord.checked = saved.showWord;
  if (typeof saved.repeatTwice === 'boolean') els.repeatTwice.checked = saved.repeatTwice;
  if (saved.calls) els.calls.value = saved.calls;
  if (typeof saved.nonstop === 'boolean') els.nonstop.checked = saved.nonstop;

  // ---------- Word parsing ----------
  function parseWords(text) {
    return text.split(/[\s,;]+/).map((w) => w.trim()).filter(Boolean);
  }
  function updateCount() {
    els.wordCount.textContent = parseWords(els.words.value).length;
  }

  // ---------- UI bindings ----------
  function updateLabels() {
    els.intervalValue.textContent = els.interval.value;
    els.rateValue.textContent = els.rate.value;
  }
  els.words.addEventListener('input', () => { updateCount(); save(); });
  els.interval.addEventListener('input', () => { updateLabels(); save(); });
  els.rate.addEventListener('input', () => { updateLabels(); save(); });
  [els.voice, els.showWord, els.repeatTwice].forEach((el) => el.addEventListener('change', save));
  document.querySelectorAll('[data-int]').forEach((b) =>
    b.addEventListener('click', () => { els.interval.value = b.dataset.int; updateLabels(); save(); }));
  function updateCalls() { els.calls.disabled = els.nonstop.checked; }
  els.calls.addEventListener('input', save);
  els.nonstop.addEventListener('change', () => { updateCalls(); save(); });
  updateLabels();
  updateCount();
  updateCalls();

  // ---------- Voices ----------
  let voices = [];
  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices();
    if (!voices.length) return;
    const current = els.voice.value || saved.voice;
    els.voice.innerHTML = '';
    const def = document.createElement('option');
    def.value = ''; def.textContent = 'Default voice';
    els.voice.appendChild(def);
    voices
      .slice()
      .sort((a, b) => (b.lang.startsWith('en') - a.lang.startsWith('en')) || a.lang.localeCompare(b.lang))
      .forEach((v) => {
        const o = document.createElement('option');
        o.value = v.voiceURI;
        o.textContent = `${v.name} (${v.lang})`;
        els.voice.appendChild(o);
      });
    if (current && voices.some((v) => v.voiceURI === current)) els.voice.value = current;
  }
  if (synth) {
    loadVoices();
    if ('onvoiceschanged' in synth) synth.onvoiceschanged = loadVoices;
  } else {
    els.warn.hidden = false;
    els.warn.textContent = 'Sorry, this browser does not support speech. Try Chrome or Safari.';
    els.startBtn.disabled = true;
  }

  // ---------- Game state ----------
  const state = {
    words: [], history: [], target: 0, index: -1, paused: false, running: false,
    timer: null, countdown: null, token: 0, utterance: null,
  };

  function show(name) {
    Object.entries(screens).forEach(([k, el]) => { el.hidden = k !== name; });
  }

  function clearTimers() {
    clearTimeout(state.timer);
    clearInterval(state.countdown);
    state.timer = null;
    state.countdown = null;
  }

  // Speak text; resolves when finished. Includes a safety timeout because some
  // mobile browsers occasionally never fire `onend`.
  function speak(text) {
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      const v = voices.find((x) => x.voiceURI === els.voice.value);
      if (v) { u.voice = v; u.lang = v.lang; }
      u.rate = parseFloat(els.rate.value) || 1;
      let finished = false;
      const done = () => { if (!finished) { finished = true; clearTimeout(safety); resolve(); } };
      const safety = setTimeout(done, 1500 + text.length * 250 / u.rate);
      u.onend = done;
      u.onerror = done;
      state.utterance = u; // keep a reference (prevents GC bug in Chrome)
      synth.speak(u);
    });
  }

  // Pick any word at random. The same word may come up again, even twice in a row.
  function randomWord() {
    return state.words[Math.floor(Math.random() * state.words.length)];
  }

  function render() {
    const n = state.index + 1;
    const finite = Number.isFinite(state.target);
    els.counter.textContent = finite ? `Word ${n} of ${state.target}` : `Word ${n}`;
    els.progress.hidden = !finite;
    if (finite) els.bar.style.width = `${(n / state.target) * 100}%`;
    els.backBtn.disabled = state.index <= 0;
    const word = state.history[state.index];
    els.display.textContent = els.showWord.checked ? word : '🔊';
    els.display.classList.remove('pulse');
    void els.display.offsetWidth; // restart animation
    els.display.classList.add('pulse');
  }

  async function sayCurrent() {
    const token = ++state.token;
    clearTimers();
    synth.cancel();
    render();
    els.status.textContent = 'Listen…';
    const word = state.history[state.index];
    await speak(word);
    if (els.repeatTwice.checked && token === state.token) {
      await wait(600);
      if (token === state.token) await speak(word);
    }
    if (token !== state.token || !state.running) return; // superseded
    scheduleNext();
  }

  function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

  function atEnd() {
    return state.index >= state.history.length - 1 && state.history.length >= state.target;
  }

  function scheduleNext() {
    clearTimers();
    if (state.paused) { els.status.textContent = 'Paused'; return; }
    if (atEnd()) {
      // last word: short pause then finish
      state.timer = setTimeout(finish, 800);
      els.status.textContent = '';
      return;
    }
    const ms = parseFloat(els.interval.value) * 1000;
    const end = Date.now() + ms;
    const tick = () => {
      const left = Math.max(0, (end - Date.now()) / 1000);
      els.status.textContent = `Next word in ${left.toFixed(1)} s`;
    };
    tick();
    state.countdown = setInterval(tick, 100);
    state.timer = setTimeout(next, ms);
  }

  // Move forward: replay history if we went back, otherwise pick a new random word.
  function next() {
    clearTimers();
    if (atEnd()) { finish(); return; }
    if (state.index >= state.history.length - 1) state.history.push(randomWord());
    state.index++;
    sayCurrent();
  }

  function back() {
    if (state.index <= 0) return;
    state.index--;
    sayCurrent();
  }

  function start() {
    const words = parseWords(els.words.value);
    if (!words.length) {
      els.warn.hidden = false;
      els.warn.textContent = 'Please enter at least one word.';
      els.words.focus();
      return;
    }
    els.warn.hidden = true;
    save();
    state.words = words;
    state.target = els.nonstop.checked ? Infinity : Math.max(1, parseInt(els.calls.value, 10) || words.length);
    state.history = [randomWord()];
    state.index = 0;
    state.paused = false;
    state.running = true;
    els.pauseBtn.textContent = '⏸ Pause';
    show('play');
    // Must speak directly inside the tap handler so iOS unlocks audio.
    sayCurrent();
  }

  // Stop shows the list of words called so far.
  function stop() {
    state.token++;
    finish();
  }

  function finish() {
    state.running = false;
    clearTimers();
    synth.cancel();
    const called = state.history.slice(0, Math.max(state.index + 1, 0));
    els.doneCount.textContent = called.length;
    els.doneList.innerHTML = '';
    called.forEach((w) => {
      const li = document.createElement('li');
      li.textContent = w;
      els.doneList.appendChild(li);
    });
    show('done');
    speak('All done!');
  }

  function togglePause() {
    if (!state.running) return;
    state.paused = !state.paused;
    els.pauseBtn.textContent = state.paused ? '▶ Resume' : '⏸ Pause';
    if (state.paused) {
      state.token++;          // abandon any in-progress word chain
      clearTimers();
      synth.cancel();
      els.status.textContent = 'Paused';
    } else {
      next();
    }
  }

  function unpause() {
    if (state.paused) { state.paused = false; els.pauseBtn.textContent = '⏸ Pause'; }
  }

  els.startBtn.addEventListener('click', start);
  els.stopBtn.addEventListener('click', stop);
  els.pauseBtn.addEventListener('click', togglePause);
  els.skipBtn.addEventListener('click', () => { if (state.running) { unpause(); next(); } });
  els.backBtn.addEventListener('click', () => { if (state.running) { unpause(); back(); } });
  els.replayBtn.addEventListener('click', () => { if (state.running) { unpause(); sayCurrent(); } });
  els.againBtn.addEventListener('click', start);
  els.editBtn.addEventListener('click', () => { synth && synth.cancel(); show('setup'); });

  // ---------- Offline support ----------
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
