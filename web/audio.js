// ============ 聲音：8-bit 即時合成（方波 ×2、三角波、雜訊），不放音檔 ============
// 設定存在本機：音樂、音效音量（0～100）、靜音、震動
const SETTINGS = (() => {
  const d = {music: 60, sfx: 80, mute: false, vibrate: true, shake: true};
  try { return Object.assign(d, JSON.parse(localStorage.getItem('em-settings') || '{}')); } catch (e) { return d; }
})();
function saveSettings() { try { localStorage.setItem('em-settings', JSON.stringify(SETTINGS)); } catch (e) {} AU.applyVol(); }

var AU = (() => {
  let ctx = null, comp, master, musicBus, musicLP, sfxBus, echo, echoGain, noiseBuf;
  const lastPlay = {};
  let voices = 0, prio = false;
  // 音樂內部音量比原本高約 12 dB（手機外放時音樂原本比按鈕聲小很多）
  const MUSIC_K = 1.4;
  // 關鍵音：聲部滿了也要響
  const KEY = new Set(['perfect', 'heavy', 'interrupt', 'shatter', 'heart', 'warn', 'lethal', 'hurt', 'enemyDie', 'block', 'playerDie', 'bossIn']);
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try { ctx = new AC(); } catch (e) { return false; }
    comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
    master = ctx.createGain(); master.connect(comp); comp.connect(ctx.destination);
    musicLP = ctx.createBiquadFilter(); musicLP.type = 'lowpass'; musicLP.frequency.value = 18000;
    musicBus = ctx.createGain(); musicBus.connect(musicLP); musicLP.connect(master);
    // 沉沒水道的回音
    echo = ctx.createDelay(1); echo.delayTime.value = 0.28; echoGain = ctx.createGain(); echoGain.gain.value = 0;
    musicBus.connect(echo); echo.connect(echoGain); echoGain.connect(echo); echoGain.connect(musicLP);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    applyVol();
    return true;
  }
  function applyVol() {
    if (!ctx) return;
    const m = SETTINGS.mute ? 0 : 1, t = ctx.currentTime;
    musicBus.gain.setTargetAtTime(m * (SETTINGS.music / 100) * MUSIC_K, t, 0.05);
    sfxBus.gain.setTargetAtTime(m * (SETTINGS.sfx / 100) * 0.6, t, 0.02);
  }
  function start() {
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (!seq.timer) seq.timer = setInterval(schedule, 50);
  }
  // 切到背景時暫停音訊
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else ctx.resume(); });

  // ---------- 基本發聲 ----------
  function osc(type, freq, t, dur, vol, bus, o = {}) {
    if (bus === sfxBus && voices >= (prio ? 22 : 16)) return;
    const g = ctx.createGain(), s = ctx.createOscillator();
    s.type = type; s.frequency.setValueAtTime(freq, t);
    if (o.slide) s.frequency.exponentialRampToValueAtTime(Math.max(20, o.slide), t + dur);
    if (type === 'square' && o.duty) { /* 方波固定 50%，以音色區分即可 */ }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.att || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + 0.02);
    if (bus === sfxBus) { voices++; s.onended = () => voices--; }
  }
  function noise(t, dur, vol, bus, f = 4000, type = 'bandpass') {
    if (bus === sfxBus && voices >= (prio ? 22 : 16)) return;
    const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; fl.type = type; fl.frequency.value = f; fl.Q.value = 0.8;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(bus); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
    if (bus === sfxBus) { voices++; src.onended = () => voices--; }
  }
  const S = (type, f, dur, vol, d = 0, o) => osc(type, f, ctx.currentTime + d, dur, vol, sfxBus, o);
  const N = (dur, vol, f, d = 0, type) => noise(ctx.currentTime + d, dur, vol, sfxBus, f, type);
  // 帶通雜訊由 f0 掃到 f1（熔煉、光團前的上揚）
  function sweep(dur, vol, f0, f1, d = 0) {
    if (voices >= (prio ? 22 : 16)) return;
    const t = ctx.currentTime + d, src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = noiseBuf; fl.type = 'bandpass'; fl.Q.value = 2;
    fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl); fl.connect(g); g.connect(sfxBus); src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
    voices++; src.onended = () => voices--;
  }
  const SCALE = [0, 2, 4, 5, 7, 9, 11, 12, 14];   // 熔煉的「叮」：第 1 格 Do、第 2 格 Re……
  // 音樂壓低 0.3 秒（破防、頭目登場、神話掉落）
  function duck(hold = 0) { if (!ctx) return; const t = ctx.currentTime, g = musicBus.gain, v = SETTINGS.mute ? 0 : (SETTINGS.music / 100) * MUSIC_K; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v * 0.3, t + 0.03); if (hold) g.setValueAtTime(v * 0.3, t + 0.03 + hold); g.linearRampToValueAtTime(v, t + 0.03 + hold + (hold ? 0.4 : 0.25)); }   // hold：壓低後維持幾秒

  // ---------- 音效 ----------
  const STEP_MAT = [
    () => { N(0.09, 0.18, 1800); N(0.05, 0.08, 5000, 0.03); },                 // 落葉
    () => { N(0.12, 0.16, 900, 0, 'lowpass'); S('sine', 700, 0.08, 0.05, 0, {slide: 300}); },   // 水花
    () => { N(0.07, 0.2, 2500); N(0.05, 0.12, 1200, 0.04); },                  // 碎石
    () => { N(0.14, 0.14, 6000, 0, 'highpass'); },                             // 雪
    () => { S('sine', 160, 0.12, 0.1, 0, {slide: 90}); N(0.08, 0.05, 600, 0, 'lowpass'); },   // 黏液
    () => { N(0.06, 0.16, 1500); N(0.06, 0.06, 1500, 0.14); },                 // 石板回音
  ];
  const FX = {
    tap: () => S('square', 880, 0.04, 0.05),
    open: () => { S('square', 660, 0.05, 0.05); S('square', 990, 0.06, 0.05, 0.04); },
    close: () => { S('square', 990, 0.05, 0.04); S('square', 660, 0.06, 0.04, 0.04); },
    step: p => STEP_MAT[p && p.mat || 0](),
    // 命中依級數：抗性悶「咚」、一般三層、後續段數去掉身體層並升音、弱點多一聲「叮」、爆擊加兩聲金屬尖響
    hit: (p = {}) => {
      const tier = p.tier || 'normal', idx = p.idx || 0;
      const c = Math.min(20, p.combo || 0), base = 220 * Math.pow(2, c / 24) * Math.pow(2, Math.min(6, idx) / 12);
      if (tier === 'resist') { N(0.08, 0.2, 500, 0, 'lowpass'); S('square', 600, 0.05, 0.08, 0, {slide: 400}); return; }
      const crit = tier === 'crit' || tier === 'weakcrit';
      N(0.04, 0.22, 2400); S('triangle', 520, 0.06, 0.1, 0, {slide: 260});
      if (!idx) S('square', base, 0.07, crit ? 0.14 : 0.1, 0, {slide: base * 0.5});
      if (tier === 'weak' || tier === 'weakcrit') S('square', base * 4, 0.1, 0.08, 0.02);
      if (crit) { S('square', 1568, 0.14, 0.07, 0.005); S('square', 2349, 0.12, 0.05, 0.01); N(0.05, 0.12, 7500, 0, 'highpass'); }
      if (tier === 'brkhit') S('square', base * 2, 0.12, 0.08, 0.02, {slide: base});
    },
    miss: () => N(0.12, 0.1, 3000, 0, 'highpass'),
    whoosh: () => { sweep(0.14, 0.12, 900, 4500); },
    block: () => { S('square', 1175, 0.12, 0.08); S('square', 1760, 0.1, 0.05, 0.01); N(0.05, 0.14, 5000, 0, 'highpass'); S('triangle', 330, 0.08, 0.1); },
    interrupt: () => { S('square', 1320, 0.16, 0.09); S('square', 1980, 0.14, 0.06, 0.01); S('square', 660, 0.1, 0.08, 0.03, {slide: 1320}); N(0.06, 0.16, 5500, 0, 'highpass'); },
    clink: () => { S('square', 2093, 0.04, 0.04); N(0.02, 0.05, 8000, 0, 'highpass'); },
    hurt: (p = {}) => { S('square', 160, 0.15, 0.16, 0, {slide: 70}); N(0.12, 0.2, 800); N(0.05, 0.14, 1600); if (p.big) S('square', 233, 0.12, 0.1, 0, {slide: 117}); },
    // 破防值被削：小裂聲，剩越少音越高
    crack: (p = {}) => { const left = Math.max(0, p.left || 0); S('square', 1400 - left * 120, 0.05, 0.08); N(0.04, 0.12, 4500 - left * 300); },
    shatter: (p = {}) => { if (p.duck !== false) duck(); N(0.3, 0.3, 3200); S('square', 1200, 0.2, 0.08, 0, {slide: 300}); S('square', 240, 0.22, 0.12, 0, {slide: 120}); S('triangle', 70, 0.35, 0.2, 0, {slide: 40}); N(0.03, 0.12, 6000, 0.05, 'highpass'); N(0.03, 0.1, 4800, 0.11, 'highpass'); },
    comboMax: () => [0, 4, 7, 12].forEach((s, i) => S('square', 523 * Math.pow(2, s / 12), 0.08, 0.07, i * 0.05)),
    comboBreak: () => { [12, 7, 3, 0].forEach((s, i) => S('square', 784 * Math.pow(2, (s - 12) / 12), 0.06, 0.06, i * 0.04)); N(0.03, 0.05, 5000); },
    warn: () => { S('square', 880, 0.09, 0.07); S('square', 660, 0.12, 0.07, 0.11); },
    lethal: () => { [880, 660, 440].forEach((f, i) => S('square', f, 0.1, 0.08, i * 0.1)); S('square', 110, 0.4, 0.12); S('triangle', 55, 0.4, 0.2); },
    charge: () => { N(0.5, 0.08, 600, 0, 'lowpass'); S('triangle', 90, 0.5, 0.12, 0, {slide: 180, att: 0.3}); },
    heavy: () => { S('triangle', 90, 0.45, 0.45, 0, {slide: 35}); N(0.3, 0.3, 300, 0, 'lowpass'); S('square', 220, 0.18, 0.12, 0, {slide: 90}); N(0.08, 0.2, 1200); },
    clang: () => { S('square', 1320, 0.18, 0.08); S('square', 1980, 0.15, 0.05, 0.01); N(0.08, 0.15, 6000, 0, 'highpass'); },
    guard: () => { S('triangle', 330, 0.12, 0.12); N(0.05, 0.08, 2000); },
    perfect: () => { S('square', 1046, 0.12, 0.08); S('square', 1568, 0.18, 0.07, 0.06); N(0.06, 0.1, 6000, 0, 'highpass'); },
    heal: () => [0, 4, 7].forEach((s, i) => S('triangle', 523 * Math.pow(2, s / 12), 0.14, 0.1, i * 0.06)),
    healSoft: () => S('triangle', 1046, 0.06, 0.04),
    gold: () => { S('square', 1318, 0.06, 0.05); S('square', 1760, 0.1, 0.05, 0.05); },
    buy: () => { S('square', 988, 0.06, 0.05); S('square', 1318, 0.1, 0.05, 0.06); N(0.05, 0.05, 7000, 0.06, 'highpass'); },
    skill: () => { S('square', 440, 0.1, 0.07, 0, {slide: 880}); S('square', 660, 0.12, 0.05, 0.04, {slide: 1320}); },
    // 敵人倒下：一般、精英多一層、頭目壓低音樂並加長
    enemyDie: (p = {}) => {
      if (p.rank === '頭目') { duck(1.2); S('square', 110, 0.6, 0.12, 0, {slide: 55}); S('square', 165, 0.6, 0.1, 0, {slide: 82}); S('triangle', 260, 0.4, 0.18, 0, {slide: 90}); N(0.6, 0.25, 1200, 0, 'lowpass'); return; }
      S('triangle', 300, 0.12, 0.14, 0, {slide: 120}); S('square', 330, 0.3, 0.09, 0.14, {slide: 60}); sweep(0.25, 0.1, 2000, 400, 0.14);
      if (p.rank === '精英') { S('square', 165, 0.35, 0.1, 0.17, {slide: 82}); N(0.2, 0.12, 900, 0.17); }
    },
    playerDie: () => { duck(); [0, -3, -7, -12].forEach((s, i) => S('triangle', 330 * Math.pow(2, s / 12), 0.35, 0.15, i * 0.25)); },
    stairs: () => [0, 4, 7, 12, 16].forEach((s, i) => S('square', 392 * Math.pow(2, s / 12), 0.1, 0.06, i * 0.07)),
    unlock: () => [0, 7, 12, 19].forEach((s, i) => S('square', 523 * Math.pow(2, s / 12), 0.12, 0.06, i * 0.08)),
    dice: () => { for (let i = 0; i < 6; i++) { N(0.03, 0.12, 3000 + i * 300, i * 0.065); S('square', 600 + i * 90, 0.02, 0.03, i * 0.065); } },
    // 事件揭曉：好壞 × 4 種強度共 8 種短樂句
    evGood: (p = {}) => { const t = Math.max(0, Math.min(3, p.tier || 0)), n = [[0, 4], [0, 4, 7], [0, 4, 7, 12], [0, 4, 7, 12, 16, 19]][t]; n.forEach((s, i) => S(t >= 2 ? 'square' : 'triangle', 523 * Math.pow(2, s / 12), 0.12, 0.08, i * 0.07)); },
    evBad: (p = {}) => { const t = Math.max(0, Math.min(3, p.tier || 0)), n = [[0, -1], [0, -3, -6], [0, -3, -6, -12], [0, -1, -6, -7, -12, -13]][t]; n.forEach((s, i) => S('square', 330 * Math.pow(2, s / 12), 0.14, 0.08, i * 0.09)); if (t >= 2) S('triangle', 55, 0.6, 0.2); },
    // 掉落依 6 級稀有度；神話用號角
    drop: (p = {}) => { const r = Math.max(0, Math.min(5, p.rare || 0)); for (let i = 0; i <= r; i++) S('square', 659 * Math.pow(2, [0, 4, 7, 12, 16, 19][i] / 12), 0.09, 0.05, i * 0.06); },
    mythic: () => { duck(1.0); [0, 0, 7, 12].forEach((s, i) => S('sawtooth', 220 * Math.pow(2, s / 12), i === 3 ? 0.8 : 0.22, 0.09, i * 0.18)); S('triangle', 110, 1.2, 0.15); },
    bossIn: () => { duck(); S('triangle', 55, 1.0, 0.3, 0, {slide: 45}); N(0.8, 0.15, 200, 0, 'lowpass'); S('square', 220, 0.5, 0.07, 0.05); S('square', 330, 0.6, 0.06, 0.3); },
    heart: () => { S('sine', 60, 0.12, 0.3); S('sine', 55, 0.14, 0.25, 0.16); S('triangle', 180, 0.08, 0.1); S('triangle', 165, 0.09, 0.08, 0.16); },
    // 熔煉：雜訊由低往高掃 0.25 秒 → 小聲金屬短響 → 「叮」（音高＝亮到第幾格）；九格全亮改成四音上行
    smelt: (p = {}) => {
      sweep(0.25, 0.14, 300, 4000);
      S('square', 1568, 0.05, 0.03, 0.25); N(0.05, 0.05, 6500, 0.25, 'highpass');
      if (p.full) [0, 4, 7, 12].forEach((x, i) => S('square', 523 * Math.pow(2, x / 12), 0.12, 0.06, 0.32 + i * 0.07));
      else { const nt = n => 523 * Math.pow(2, SCALE[Math.max(0, Math.min(8, n - 1))] / 12);
        if (p.two) { S('triangle', nt((p.notch || 2) - 1), 0.2, 0.12, 0.32); S('triangle', nt(p.notch || 2), 0.3, 0.12, 0.44); }   // 火苗保底熔煉：跳兩個音
        else S('triangle', nt(p.notch || 1), 0.3, 0.12, 0.32); }
    },
    // 火苗長大：很小聲的三角波短音＋高頻劈啪，1～3 級音高依序升；用掉：兩音上行
    heatUp: (p = {}) => { const f = [0, 784, 988, 1175][Math.max(1, Math.min(3, p.lv || 1))]; S('triangle', f, 0.1, 0.06); N(0.03, 0.05, 7000, 0.02, 'highpass'); N(0.02, 0.04, 8000, 0.07, 'highpass'); },
    heatUse: () => { S('square', 784, 0.06, 0.05); S('square', 1175, 0.1, 0.05, 0.06); },
    // 光團前的輕上揚（史詩以上）
    dropRise: () => sweep(0.2, 0.06, 800, 5000),
    // 重抽：buy＋三下短雜訊「啪」，和三張卡翻面同步
    reroll: () => { S('square', 988, 0.06, 0.05); S('square', 1318, 0.1, 0.05, 0.06); [0.1, 0.2, 0.3].forEach(d => N(0.03, 0.12, 3500, d)); },
    // 共鳴：兩個差一點點的方波拍頻 → 0.3 秒後合成完美五度＋三角波低音（約 0.7 秒）
    resonate: () => { duck(0.6); S('square', 440, 0.4, 0.05); S('square', 450, 0.4, 0.05); S('square', 440, 0.4, 0.05, 0.4); S('square', 660, 0.4, 0.05, 0.4); S('triangle', 110, 0.45, 0.16, 0.4); },
    ding: () => S('triangle', 1318, 0.12, 0.05),
  };
  function sfx(name, p) {
    if (!ctx || SETTINGS.mute || !FX[name]) return;
    const now = performance.now();
    if (lastPlay[name] && now - lastPlay[name] < 30) return;   // 同一種音效 30 毫秒內只響一次（連斬、連打不會被吞掉）
    lastPlay[name] = now;
    prio = KEY.has(name);
    try { FX[name](p); } catch (e) {}
    prio = false;
  }

  // ---------- 音樂 ----------
  // 每首曲子由種子生成 3 段（古堡 5 段），隨機串接；戰鬥時在下一拍疊上鼓與低音，精英再多一層
  const MODES = {
    minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10],
    harm: [0, 2, 3, 5, 7, 8, 11], dim: [0, 2, 3, 5, 6, 8, 9, 11], major: [0, 2, 4, 5, 7, 9, 11],
  };
  const TRACKS = {
    title:    {root: 57, mode: 'minor', bpm: 80, secs: 3, seed: 11},
    forest:   {root: 62, mode: 'dorian', bpm: 90, secs: 3, seed: 21},
    waterway: {root: 64, mode: 'minor', bpm: 80, secs: 3, seed: 31, echo: true},
    lava:     {root: 60, mode: 'phrygian', bpm: 100, secs: 3, seed: 41},
    frost:    {root: 59, mode: 'minor', bpm: 70, secs: 3, seed: 51, bell: true},
    abyss:    {root: 57, mode: 'dim', bpm: 110, secs: 3, seed: 61},
    castle:   {root: 57, mode: 'harm', bpm: 95, secs: 5, seed: 71},
    boss1:    {root: 57, mode: 'minor', bpm: 140, secs: 2, seed: 81, boss: true},
    boss2:    {root: 55, mode: 'phrygian', bpm: 140, secs: 2, seed: 91, boss: true},
    boss3:    {root: 57, mode: 'harm', bpm: 140, secs: 2, seed: 101, boss: true},
    shop:     {root: 69, mode: 'major', bpm: 76, secs: 2, seed: 111, box: true},
  };
  function prng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const cache = {};
  function build(id) {
    if (cache[id]) return cache[id];
    const T = TRACKS[id], sc = MODES[T.mode], r = prng(T.seed);
    const per = T.box ? 6 : 8, bars = 4;
    const note = (deg, oct = 0) => T.root + sc[((deg % sc.length) + sc.length) % sc.length] + 12 * (oct + Math.floor(deg / sc.length));
    const progs = [[0, 5, 3, 4], [0, 3, 5, 4], [0, 6, 5, 4], [0, 2, 3, 4], [0, 5, 6, 4]];
    const secs = [];
    for (let k = 0; k < T.secs; k++) {
      const prog = progs[Math.floor(r() * progs.length)], lead = [], arp = [], bass = [], chord = [];
      let deg = prog[0] + 7;
      for (let b = 0; b < bars; b++) {
        const c = prog[b];
        for (let s = 0; s < per; s++) {
          chord.push(c);
          // 主旋律：以和弦音為主的級進，偶爾休止
          if (s === 0) deg = c + 7 + [0, 2, 4][Math.floor(r() * 3)];
          else if (r() < 0.6) deg += r() < 0.5 ? 1 : -1; else if (r() < 0.3) deg = c + 7 + [0, 2, 4][Math.floor(r() * 3)];
          lead.push(r() < (s % 2 ? 0.35 : 0.12) ? null : note(deg));
          arp.push(note(c + [0, 2, 4, 7][s % 4], T.box ? 1 : 0));
          bass.push(note(c, -2));
        }
      }
      secs.push({lead, arp, bass, chord, per});
    }
    return cache[id] = {T, secs};
  }
  const seq = {timer: null, id: null, song: null, sec: 0, step: 0, next: 0, layer: 0, shift: 0, tempo: 1, low: 0, phase: 0, heartAt: 0, deep: 0, beat: false};
  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // 低生命：心跳聲，生命越低越快
    if (seq.low > 0 && seq.beat && now >= seq.heartAt) { sfx('heart'); seq.heartAt = now + 1.1 - seq.low * 0.55; }
    if (!seq.song) return;
    const T = seq.song.T, spb = 60 / (T.bpm * seq.tempo) / 2;   // 八分音符長度
    if (seq.next < now) seq.next = now + 0.05;
    while (seq.next < now + 0.2) {
      const sec = seq.song.secs[seq.sec], i = seq.step, t = seq.next, per = sec.per, sh = seq.shift;
      const L = seq.layer, boss = T.boss, ph = seq.phase;
      const v = 0.5;
      if (T.box) {   // 暗商：6/8 音樂盒
        osc('triangle', mtof(sec.arp[i] + sh + 12), t, spb * 1.8, 0.07 * v, musicBus);
        if (sec.lead[i] != null && i % 3 === 0) osc('sine', mtof(sec.lead[i] + sh + 12), t, spb * 2.5, 0.06 * v, musicBus);
      } else {
        if (sec.lead[i] != null) osc('square', mtof(sec.lead[i] + sh), t, spb * 0.9, 0.05 * v, musicBus);
        if (i % 2 === 0) osc('square', mtof(sec.arp[i] + sh - 12), t, spb * 0.8, 0.025 * v, musicBus);
        if (T.bell && i % per === 0) osc('sine', mtof(sec.arp[i] + sh + 24), t, spb * 4, 0.035 * v, musicBus);
        // 低音：探索時只有每小節第一拍，戰鬥時八分音符推進
        if (L >= 1 || boss) osc('triangle', mtof(sec.bass[i] + sh), t, spb * 0.9, 0.12 * v, musicBus);
        else if (i % per === 0) osc('triangle', mtof(sec.bass[i] + sh), t, spb * per * 0.9, 0.08 * v, musicBus);
        // 鼓：戰鬥層
        if (L >= 1 || boss) {
          if (i % 4 === 0) { osc('sine', 120, t, 0.12, 0.25 * v, musicBus, {slide: 45}); }
          if (i % 4 === 2) noise(t, 0.09, 0.12 * v, musicBus, 1800);
          noise(t, 0.03, 0.04 * v, musicBus, 8000, 'highpass');
        }
        // 精英：多一層高八度琶音；頭目每個階段各加一層
        if (L >= 2 || seq.deep || (boss && ph >= 2)) osc('square', mtof(sec.arp[(i + 2) % sec.arp.length] + sh + 12), t, spb * 0.5, 0.02 * v, musicBus);
        if (boss && ph >= 3 && i % 2 === 1) osc('square', mtof(sec.lead[i - 1] != null ? sec.lead[i - 1] + sh + 7 : sec.arp[i] + sh + 12), t, spb * 0.6, 0.025 * v, musicBus);
      }
      seq.next += spb; seq.step++;
      if (seq.step >= sec.lead.length) { seq.step = 0; seq.sec = Math.floor(Math.random() * seq.song.secs.length); }
    }
  }
  // 換曲：同一首只改層數，不從頭播
  function music(id, o = {}) {
    if (!init()) return;
    const layer = o.layer || 0;
    if (seq.id !== id) {
      seq.id = id; seq.song = id ? build(id) : null; seq.sec = 0; seq.step = 0; seq.next = ctx.currentTime + 0.1;
      echoGain.gain.setTargetAtTime(id && TRACKS[id].echo ? 0.3 : 0, ctx.currentTime, 0.1);
    }
    seq.layer = layer; seq.shift = o.shift || 0; seq.tempo = o.tempo || 1; seq.phase = o.phase || 1; seq.deep = o.deep ? 1 : 0;
  }
  // 生命低於 30%：音樂變悶；心跳只在戰鬥中（battle），生命越低越快
  function lowHp(frac, battle) {
    if (!ctx) return;
    const k = frac > 0 && frac < 0.3 ? 1 - frac / 0.3 : 0;
    seq.low = k; seq.beat = !!battle;
    musicLP.frequency.setTargetAtTime(k > 0 ? 2400 - k * 1600 : 18000, ctx.currentTime, 0.2);
  }
  function pause() { if (ctx && ctx.state === 'running') ctx.suspend(); }
  function resume() { if (ctx && !document.hidden) ctx.resume(); }
  return {start, sfx, music, lowHp, duck, applyVol, pause, resume, get on() { return !!ctx; }};
})();
