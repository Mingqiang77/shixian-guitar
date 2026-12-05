/* 拾弦 · 零基础吉他课 — 页面交互与音频工具 */
(function () {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

  const CHORDS = window.CHORDS || {};
  const LESSONS = window.LESSONS || [];
  const STAGES = window.STAGES || [];
  const TOTAL_LESSONS = LESSONS.length;
  const STORAGE_KEY = "shixian-guitar-progress-v1";
  const STRINGS = [
    { number: 6, note: "E", octave: 2, frequency: 82.41, label: "低音 E" },
    { number: 5, note: "A", octave: 2, frequency: 110.0, label: "A" },
    { number: 4, note: "D", octave: 3, frequency: 146.83, label: "D" },
    { number: 3, note: "G", octave: 3, frequency: 196.0, label: "G" },
    { number: 2, note: "B", octave: 3, frequency: 246.94, label: "B" },
    { number: 1, note: "E", octave: 4, frequency: 329.63, label: "高音 E" }
  ];
  const STRING_OPEN_MIDI = [40, 45, 50, 55, 59, 64];
  const FINGER_NAMES = ["", "食指", "中指", "无名指", "小指"];
  const WEEK = [
    { day: 1, title: "坐下来，认识它", focus: "第 1–2 课：吉他结构 + 调音", minutes: 15, lesson: 1 },
    { day: 2, title: "让右手先响", focus: "第 3 课：空弦与 53231323", minutes: 20, lesson: 3 },
    { day: 3, title: "左手加入", focus: "第 4 课：按弦与爬格子", minutes: 20, lesson: 4 },
    { day: 4, title: "按响第一个和弦", focus: "第 6 课：Em + 逐弦检查", minutes: 20, lesson: 6 },
    { day: 5, title: "C 与 Am", focus: "第 7 课：两个和弦 + 锚点换指", minutes: 25, lesson: 7 },
    { day: 6, title: "G、D 与换和弦", focus: "第 8–9 课：低音切换 + 一分钟挑战", minutes: 25, lesson: 8 },
    { day: 7, title: "完整弹一遍", focus: "第 10–12 课：扫弦 + 第一首歌", minutes: 30, lesson: 12 }
  ];

  const state = {
    completed: new Set(),
    days: {}
  };

  let activeLessonId = null;
  let lastFocusedElement = null;
  let selectedChord = "Em";
  let selectedString = 0;
  let toastTimer = null;
  let audio = null;

  const toast = $("#toast");
  const lessonModal = $("#lessonModal");
  const modalScroll = $("#modalScroll");

  /* ----------------------------------------------------------------------
     Storage
     ---------------------------------------------------------------------- */

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (Array.isArray(saved.completed)) {
        saved.completed.forEach((id) => {
          const number = Number(id);
          if (Number.isInteger(number) && number >= 1 && number <= TOTAL_LESSONS) {
            state.completed.add(number);
          }
        });
      }
      if (saved.days && typeof saved.days === "object") {
        Object.keys(saved.days).forEach((day) => {
          if (WEEK.some((item) => String(item.day) === day)) {
            state.days[day] = Boolean(saved.days[day]);
          }
        });
      }
    } catch (error) {
      /* Local storage can be unavailable in private contexts. The site still works. */
    }
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        completed: Array.from(state.completed),
        days: state.days
      }));
    } catch (error) {
      showToast("浏览器没有允许保存进度，本次操作仅在当前页面有效。");
    }
  }

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("is-visible");
    }, 2600);
  }

  /* ----------------------------------------------------------------------
     Rendering: course roadmap
     ---------------------------------------------------------------------- */

  function stageForLesson(lesson) {
    return STAGES.find((stage) => stage.id === lesson.stage) || STAGES[0];
  }

  function renderStages() {
    const grid = $("#stageGrid");
    if (!grid) return;

    grid.innerHTML = STAGES.map((stage) => {
      const lessons = LESSONS.filter((lesson) => lesson.stage === stage.id);
      const rows = lessons.map((lesson) => {
        const completed = state.completed.has(lesson.id);
        return `
          <button class="lesson-row${completed ? " is-completed" : ""}" type="button" data-lesson-id="${lesson.id}" aria-label="第 ${lesson.id} 课：${escapeHTML(lesson.title)}，${lesson.duration} 分钟">
            <span class="lesson-number">${String(lesson.id).padStart(2, "0")}</span>
            <span>
              <span class="lesson-title">${escapeHTML(lesson.title)}</span>
              <span class="lesson-sub">${escapeHTML(lesson.summary)}</span>
            </span>
            <span class="lesson-duration">${lesson.duration} min</span>
            <span class="lesson-arrow" aria-hidden="true">→</span>
          </button>
        `;
      }).join("");

      return `
        <article class="stage-card" data-tone="${escapeHTML(stage.tone)}">
          <div class="stage-head">
            <div>
              <span class="stage-label">${escapeHTML(stage.label)}</span>
              <h3 class="stage-title">${escapeHTML(stage.title)}</h3>
            </div>
            <span class="stage-index" aria-hidden="true">${String(stage.id).padStart(2, "0")}</span>
          </div>
          <p class="stage-desc">${escapeHTML(stage.desc)}</p>
          <div class="stage-lessons">${rows}</div>
          <span class="stage-meta">${escapeHTML(stage.meta)}</span>
        </article>
      `;
    }).join("");
  }

  function updateProgressUI() {
    const count = state.completed.size;
    const headerText = $("#headerProgressText");
    const roadmapText = $("#roadmapProgressText");
    const roadmapBar = $("#roadmapProgressBar");
    const roadmap = $("#roadmapProgress");

    if (headerText) headerText.textContent = `${count} / ${TOTAL_LESSONS} 课`;
    if (roadmapText) roadmapText.textContent = `${count} / ${TOTAL_LESSONS}`;
    if (roadmapBar) roadmapBar.style.width = `${(count / TOTAL_LESSONS) * 100}%`;
    if (roadmap) roadmap.setAttribute("aria-valuenow", String(count));

    $$(".lesson-row[data-lesson-id]").forEach((row) => {
      const id = Number(row.dataset.lessonId);
      row.classList.toggle("is-completed", state.completed.has(id));
    });

    updateCompleteButton();
  }

  /* ----------------------------------------------------------------------
     Rendering: seven day plan
     ---------------------------------------------------------------------- */

  function renderWeek() {
    const list = $("#weekList");
    if (!list) return;
    list.innerHTML = WEEK.map((item) => {
      const done = Boolean(state.days[item.day]);
      return `
        <article class="week-row${done ? " is-done" : ""}" data-day-row="${item.day}">
          <button class="day-check" type="button" data-day-check="${item.day}" aria-pressed="${done}" aria-label="${done ? "取消第 " + item.day + " 天完成标记" : "标记第 " + item.day + " 天完成"}">${done ? "✓" : String(item.day).padStart(2, "0")}</button>
          <div class="day-content">
            <div class="day-heading">
              <strong class="day-title">第 ${item.day} 天 · ${escapeHTML(item.title)}</strong>
              <span class="day-minutes">${item.minutes} 分钟</span>
            </div>
            <span class="day-focus">${escapeHTML(item.focus)}</span>
          </div>
          <button class="day-open" type="button" data-open-lesson="${item.lesson}" aria-label="打开第 ${item.lesson} 课">去上课 <span aria-hidden="true">↗</span></button>
        </article>
      `;
    }).join("");
  }

  function updatePlanUI() {
    const count = WEEK.filter((item) => state.days[item.day]).length;
    const countNode = $("#planProgressCount");
    const bar = $("#planProgressBar");
    const progress = $("#planProgress");
    if (countNode) countNode.textContent = String(count);
    if (bar) bar.style.width = `${(count / WEEK.length) * 100}%`;
    if (progress) progress.setAttribute("aria-valuenow", String(count));

    $$("[data-day-row]").forEach((row) => {
      const day = row.dataset.dayRow;
      const done = Boolean(state.days[day]);
      row.classList.toggle("is-done", done);
      const button = $("[data-day-check]", row);
      if (button) {
        button.setAttribute("aria-pressed", String(done));
        button.setAttribute("aria-label", done ? `取消第 ${day} 天完成标记` : `标记第 ${day} 天完成`);
        button.textContent = done ? "✓" : String(day).padStart(2, "0");
      }
    });
  }

  function toggleDay(day) {
    const key = String(day);
    state.days[key] = !state.days[key];
    saveProgress();
    updatePlanUI();
    if (state.days[key]) {
      showToast(`第 ${day} 天完成 · 保持这个节奏`);
    }
  }

  /* ----------------------------------------------------------------------
     Chord diagrams
     ---------------------------------------------------------------------- */

  function chordSVG(chord, compact = false) {
    const width = compact ? 100 : 260;
    const height = compact ? 112 : 298;
    const left = compact ? 14 : 35;
    const right = compact ? 86 : 225;
    const top = compact ? 20 : 56;
    const fretGap = compact ? 17 : 41;
    const stringGap = (right - left) / 5;
    const bottom = top + fretGap * 5;
    const stringLabels = ["E", "A", "D", "G", "B", "e"];
    const xFor = (index) => left + stringGap * index;
    const yForFret = (fret) => top + (fret - 0.5) * fretGap;
    const dotRadius = compact ? 5 : 11;
    const markerY = top - (compact ? 8 : 14);

    let svg = `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHTML(chord.name)} 和弦指法图" focusable="false">`;

    for (let string = 0; string < 6; string += 1) {
      const x = xFor(string);
      svg += `<line class="dg-string" x1="${x}" y1="${top}" x2="${x}" y2="${bottom}"></line>`;
    }

    svg += `<line class="dg-nut" x1="${left - 2}" y1="${top}" x2="${right + 2}" y2="${top}" stroke-width="${compact ? 2.5 : 5}" stroke-linecap="round"></line>`;
    for (let fret = 1; fret <= 5; fret += 1) {
      const y = top + fretGap * fret;
      svg += `<line class="dg-fret" x1="${left}" y1="${y}" x2="${right}" y2="${y}"></line>`;
    }

    chord.frets.forEach((fret, string) => {
      const x = xFor(string);
      if (fret === 0) {
        svg += `<circle class="dg-open" cx="${x}" cy="${markerY}" r="${compact ? 3.4 : 5}"></circle>`;
      } else if (fret === -1) {
        const size = compact ? 3.2 : 4.6;
        svg += `<path class="dg-mute" d="M${x - size} ${markerY - size}L${x + size} ${markerY + size}M${x + size} ${markerY - size}L${x - size} ${markerY + size}"></path>`;
      } else {
        const y = yForFret(fret);
        svg += `<circle class="dg-dot" cx="${x}" cy="${y}" r="${dotRadius}"></circle>`;
        if (!compact) {
          svg += `<text class="dg-dot-text" x="${x}" y="${y + 3.4}">${chord.fingers[string] || ""}</text>`;
        }
      }
    });

    if (!compact) {
      stringLabels.forEach((label, index) => {
        svg += `<text class="dg-label" x="${xFor(index)}" y="${bottom + 18}">${label}</text>`;
      });
      svg += `<text class="dg-fret-label" x="${left - 11}" y="${top + 13}">1</text>`;
      svg += `<text class="dg-fret-label" x="${left - 11}" y="${top + fretGap * 2 + 13}">2</text>`;
      svg += `<text class="dg-fret-label" x="${left - 11}" y="${top + fretGap * 3 + 13}">3</text>`;
    }

    svg += "</svg>";
    return svg;
  }

  function renderChordSelector() {
    const selector = $("#chordSelector");
    if (!selector) return;

    selector.innerHTML = Object.keys(CHORDS).map((name) => {
      return `<button class="chord-pill${name === selectedChord ? " is-active" : ""}" type="button" data-chord="${escapeHTML(name)}" aria-pressed="${name === selectedChord}">${escapeHTML(name)}</button>`;
    }).join("");
  }

  function chordDifficultyLabel(level) {
    if (level <= 1) return "入门";
    if (level === 2) return "常用";
    return "进阶";
  }

  function selectChord(name) {
    if (!CHORDS[name]) return;
    selectedChord = name;
    const chord = CHORDS[name];

    $$(".chord-pill").forEach((pill) => {
      const active = pill.dataset.chord === name;
      pill.classList.toggle("is-active", active);
      pill.setAttribute("aria-pressed", String(active));
    });

    const diagram = $("#chordDiagram");
    if (diagram) diagram.innerHTML = chordSVG(chord);

    const nameNode = $("#chordName");
    if (nameNode) nameNode.textContent = chord.name;
    const fullNode = $("#chordFullName");
    if (fullNode) fullNode.textContent = chord.full;
    const eyebrow = $("#chordEyebrow");
    if (eyebrow) {
      eyebrow.textContent = chord.difficulty <= 1 ? "新手友好 · 先从这个开始" : chord.difficulty === 2 ? "常用和弦 · 值得练熟" : "进阶开放和弦 · 慢慢来";
    }
    const tip = $("#chordTip");
    if (tip) tip.textContent = chord.tip;

    const difficulty = $("#chordDifficulty");
    if (difficulty) {
      difficulty.setAttribute("aria-label", `难度 ${chord.difficulty} 星，共 3 星`);
      difficulty.innerHTML = `难度 ${[1, 2, 3].map((level) => `<i class="${level <= chord.difficulty ? "filled" : ""}"></i>`).join("")}<span class="sr-only">${chordDifficultyLabel(chord.difficulty)}</span>`;
    }

    const fingerList = $("#fingerList");
    if (fingerList) {
      const items = [];
      chord.frets.forEach((fret, string) => {
        if (fret > 0) {
          const finger = chord.fingers[string];
          items.push(`<li><b>${finger}</b>${FINGER_NAMES[finger] || "手指"} · ${6 - string} 弦 ${fret} 品</li>`);
        }
      });
      chord.frets.forEach((fret, string) => {
        if (fret === -1) {
          items.push(`<li><b>×</b>${6 - string} 弦不弹</li>`);
        }
      });
      if (!items.length) items.push("<li><b>○</b>六根弦全部空弦</li>");
      fingerList.innerHTML = items.join("");
    }

    const playButton = $("#playChord");
    if (playButton) playButton.textContent = `听一听 ${name}`;
  }

  /* ----------------------------------------------------------------------
     Audio engine: plucked strings, reference tones, metronome
     ---------------------------------------------------------------------- */

  function makeImpulse(context) {
    const seconds = 1.7;
    const length = Math.floor(context.sampleRate * seconds);
    const impulse = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = impulse.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.8);
      }
    }
    return impulse;
  }

  function getAudio() {
    if (audio) {
      if (audio.ctx.state === "suspended") audio.ctx.resume();
      return audio;
    }
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      showToast("当前浏览器不支持音频播放，换用最新版 Chrome 或 Edge 试试。");
      return null;
    }
    const ctx = new AudioContextClass();
    const master = ctx.createGain();
    master.gain.value = 0.62;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -20;
    compressor.knee.value = 20;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.003;
    compressor.release.value = 0.24;
    const reverb = ctx.createConvolver();
    reverb.buffer = makeImpulse(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.14;
    master.connect(compressor);
    master.connect(reverb);
    reverb.connect(wet);
    wet.connect(compressor);
    compressor.connect(ctx.destination);
    audio = { ctx, master, compressor, reverb, plucks: new Map() };
    if (ctx.state === "suspended") ctx.resume();
    return audio;
  }

  function makePluckBuffer(context, frequency) {
    const sampleRate = context.sampleRate;
    const length = Math.floor(sampleRate * 2.35);
    const buffer = context.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    const delay = Math.max(2, Math.round(sampleRate / frequency));
    const ring = new Float32Array(delay);
    let previous = 0;

    for (let i = 0; i < delay; i += 1) {
      const noise = Math.random() * 2 - 1;
      previous = previous * 0.34 + noise * 0.66;
      ring[i] = previous;
    }

    let index = 0;
    for (let i = 0; i < length; i += 1) {
      const current = ring[index];
      const next = ring[(index + 1) % delay];
      const damped = (current + next) * 0.5 * 0.9958;
      ring[index] = damped;
      const attack = Math.min(1, i / 90);
      const fade = Math.min(1, (length - i) / (sampleRate * 0.1));
      data[i] = current * 0.68 * attack * fade;
      index = (index + 1) % delay;
    }
    return buffer;
  }

  function midiToFrequency(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function playPluck(frequency, when, level = 0.8) {
    const a = getAudio();
    if (!a) return;
    const key = frequency.toFixed(2);
    let buffer = a.plucks.get(key);
    if (!buffer) {
      buffer = makePluckBuffer(a.ctx, frequency);
      a.plucks.set(key, buffer);
    }
    const source = a.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = a.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = Math.min(6800, Math.max(1800, frequency * 9));
    const gain = a.ctx.createGain();
    gain.gain.value = level * 0.34;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(a.master);
    source.start(when);
  }

  function playChord(name, when = null, level = 0.7) {
    const chord = CHORDS[name];
    if (!chord) return;
    const a = getAudio();
    if (!a) return;
    const start = when == null ? a.ctx.currentTime + 0.02 : when;
    let playableIndex = 0;
    chord.frets.forEach((fret, string) => {
      if (fret < 0) return;
      const frequency = midiToFrequency(STRING_OPEN_MIDI[string] + fret);
      playPluck(frequency, start + playableIndex * 0.038, level);
      playableIndex += 1;
    });
  }

  function playProgression() {
    const a = getAudio();
    if (!a) return;
    const beat = 60 / 65;
    const bar = beat * 4;
    const start = a.ctx.currentTime + 0.08;
    ["C", "G", "Am", "Fmaj7"].forEach((name, index) => {
      playChord(name, start + index * bar, 0.62);
    });
    showToast("四和弦循环 · 65 BPM · C – G – Am – Fmaj7");
  }

  function playReferenceTone(frequency, label) {
    const a = getAudio();
    if (!a) return;
    const now = a.ctx.currentTime + 0.03;
    const gain = a.ctx.createGain();
    const fundamental = a.ctx.createOscillator();
    const overtone = a.ctx.createOscillator();
    fundamental.type = "sine";
    overtone.type = "triangle";
    fundamental.frequency.value = frequency;
    overtone.frequency.value = frequency * 2;
    const overtoneGain = a.ctx.createGain();
    overtoneGain.gain.value = 0.06;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.3, now + 0.03);
    gain.gain.setValueAtTime(0.3, now + 1.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.1);
    fundamental.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(a.master);
    fundamental.start(now);
    overtone.start(now);
    fundamental.stop(now + 3.2);
    overtone.stop(now + 3.2);
    showToast(`正在播放 ${label} 的标准音`);
  }

  function playTimerChime() {
    const a = getAudio();
    if (!a) return;
    const now = a.ctx.currentTime + 0.03;
    [523.25, 659.25, 783.99].forEach((frequency, index) => {
      const start = now + index * 0.18;
      const oscillator = a.ctx.createOscillator();
      const gain = a.ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.17, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.25);
      oscillator.connect(gain);
      gain.connect(a.master);
      oscillator.start(start);
      oscillator.stop(start + 1.3);
    });
  }

  /* ----------------------------------------------------------------------
     Metronome
     ---------------------------------------------------------------------- */

  const metro = {
    bpm: 80,
    beats: 4,
    playing: false,
    currentBeat: 0,
    nextTime: 0,
    timer: null,
    visualTimers: [],
    tapTimes: []
  };

  function tempoName(bpm) {
    if (bpm < 60) return "慢板 · Adagio";
    if (bpm < 76) return "行板 · Andante";
    if (bpm < 108) return "中板 · Moderato";
    if (bpm < 120) return "小快板 · Allegretto";
    if (bpm < 168) return "快板 · Allegro";
    return "急板 · Presto";
  }

  function updateBpmUI() {
    const display = $("#bpmDisplay");
    if (display) display.textContent = String(metro.bpm);
    const name = $("#tempoName");
    if (name) name.textContent = tempoName(metro.bpm);
    const range = $("#bpmRange");
    if (range && Number(range.value) !== metro.bpm) range.value = String(metro.bpm);
  }

  function setBpm(value) {
    metro.bpm = Math.max(40, Math.min(200, Math.round(value)));
    updateBpmUI();
  }

  function renderBeatDots() {
    const dots = $("#beatDots");
    if (!dots) return;
    dots.innerHTML = Array.from({ length: metro.beats }, (_, index) => {
      return `<span class="beat-dot${index === 0 ? " is-downbeat" : ""}${index === metro.currentBeat ? " is-active" : ""}"></span>`;
    }).join("");
  }

  function setBeatActive(beat) {
    const dots = $$(".beat-dot");
    dots.forEach((dot, index) => dot.classList.toggle("is-active", index === beat));
  }

  function scheduleClick(when, accent) {
    const a = getAudio();
    if (!a) return;
    const oscillator = a.ctx.createOscillator();
    const gain = a.ctx.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(accent ? 1480 : 980, when);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.5 : 0.28, when + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.055);
    oscillator.connect(gain);
    gain.connect(a.master);
    oscillator.start(when);
    oscillator.stop(when + 0.07);
  }

  function scheduleBeatVisual(beat, when) {
    if (!audio) return;
    const delay = Math.max(0, (when - audio.ctx.currentTime) * 1000);
    const timer = window.setTimeout(() => setBeatActive(beat), delay);
    metro.visualTimers.push(timer);
  }

  function metroScheduler() {
    const a = audio;
    if (!a || !metro.playing) return;
    while (metro.nextTime < a.ctx.currentTime + 0.12) {
      const beat = metro.currentBeat % metro.beats;
      scheduleClick(metro.nextTime, beat === 0);
      scheduleBeatVisual(beat, metro.nextTime);
      metro.nextTime += 60 / metro.bpm;
      metro.currentBeat = (metro.currentBeat + 1) % metro.beats;
    }
  }

  function updateMetroButton() {
    const button = $("#metroToggle");
    const text = $("#metroToggleText");
    if (button) button.classList.toggle("is-playing", metro.playing);
    if (text) text.textContent = metro.playing ? "暂停节拍" : "开始节拍";
    const orbit = $(".tempo-orbit");
    if (orbit) orbit.classList.toggle("is-playing", metro.playing);
  }

  function startMetronome() {
    if (metro.playing) return;
    const a = getAudio();
    if (!a) return;
    metro.playing = true;
    metro.currentBeat = 0;
    metro.nextTime = a.ctx.currentTime + 0.09;
    metro.timer = window.setInterval(metroScheduler, 25);
    metroScheduler();
    updateMetroButton();
  }

  function stopMetronome() {
    if (!metro.playing && !metro.timer) return;
    metro.playing = false;
    window.clearInterval(metro.timer);
    metro.timer = null;
    metro.visualTimers.forEach((timer) => window.clearTimeout(timer));
    metro.visualTimers = [];
    setBeatActive(-1);
    updateMetroButton();
  }

  function toggleMetronome() {
    if (metro.playing) stopMetronome();
    else startMetronome();
  }

  function tapTempo() {
    const now = performance.now();
    if (metro.tapTimes.length && now - metro.tapTimes[metro.tapTimes.length - 1] > 2200) {
      metro.tapTimes = [];
    }
    metro.tapTimes.push(now);
    if (metro.tapTimes.length > 6) metro.tapTimes.shift();
    if (metro.tapTimes.length >= 2) {
      const intervals = [];
      for (let i = 1; i < metro.tapTimes.length; i += 1) {
        intervals.push(metro.tapTimes[i] - metro.tapTimes[i - 1]);
      }
      const average = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
      setBpm(60000 / average);
      showToast(`速度已设为 ${metro.bpm} BPM`);
    } else {
      showToast("继续点击，跟着心里的拍子");
    }
  }

  /* ----------------------------------------------------------------------
     Tuner
     ---------------------------------------------------------------------- */

  const tuner = {
    active: false,
    stream: null,
    analyser: null,
    source: null,
    sink: null,
    interval: null,
    data: null,
    history: [],
    lastSeen: 0,
    silent: true
  };

  function resetTunerReadout(message) {
    const string = STRINGS[selectedString];
    const note = $("#tunerNote");
    const octave = $("#tunerOctave");
    const frequency = $("#tunerFreq");
    const cents = $("#tunerCents");
    const feedback = $("#tunerFeedback");
    const marker = $("#tunerMarker");
    if (note) note.textContent = string.note;
    if (octave) octave.textContent = String(string.octave);
    if (frequency) frequency.textContent = `${string.frequency.toFixed(2)} Hz`;
    if (cents) {
      cents.textContent = "—";
      cents.classList.remove("is-in-tune");
    }
    if (feedback) {
      feedback.textContent = message || (tuner.active ? `拨响 ${string.number} 弦，等读数稳定` : "等待拨弦");
      feedback.classList.remove("is-in-tune", "is-off");
    }
    if (marker) {
      marker.style.left = "50%";
      marker.classList.remove("is-in-tune");
    }
    tuner.history = [];
    tuner.lastSeen = 0;
    tuner.silent = true;
  }

  function selectString(index) {
    if (!STRINGS[index]) return;
    selectedString = index;
    $$(".string-btn").forEach((button) => {
      const active = Number(button.dataset.string) === index;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    resetTunerReadout();
  }

  function setTunerPanelState(active) {
    const indicator = $("#micIndicator");
    const title = $("#micStatusTitle");
    const sub = $("#micStatusSub");
    const button = $("#tunerMicBtn");
    const hint = $("#tunerHint");
    if (indicator) indicator.classList.toggle("is-live", active);
    if (button) {
      button.disabled = false;
      button.textContent = active ? "关闭麦克风" : "开启麦克风";
      button.setAttribute("aria-pressed", String(active));
    }
    if (title) title.textContent = active ? "正在聆听" : "麦克风未开启";
    if (sub) sub.textContent = active ? "拨响当前选中的琴弦，读数会实时变化" : "允许麦克风后，拨响琴弦即可读数";
    if (hint && active) hint.textContent = "保持环境安静，一次只拨一根弦。读数稳定后，小幅转动调音旋钮。";
  }

  function tunerError(message) {
    const hint = $("#tunerHint");
    if (hint) hint.textContent = message;
    const title = $("#micStatusTitle");
    if (title) title.textContent = "麦克风未开启";
    const sub = $("#micStatusSub");
    if (sub) sub.textContent = "你仍然可以用「听标准音」来调音";
    const button = $("#tunerMicBtn");
    if (button) {
      button.disabled = false;
      button.textContent = "开启麦克风";
      button.removeAttribute("aria-busy");
    }
    showToast(message.length > 34 ? message.slice(0, 34) + "…" : message);
  }

  async function startTuner() {
    if (tuner.active) return;
    if (location.protocol === "file:") {
      tunerError("麦克风需要从本地服务打开网页才能使用。请关闭本页，双击文件夹里的 start.bat 重新进入。");
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      tunerError("这个浏览器无法使用麦克风，请换用最新版 Chrome 或 Edge。");
      return;
    }
    const button = $("#tunerMicBtn");
    if (button) {
      button.disabled = true;
      button.textContent = "正在请求权限…";
      button.setAttribute("aria-busy", "true");
    }
    const a = getAudio();
    if (!a) {
      if (button) button.disabled = false;
      return;
    }

    let requestedStream = null;
    try {
      requestedStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1
        }
      });
      const tunerTab = $("#tab-tuner");
      if (tunerTab && !tunerTab.classList.contains("is-active")) {
        requestedStream.getTracks().forEach((track) => track.stop());
        return;
      }
      await a.ctx.resume();
      tuner.stream = requestedStream;
      tuner.source = a.ctx.createMediaStreamSource(requestedStream);
      tuner.analyser = a.ctx.createAnalyser();
      tuner.analyser.fftSize = 2048;
      tuner.analyser.smoothingTimeConstant = 0.35;
      tuner.data = new Float32Array(tuner.analyser.fftSize);
      tuner.source.connect(tuner.analyser);
      // Keep the microphone graph alive without sending the input back to the speakers.
      tuner.sink = a.ctx.createGain();
      tuner.sink.gain.value = 0;
      tuner.analyser.connect(tuner.sink);
      tuner.sink.connect(a.ctx.destination);
      tuner.active = true;
      tuner.lastSeen = 0;
      tuner.history = [];
      tuner.silent = true;
      tuner.interval = window.setInterval(analyseTuner, 110);
      setTunerPanelState(true);
      resetTunerReadout(`拨响 ${STRINGS[selectedString].number} 弦，等读数稳定`);
      if (button) button.removeAttribute("aria-busy");
    } catch (error) {
      if (requestedStream) requestedStream.getTracks().forEach((track) => track.stop());
      let message = "麦克风没有成功开启，请稍后再试。";
      if (error && (error.name === "NotAllowedError" || error.name === "PermissionDeniedError")) {
        message = "麦克风权限被拒绝了。请在浏览器地址栏的权限设置里重新允许，然后刷新页面。";
      } else if (error && error.name === "NotFoundError") {
        message = "没有找到可用的麦克风。请检查设备是否连接，或改用「听标准音」。";
      } else if (error && error.name === "NotReadableError") {
        message = "麦克风可能被其他程序占用了，关闭会议或录音软件后再试。";
      }
      tunerError(message);
    } finally {
      if (button) {
        button.disabled = false;
        button.removeAttribute("aria-busy");
      }
    }
  }

  function stopTuner(notify = false) {
    if (tuner.interval) window.clearInterval(tuner.interval);
    tuner.interval = null;
    if (tuner.stream) {
      tuner.stream.getTracks().forEach((track) => track.stop());
    }
    if (tuner.source) {
      try { tuner.source.disconnect(); } catch (error) { /* already disconnected */ }
    }
    if (tuner.analyser) {
      try { tuner.analyser.disconnect(); } catch (error) { /* already disconnected */ }
    }
    if (tuner.sink) {
      try { tuner.sink.disconnect(); } catch (error) { /* already disconnected */ }
    }
    tuner.stream = null;
    tuner.source = null;
    tuner.analyser = null;
    tuner.sink = null;
    tuner.data = null;
    tuner.active = false;
    tuner.history = [];
    setTunerPanelState(false);
    resetTunerReadout("麦克风已关闭，可以继续用「听标准音」");
    const hint = $("#tunerHint");
    if (hint) hint.textContent = "麦克风权限只用于识别音高，声音不会离开你的设备。";
    if (notify) showToast("麦克风已关闭");
  }

  function toggleTuner() {
    if (tuner.active) stopTuner(true);
    else startTuner();
  }

  function correlationAt(buffer, start, length, lag) {
    let sum = 0;
    let energyA = 0;
    let energyB = 0;
    const limit = length - lag;
    for (let i = 0; i < limit; i += 1) {
      const a = buffer[start + i];
      const b = buffer[start + i + lag];
      sum += a * b;
      energyA += a * a;
      energyB += b * b;
    }
    const denominator = Math.sqrt(energyA * energyB);
    return denominator > 0 ? sum / denominator : 0;
  }

  function detectPitch(buffer, sampleRate, expectedFrequency) {
    const size = buffer.length;
    let rms = 0;
    for (let i = 0; i < size; i += 1) rms += buffer[i] * buffer[i];
    rms = Math.sqrt(rms / size);
    if (rms < 0.006) return -1;

    let start = 0;
    let end = size - 1;
    const threshold = 0.13;
    while (start < size * 0.4 && Math.abs(buffer[start]) < threshold) start += 1;
    while (end > size * 0.6 && Math.abs(buffer[end]) < threshold) end -= 1;
    if (end - start < size * 0.38) {
      start = 0;
      end = size - 1;
    }
    const length = end - start + 1;
    if (length < 400) return -1;

    // The player tells us which string they are tuning. Searching only around
    // its expected period avoids the classic octave / subharmonic mistakes of
    // a global autocorrelation peak.
    const expected = expectedFrequency || 110;
    const minLag = Math.max(2, Math.floor(sampleRate / (expected * 1.3)));
    const maxLag = Math.min(length - 2, Math.ceil(sampleRate / (expected * 0.75)));
    if (maxLag <= minLag) return -1;
    let bestLag = -1;
    let bestCorrelation = 0;

    for (let lag = minLag; lag <= maxLag; lag += 1) {
      const correlation = correlationAt(buffer, start, length, lag);
      if (correlation > bestCorrelation) {
        bestCorrelation = correlation;
        bestLag = lag;
      }
    }

    if (bestCorrelation < 0.76 || bestLag < 1) return -1;

    const previous = correlationAt(buffer, start, length, Math.max(1, bestLag - 1));
    const next = correlationAt(buffer, start, length, Math.min(length - 2, bestLag + 1));
    const denominator = 2 * (previous - 2 * bestCorrelation + next);
    let refinedLag = bestLag;
    if (Math.abs(denominator) > 0.0001) {
      const shift = (previous - next) / denominator;
      if (Math.abs(shift) <= 1) refinedLag = bestLag + shift;
    }
    return sampleRate / refinedLag;
  }

  function analyseTuner() {
    if (!tuner.active || !tuner.analyser || !tuner.data) return;
    if (document.hidden) return;
    const string = STRINGS[selectedString];
    const target = string.frequency;
    tuner.analyser.getFloatTimeDomainData(tuner.data);
    const rawFrequency = detectPitch(tuner.data, audio.ctx.sampleRate, target);

    if (!rawFrequency || rawFrequency < target * 0.78 || rawFrequency > target * 1.26) {
      if (performance.now() - tuner.lastSeen > 950 && !tuner.silent) {
        tuner.silent = true;
        const feedback = $("#tunerFeedback");
        if (feedback) {
          feedback.textContent = "再拨一下这根弦";
          feedback.classList.remove("is-in-tune", "is-off");
        }
      }
      return;
    }

    tuner.lastSeen = performance.now();
    tuner.silent = false;
    tuner.history.push(rawFrequency);
    if (tuner.history.length > 4) tuner.history.shift();
    const sorted = [...tuner.history].sort((a, b) => a - b);
    const frequency = sorted[Math.floor(sorted.length / 2)];
    const cents = 1200 * Math.log2(frequency / target);
    const clamped = Math.max(-50, Math.min(50, cents));
    const inTune = Math.abs(cents) <= 5;

    const freqNode = $("#tunerFreq");
    if (freqNode) freqNode.textContent = `${frequency.toFixed(1)} Hz`;
    const centsNode = $("#tunerCents");
    if (centsNode) {
      centsNode.textContent = `${cents > 0 ? "+" : ""}${Math.round(cents)} 音分`;
      centsNode.classList.toggle("is-in-tune", inTune);
    }
    const feedback = $("#tunerFeedback");
    if (feedback) {
      feedback.textContent = inTune ? "准了，保持住" : cents < 0 ? "偏低 · 慢慢拧紧" : "偏高 · 慢慢放松";
      feedback.classList.toggle("is-in-tune", inTune);
      feedback.classList.toggle("is-off", !inTune);
    }
    const marker = $("#tunerMarker");
    if (marker) {
      marker.style.left = `${50 + clamped * 0.9}%`;
      marker.classList.toggle("is-in-tune", inTune);
    }
  }

  function playSelectedReference() {
    const string = STRINGS[selectedString];
    playReferenceTone(string.frequency, `${string.number} 弦 ${string.note}`);
  }

  /* ----------------------------------------------------------------------
     Tabs
     ---------------------------------------------------------------------- */

  function activateTool(tool) {
    const tabs = $$(".studio-tab");
    const panels = $$(".tool-panel");
    tabs.forEach((tab) => {
      const active = tab.dataset.tool === tool;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
    });
    panels.forEach((panel) => {
      const active = panel.id === `panel-${tool}`;
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });

    if (tool !== "metronome") stopMetronome();
    if (tool !== "tuner" && tuner.active) stopTuner(false);
  }

  function setupTabs() {
    const tabs = $$(".studio-tab");
    tabs.forEach((tab, index) => {
      tab.addEventListener("click", () => activateTool(tab.dataset.tool));
      tab.addEventListener("keydown", (event) => {
        let nextIndex = null;
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          nextIndex = (index + 1) % tabs.length;
        } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          nextIndex = (index - 1 + tabs.length) % tabs.length;
        } else if (event.key === "Home") {
          nextIndex = 0;
        } else if (event.key === "End") {
          nextIndex = tabs.length - 1;
        }
        if (nextIndex !== null) {
          event.preventDefault();
          tabs[nextIndex].focus();
          activateTool(tabs[nextIndex].dataset.tool);
        }
      });
    });
  }

  /* ----------------------------------------------------------------------
     Lesson modal
     ---------------------------------------------------------------------- */

  function lessonChordCards(lesson) {
    if (!lesson.chords || !lesson.chords.length) return "";
    return `
      <div class="lesson-chords">
        ${lesson.chords.map((name) => {
          const chord = CHORDS[name];
          if (!chord) return "";
          return `
            <button class="lesson-chord-card" type="button" data-play-chord="${escapeHTML(name)}" aria-label="试听 ${escapeHTML(name)} 和弦">
              ${chordSVG(chord, true)}
              <span class="lesson-chord-copy"><strong>${escapeHTML(name)}</strong><span>${escapeHTML(chord.full)}</span></span>
              <span class="chord-card-play" aria-hidden="true">▶</span>
            </button>
          `;
        }).join("")}
      </div>
    `;
  }

  function lessonContentHTML(lesson) {
    const sections = lesson.sections.map((section, index) => {
      const list = section.list ? `<ul>${section.list.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>` : "";
      const pattern = section.pattern ? `<div class="pattern-block">${escapeHTML(section.pattern)}</div>` : "";
      const tab = section.tab ? `<pre class="tab-block">${escapeHTML(section.tab)}</pre>` : "";
      return `
        <section class="lesson-section">
          <h3><span>${String(index + 1).padStart(2, "0")}</span>${escapeHTML(section.h)}</h3>
          ${section.text ? `<p>${escapeHTML(section.text)}</p>` : ""}
          ${pattern}
          ${tab}
          ${list}
        </section>
      `;
    }).join("");

    let song = "";
    if (lesson.song) {
      song = `
        <div class="song-sheet">
          <div class="song-sheet-title"><strong>《晚风练习曲》</strong><span>原创练习歌 · 65 BPM · 4/4</span></div>
          ${lesson.song.map((line) => `
            <div class="song-line">
              <span class="song-chord">${escapeHTML(line.chord)}</span>
              <span class="song-text">${escapeHTML(line.text)}</span>
            </div>
          `).join("")}
        </div>
        <button class="text-btn progression-btn" type="button" data-play-progression>试听四和弦循环 <span aria-hidden="true">→</span></button>
      `;
    }

    return lessonChordCards(lesson) + sections + song;
  }

  function updateCompleteButton() {
    const button = $("#completeLesson");
    if (!button || activeLessonId == null) return;
    const completed = state.completed.has(activeLessonId);
    button.textContent = completed ? "✓ 已完成 · 点击取消" : "标记这一课完成";
    button.classList.toggle("is-complete", completed);
    button.setAttribute("aria-pressed", String(completed));
  }

  function setPageInert(inert) {
    ["#siteHeader", "#main", ".site-footer"].forEach((selector) => {
      const element = $(selector);
      if (element) element.inert = inert;
    });
  }

  function openLesson(id) {
    const lesson = LESSONS.find((item) => item.id === Number(id));
    if (!lesson) return;
    const wasOpen = lessonModal.classList.contains("is-open");
    if (!wasOpen) lastFocusedElement = document.activeElement;
    activeLessonId = lesson.id;
    setPageInert(true);
    const stage = stageForLesson(lesson);

    $("#modalStage").textContent = `${stage.label} · ${stage.title}`;
    $("#modalDuration").textContent = `${lesson.duration} 分钟`;
    $("#modalNumber").textContent = String(lesson.id).padStart(2, "0");
    $("#lessonModalTitle").textContent = lesson.title;
    $("#lessonModalIntro").textContent = lesson.intro;
    $("#lessonObjectives").innerHTML = lesson.objectives.map((item) => `<li>${escapeHTML(item)}</li>`).join("");
    $("#lessonContent").innerHTML = lessonContentHTML(lesson);
    $("#lessonPractice").textContent = lesson.practice;
    $("#lessonTip").textContent = lesson.tip;

    const index = LESSONS.findIndex((item) => item.id === lesson.id);
    const next = LESSONS[index + 1];
    const nextButton = $("#nextLesson");
    nextButton.innerHTML = next ? `下一课 <span aria-hidden="true">→</span>` : `回到课程列表 <span aria-hidden="true">→</span>`;

    updateCompleteButton();
    lessonModal.classList.add("is-open");
    lessonModal.setAttribute("aria-hidden", "false");
    document.body.classList.add("modal-open");
    modalScroll.scrollTop = 0;
    window.setTimeout(() => {
      const closeButton = $(".modal-close");
      if (closeButton) closeButton.focus({ preventScroll: true });
    }, 60);
  }

  function closeLesson() {
    if (!lessonModal.classList.contains("is-open")) return;
    lessonModal.classList.remove("is-open");
    lessonModal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("modal-open");
    setPageInert(false);
    if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
      lastFocusedElement.focus({ preventScroll: true });
    }
  }

  function completeActiveLesson() {
    if (activeLessonId == null) return;
    const id = activeLessonId;
    if (state.completed.has(id)) {
      state.completed.delete(id);
      showToast(`已取消第 ${id} 课的完成标记`);
    } else {
      state.completed.add(id);
      showToast(`第 ${id} 课完成 · 进度已保存`);
    }
    saveProgress();
    updateProgressUI();
  }

  function goToNextLesson() {
    if (activeLessonId == null) return;
    const index = LESSONS.findIndex((item) => item.id === activeLessonId);
    const next = LESSONS[index + 1];
    if (next) {
      openLesson(next.id);
      return;
    }
    closeLesson();
    if (state.completed.size === TOTAL_LESSONS) {
      showToast("12 节课全部完成，去弹一首完整的歌吧。");
    } else {
      showToast("已经到最后一课，别急着走，再弹一遍吧。");
      document.querySelector("#roadmap").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function trapModalFocus(event) {
    if (!lessonModal.classList.contains("is-open")) return;
    if (event.key === "Escape") {
      event.preventDefault();
      closeLesson();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = $$("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])", lessonModal)
      .filter((element) => !element.disabled && element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /* ----------------------------------------------------------------------
     Practice timer
     ---------------------------------------------------------------------- */

  const TIMER_TOTAL = 20 * 60;
  const timerState = {
    left: TIMER_TOTAL,
    running: false,
    endAt: 0,
    interval: null
  };

  function formatTimer(seconds) {
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
  }

  function renderTimer() {
    const display = $("#timerDisplay");
    const stateNode = $("#timerState");
    const button = $("#timerToggle");
    const dial = $("#timerDial");
    if (display) display.textContent = formatTimer(timerState.left);
    if (stateNode) {
      if (!timerState.running && timerState.left === 0) stateNode.textContent = "时间到";
      else if (timerState.running) stateNode.textContent = "专注中";
      else if (timerState.left < TIMER_TOTAL) stateNode.textContent = "已暂停";
      else stateNode.textContent = "准备开始";
    }
    if (button) {
      if (!timerState.running && timerState.left === 0) button.textContent = "再来一轮";
      else button.textContent = timerState.running ? "暂停计时" : "开始计时";
    }
    if (dial) {
      const progress = ((TIMER_TOTAL - timerState.left) / TIMER_TOTAL) * 100;
      dial.style.setProperty("--progress", progress.toFixed(2));
    }
  }

  function timerTick() {
    if (!timerState.running) return;
    const left = Math.max(0, Math.ceil((timerState.endAt - Date.now()) / 1000));
    if (left !== timerState.left) {
      timerState.left = left;
      renderTimer();
    }
    if (left === 0) finishTimer();
  }

  function startTimer() {
    if (timerState.left <= 0) timerState.left = TIMER_TOTAL;
    timerState.running = true;
    timerState.endAt = Date.now() + timerState.left * 1000;
    window.clearInterval(timerState.interval);
    timerState.interval = window.setInterval(timerTick, 250);
    renderTimer();
  }

  function pauseTimer() {
    if (!timerState.running) return;
    timerState.left = Math.max(0, Math.ceil((timerState.endAt - Date.now()) / 1000));
    timerState.running = false;
    window.clearInterval(timerState.interval);
    timerState.interval = null;
    renderTimer();
  }

  function finishTimer() {
    timerState.running = false;
    timerState.left = 0;
    window.clearInterval(timerState.interval);
    timerState.interval = null;
    renderTimer();
    playTimerChime();
    showToast("20 分钟到了。站起来走一走，手指也要休息。");
  }

  function resetTimer() {
    timerState.running = false;
    timerState.left = TIMER_TOTAL;
    window.clearInterval(timerState.interval);
    timerState.interval = null;
    renderTimer();
  }

  function toggleTimer() {
    if (timerState.running) pauseTimer();
    else startTimer();
  }

  /* ----------------------------------------------------------------------
     Event wiring
     ---------------------------------------------------------------------- */

  function setupHeader() {
    const header = $("#siteHeader");
    const menuToggle = $("#menuToggle");
    const nav = $("#mainNav");

    const onScroll = () => {
      if (header) header.classList.toggle("is-scrolled", window.scrollY > 12);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    if (menuToggle) {
      menuToggle.addEventListener("click", () => {
        const open = !document.body.classList.contains("nav-open");
        document.body.classList.toggle("nav-open", open);
        menuToggle.setAttribute("aria-expanded", String(open));
        menuToggle.setAttribute("aria-label", open ? "关闭导航菜单" : "打开导航菜单");
      });
    }

    if (nav) {
      nav.addEventListener("click", (event) => {
        if (event.target.closest("a")) {
          document.body.classList.remove("nav-open");
          if (menuToggle) {
            menuToggle.setAttribute("aria-expanded", "false");
            menuToggle.setAttribute("aria-label", "打开导航菜单");
          }
        }
      });
    }

    document.addEventListener("click", (event) => {
      if (!document.body.classList.contains("nav-open")) return;
      if (event.target.closest("#siteHeader")) return;
      document.body.classList.remove("nav-open");
      if (menuToggle) {
        menuToggle.setAttribute("aria-expanded", "false");
        menuToggle.setAttribute("aria-label", "打开导航菜单");
      }
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && document.body.classList.contains("nav-open")) {
        document.body.classList.remove("nav-open");
        if (menuToggle) {
          menuToggle.setAttribute("aria-expanded", "false");
          menuToggle.setAttribute("aria-label", "打开导航菜单");
          menuToggle.focus();
        }
      }
    });
  }

  function setupReveal() {
    const items = $$(".reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach((item) => item.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: "0px 0px -7% 0px" });
    items.forEach((item) => observer.observe(item));
  }

  function setupFAQ() {
    const items = $$(".faq-item");
    items.forEach((item) => {
      item.addEventListener("toggle", () => {
        if (!item.open) return;
        items.forEach((other) => {
          if (other !== item) other.open = false;
        });
      });
    });
  }

  function setupGlobalEvents() {
    document.addEventListener("click", (event) => {
      const start = event.target.closest("[data-start-first]");
      if (start) {
        openLesson(1);
        return;
      }

      const lessonTrigger = event.target.closest("[data-lesson-id]");
      if (lessonTrigger) {
        openLesson(Number(lessonTrigger.dataset.lessonId));
        return;
      }

      const dayOpen = event.target.closest("[data-open-lesson]");
      if (dayOpen) {
        openLesson(Number(dayOpen.dataset.openLesson));
        return;
      }

      const closeTrigger = event.target.closest("[data-close-lesson]");
      if (closeTrigger) {
        closeLesson();
        return;
      }

      const dayCheck = event.target.closest("[data-day-check]");
      if (dayCheck) {
        toggleDay(dayCheck.dataset.dayCheck);
        return;
      }

      const lessonChord = event.target.closest("[data-play-chord]");
      if (lessonChord) {
        const name = lessonChord.dataset.playChord;
        playChord(name);
        showToast(`正在弹响 ${name}`);
        return;
      }

      const progression = event.target.closest("[data-play-progression]");
      if (progression) {
        playProgression();
      }
    });

    document.addEventListener("keydown", trapModalFocus);

    const completeButton = $("#completeLesson");
    if (completeButton) completeButton.addEventListener("click", completeActiveLesson);

    const nextButton = $("#nextLesson");
    if (nextButton) nextButton.addEventListener("click", goToNextLesson);

    const resetButton = $("#resetProgress");
    if (resetButton) {
      resetButton.addEventListener("click", () => {
        const confirmed = window.confirm("要清空课程进度和七天打卡记录吗？这个操作不可撤销。");
        if (!confirmed) return;
        state.completed.clear();
        state.days = {};
        saveProgress();
        updateProgressUI();
        updatePlanUI();
        resetTimer();
        showToast("学习进度已重置，从第 1 课重新开始。");
      });
    }
  }

  function setupChords() {
    renderChordSelector();
    selectChord(selectedChord);

    const selector = $("#chordSelector");
    if (selector) {
      selector.addEventListener("click", (event) => {
        const pill = event.target.closest("[data-chord]");
        if (!pill) return;
        selectChord(pill.dataset.chord);
      });
    }

    const playButton = $("#playChord");
    if (playButton) {
      playButton.addEventListener("click", () => {
        playChord(selectedChord);
        showToast(`正在弹响 ${selectedChord}`);
      });
    }

    const random = $("#randomChord");
    if (random) {
      random.addEventListener("click", () => {
        const names = Object.keys(CHORDS).filter((name) => name !== selectedChord);
        const next = names[Math.floor(Math.random() * names.length)];
        selectChord(next);
        showToast(`换一个：${next}`);
      });
    }

    const progression = $("#playProgression");
    if (progression) progression.addEventListener("click", playProgression);

    const heroMini = $("#heroMiniChord");
    if (heroMini && CHORDS.Em) heroMini.innerHTML = chordSVG(CHORDS.Em, true);
  }

  function setupMetronome() {
    renderBeatDots();
    updateBpmUI();

    const range = $("#bpmRange");
    if (range) {
      range.addEventListener("input", () => setBpm(Number(range.value)));
    }

    $$("[data-bpm-step]").forEach((button) => {
      button.addEventListener("click", () => setBpm(metro.bpm + Number(button.dataset.bpmStep)));
    });

    const toggle = $("#metroToggle");
    if (toggle) toggle.addEventListener("click", toggleMetronome);

    const tap = $("#tapTempo");
    if (tap) tap.addEventListener("click", tapTempo);

    const signature = $("#timeSignature");
    if (signature) {
      signature.addEventListener("change", () => {
        metro.beats = Number(signature.value) || 4;
        metro.currentBeat = 0;
        renderBeatDots();
        if (metro.playing) {
          stopMetronome();
          startMetronome();
        }
      });
    }
  }

  function setupTuner() {
    $$(".string-btn").forEach((button) => {
      button.addEventListener("click", () => selectString(Number(button.dataset.string)));
    });

    const micButton = $("#tunerMicBtn");
    if (micButton) micButton.addEventListener("click", toggleTuner);

    const toneButton = $("#tunerToneBtn");
    if (toneButton) toneButton.addEventListener("click", playSelectedReference);

    selectString(0);
    setTunerPanelState(false);
  }

  function setupTimer() {
    renderTimer();
    const toggle = $("#timerToggle");
    if (toggle) toggle.addEventListener("click", toggleTimer);
    const reset = $("#timerReset");
    if (reset) reset.addEventListener("click", resetTimer);
  }

  function setupMisc() {
    const year = $("#footerYear");
    if (year) year.textContent = String(new Date().getFullYear());
  }

  function stopAudioOnHide() {
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) return;
      stopMetronome();
      if (tuner.active) stopTuner(false);
    });
    window.addEventListener("pagehide", () => {
      stopMetronome();
      if (tuner.stream) tuner.stream.getTracks().forEach((track) => track.stop());
    });
  }

  function init() {
    loadProgress();
    renderStages();
    renderWeek();
    updateProgressUI();
    updatePlanUI();
    setupHeader();
    setupReveal();
    setupFAQ();
    setupGlobalEvents();
    setupTabs();
    setupChords();
    setupMetronome();
    setupTuner();
    setupTimer();
    setupMisc();
    stopAudioOnHide();
  }

  init();
})();
