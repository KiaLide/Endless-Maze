// 只用於截圖的測試頁（不在正式版）：依網址 #後的情境直接擺出畫面
window.addEventListener('unhandledrejection', e => { document.title = 'ERR ' + (e.reason && e.reason.message); }); window.addEventListener('error', e => { document.title = 'ERR ' + e.message; });
(async () => {
  await new Promise(r => setTimeout(r, 700));
  const sc = location.hash.slice(1);
  try { localStorage.removeItem('em-hints'); localStorage.setItem('em-played', '1'); } catch (e) {}
  const setup = (cls, floor) => { playerName = '小麥'; newGame('小麥', cls); G.floor = floor; G.merchantStep = -1; G.hp = maxHp(); show('scr-game'); setMode('explore'); refreshHud(); AU.music && AU.music(null); };
  const A = n => ACCS.findIndex(a => a.name === n);
  const later = (f, ms) => setTimeout(f, ms);
  // 打擊感截圖：開一場戰鬥，演出一段後凍住整個畫面（停掉繪圖與 CSS 動畫）
  const raf0 = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = f => window.__frozen ? 0 : raf0(f);
  const freeze = ms => new Promise(r => later(() => { window.__frozen = true; Element.prototype.remove = function () {}; document.getAnimations().forEach(a => a.pause()); r(); }, ms));
  const fight = async (cls, floor, kind = 'normal') => { setup(cls, floor); try { localStorage.setItem('em-hints', JSON.stringify({skill: 1, weak: 1, combobreak: 1, charge: 1, perfect: 1})); } catch (e) {} doBattle(kind, 'none'); await new Promise(r => later(r, 1600)); if (sc !== 'fx-charge') { B.E.charging = false; B.E.intent = {k: 'attack', m: 1, hits: 1}; UI.battleRefresh(B); } };
  const at = ms => new Promise(r => later(r, ms));
  if (sc === 'fx-hits') { await fight('swordsman', 8); const E = B.E; B.actN = 1;
    for (let i = 0; i < 3; i++) { UI.float(E, 38 + i * 4, '', {tier: 'normal', idx: i}); AU.sfx('hit', {tier: 'normal', idx: i}); UI.hitEnemy({tier: 'normal', idx: i, rank: E.rank}); await at(120); }
    await freeze(60); return; }
  if (sc === 'fx-crit') { await fight('fencer', 12); const E = B.E; B.actN = 1; UI.float(E, 126, '', {tier: 'crit', idx: 0}); AU.sfx('hit', {tier: 'crit'}); UI.hitEnemy({tier: 'crit', idx: 0, rank: E.rank}); await freeze(110); return; }
  if (sc === 'fx-weak') { await fight('wizard', 12); const E = B.E; B.actN = 1; UI.float(E, 88, '', {tier: 'weak', idx: 0, up: true}); UI.hitEnemy({tier: 'weak', idx: 0, rank: E.rank, magic: true}); await at(150); UI.float(E, 12, '', {tier: 'resist', idx: 1, down: true}); UI.hitEnemy({tier: 'resist', idx: 1, rank: E.rank, magic: true}); await freeze(120); return; }
  if (sc === 'fx-break') { await fight('berserker', 14, 'elite'); const E = B.E; B.actN = 1; UI.float(E, 64, '', {tier: 'normal', idx: 0}); UI.hitEnemy({tier: 'normal', idx: 0, rank: E.rank}); await at(140); UI.float(E, '破防！', 'brk', {duck: true}); stAdd(E, 'broken', 1, 999); await at(60); UI.float(E, 212, '', {tier: 'brkhit', idx: 1, onbrk: true}); UI.hitEnemy({tier: 'brkhit', idx: 1, rank: E.rank}); await freeze(160); return; }
  if (sc === 'fx-kill') { await fight('knight', 10); const E = B.E; B.actN = 1; E.hp = 0; UI.float(E, 97, '', {tier: 'normal', idx: 0, kill: true}); UI.hitEnemy({tier: 'normal', idx: 0, kill: true, rank: E.rank}); await at(150); UI.killFx(E); await freeze(200); return; }
  if (sc === 'fx-boss') { await fight('cleric', 10, 'boss'); const E = B.E; B.actN = 1; E.hp = 0; UI.float(E, 340, '', {tier: 'crit', idx: 0, kill: true}); UI.hitEnemy({tier: 'crit', idx: 0, kill: true, rank: E.rank}); await at(280); UI.killFx(E); await freeze(320); return; }
  if (sc === 'fx-hurt') { await fight('wizard', 15); const P = B.P; P.hp = Math.round(P.maxHp * 0.62); UI.battleRefresh(B); UI.float(P, Math.round(P.maxHp * 0.3), 'dmg', {heavy: true}); UI.hitPlayer(0.3, true, {}); await freeze(140); return; }
  if (sc === 'fx-guard') { await fight('knight', 15); const P = B.P; UI.float(P, '完美防禦', 'perfect'); UI.guardFx('perfect'); await at(80); UI.float(P, Math.round(P.maxHp * 0.06), 'heal'); await freeze(160); return; }
  if (sc === 'fx-charge') { await fight('swordsman', 9, 'elite'); const E = B.E; E.charging = true; E.intent = {k: 'heavy', m: 2.5}; UI.battleRefresh(B); await freeze(900); return; }
  if (sc === 'fx-combo') { await fight('swordsman', 12); G.acc = {idx: A('雙刃徽章'), roll: 1}; const E = B.E; B.P.chain = 2; B.P.combo = 6; B.actN = 1; for (let i = 0; i < 3; i++) { UI.float(E, 52 - i * 9, '', {tier: i === 1 ? 'crit' : 'normal', idx: i}); UI.hitEnemy({tier: i === 1 ? 'crit' : 'normal', idx: i, rank: E.rank}); await at(110); } await freeze(80); return; }
  if (sc === 'classsel') { localStorage.setItem('em-name', '小麥'); localStorage.setItem('em-last', JSON.stringify({sex: '女', idx: 3})); show('scr-title'); toClass(); return; }
  if (sc === 'title') { setup('fencer', 23); writeRun(null); show('scr-title'); renderTitleRun(); return; }
  if (sc === 'hud') { setup('rogue', 17); G.slot2 = true; G.heat = 2; G.acc = {idx: A('影刃耳環'), roll: 1}; G.acc2 = {idx: A('煙霧戒指'), roll: 1}; G.hp = Math.round(maxHp() * 0.7); refreshHud(); return; }
  if (sc === 'heat3') { setup('rogue', 17); G.heat = 3; refreshHud(); later(() => UI.heatFx('up'), 300); return; }
  if (sc === 'resban') { setup('swordsman', 12); G.slot2 = true; G.acc = {idx: A('雙刃徽章'), roll: 1}; G.acc2 = {idx: A('破軍護符'), roll: 1}; refreshHud(); return; }
  if (sc === 'glowr') { setup('swordsman', 12); G.slot2 = true; G.acc = {idx: A('雙刃徽章'), roll: 1}; refreshHud(); slow(); dropGlow({type: 'acc', item: {idx: A('破軍護符'), roll: 1}}); return; }
  if (sc === 'respick') { setup('swordsman', 12); G.slot2 = true; G.acc = {idx: A('雙刃徽章'), roll: 1}; G.acc2 = null; refreshHud(); await takeDrop({type: 'acc', item: {idx: A('破軍護符'), roll: 1.05}}, '擊敗了敵人'); return; }
  if (sc === 'reroll') { setup('knight', 10); G.slot2 = false; G.gold = 420; G.acc = {idx: A('城塞之心'), roll: 1}; refreshHud(); const d = makeDrop('boss', 'boss'); d.gold = 135; await takeBossDrop(d, '打倒了腐根巨人，獲得 135 金幣'); return; }
  if (sc === 'rerolled') { setup('knight', 10); G.slot2 = false; G.gold = 420; G.acc = {idx: A('城塞之心'), roll: 1}; refreshHud(); const d = makeDrop('boss', 'boss'); d.gold = 135; later(() => document.querySelector('[data-reroll]').click(), 900); await takeBossDrop(d, '打倒了腐根巨人，獲得 135 金幣'); return; }
  const slow = () => { const n0 = performance.now(), pn = performance.now.bind(performance); performance.now = () => n0 + (pn() - n0) / 12; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => raf(() => f(performance.now())); window.sleep && (window.sleep = ms => new Promise(r => setTimeout(r, ms * 12))); };
  if (sc === 'glow') { setup('wizard', 26); refreshHud(); slow(); const d = {type: 'weapon', item: {cls: 'wizard', tier: 16, roll: 1.1}}; await dropGlow(d); return; }
  if (sc === 'glowm') { setup('wizard', 38); refreshHud(); slow(); const d = {type: 'weapon', item: {cls: 'wizard', tier: 20, roll: 1.1, myth: true}}; dropGlow(d); return; }
  if (sc === 'clear') { setup('ranger', 10); refreshHud(); await floorClear(); return; }
  if (sc === 'clear2') { setup('ranger', 15); refreshHud(); await floorClear(); return; }
  if (sc === 'death') { setup('monk', 24); G.hl = null; const mi = ACCS.findIndex(a => a.class_id === 'monk'); noteHl('legend', 'misc:acc' + mi, `拿到「${ACCS[mi].name}」`); G.newLit = ['mon:' + MONS[3].name, 'mon:' + MONS[7].name, 'misc:acc' + mi]; G.hp = 0; await gameOver(Object.assign({}, MONS.find(m => m.rank === '基本' && m.region === MONS[30].region) || MONS[30])); return; }
  if (sc === 'deathb') { setup('cleric', 20); noteHl('res', null, '發現共鳴「聖輝」'); G.hp = 0; B = {cause: '重擊'}; await gameOver(Object.assign({}, MONS.filter(m => m.rank === '頭目')[1], {hp: 140, maxHp: 900})); return; }
  if (sc === 'codex') { setup('cleric', 1); show('scr-title'); codexAdd('res', 'radiance', 'misc:acc0'); later(() => { const b = document.querySelector('[data-help="cx:res"]'); b && b.click(); }, 600); await openCodex(); return; }
  if (sc === 'smelt') { setup('swordsman', 9); G.weapon = {cls: 'swordsman', tier: 5, roll: 1.02}; refreshHud(); await takeDrop({type: 'weapon', item: {cls: 'swordsman', tier: 4, roll: 1.12}}, '擊敗了敵人'); return; }
  if (sc === 'swap') { setup('swordsman', 12); G.slot2 = true; G.acc = {idx: A('雙刃徽章'), roll: 1}; G.acc2 = {idx: A('劍心之石'), roll: 1}; refreshHud(); later(() => { const b = document.querySelector('[data-warn]'); b && b.click(); }, 900); await takeDrop({type: 'acc', item: {idx: A('破軍護符'), roll: 1.05}}, '打倒了魚人，獲得 32 金幣'); return; }
  if (sc === 'hot') { setup('swordsman', 9); G.weapon = {cls: 'swordsman', tier: 5, roll: 1.02}; refreshHud(); await takeDrop({type: 'weapon', item: {cls: 'swordsman', tier: 4, roll: 1.05, hot: 1}, heat: true}, '打倒了魚人，獲得 32 金幣'); return; }
  if (sc === 'same') { setup('swordsman', 9); G.weapon = {cls: 'swordsman', tier: 5, roll: 1.02}; refreshHud(); await takeDrop({type: 'weapon', item: {cls: 'swordsman', tier: 5, roll: 1.02}}, '打倒了魚人，獲得 32 金幣'); return; }
  if (sc === 'resfloat') { setup('ranger', 12); G.slot2 = true; G.acc = {idx: A('疾風腰帶'), roll: 1}; G.acc2 = {idx: A('獵人斗篷扣'), roll: 1}; refreshHud(); doBattle('normal'); later(() => { const ap = Element.prototype.appendChild; resFire('seize'); document.querySelectorAll('.float').forEach(f => { f.remove = () => {}; f.getAnimations().forEach(a => { a.currentTime = 250; a.pause(); }); }); }, 2500); return; }
  if (sc === 'codexq') { setup('cleric', 1); show('scr-title'); codexAdd('res', 'radiance', 'misc:acc0'); const c = codexData(); c.resq.cleave = A('雙刃徽章'); c.resq.venom = A('蛇牙項鍊'); later(() => { const b = document.querySelector('[data-help="cx:res"]'); b && b.click(); }, 600); await openCodex(); return; }
  if (sc === 'help') { setup('swordsman', 9); later(() => { const b = document.querySelector('[data-help="acc"]'); b && b.click(); }, 600); await openHelp(); return; }
})();
