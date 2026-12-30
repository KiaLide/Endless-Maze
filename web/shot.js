// 只用於截圖的測試頁（不在正式版）：依網址 #後的情境直接擺出畫面
(async () => {
  await new Promise(r => setTimeout(r, 600));
  const sc = location.hash.slice(1);
  const zw = +new URLSearchParams(location.search).get('w'); if (zw) document.documentElement.style.zoom = innerWidth / zw;   // 模擬窄手機寬度
  try { localStorage.removeItem('em-hints'); localStorage.setItem('em-played', '1'); } catch (e) {}
  const setup = (cls, floor) => { playerName = '小麥'; newGame('小麥', cls); G.floor = floor; G.merchantStep = -1; G.hp = maxHp(); show('scr-game'); setMode('explore'); refreshHud(); AU.music && AU.music(null); };
  const A = n => ACCS.findIndex(a => a.name === n);
  if (sc === 'pick') { playerName = '小麥'; startRun('wizard'); return; }
  if (sc === 'fight1') { setup('swordsman', 1); G.acc = {idx: A('破軍護符'), roll: 1}; G.hp = maxHp(); refreshHud(); busy = true; await doBattle('normal', 'weapon'); busy = false; return; }
  if (sc === 'boss5') { setup('knight', 5); G.acc = {idx: A('城塞之心'), roll: 1}; G.hp = maxHp(); refreshHud(); await takeBossDrop(makeDrop('boss', 'boss'), '打倒了頭目！'); refreshHud(); return; }
  if (sc === 'full') { setup('knight', 8); G.slot2 = true; G.acc = {idx: A('城塞之心'), roll: 1}; G.acc2 = {idx: A('審判之槍穗'), roll: 1.05}; G.hp = maxHp(); refreshHud(); await takeDrop({type: 'acc', item: {idx: A('不屈紋章'), roll: 1.1}}, '擊敗了敵人'); return; }
  if (sc === 'guard') { setup('knight', 8); G.slot2 = true; G.acc = {idx: A('城塞之心'), roll: 1}; G.acc2 = null; G.hp = maxHp(); refreshHud(); await takeDrop({type: 'acc', item: {idx: A('月影耳墜'), roll: 1}}, '擊敗了敵人'); return; }
  if (sc === 'empty2') { setup('knight', 8); G.slot2 = true; G.acc = {idx: A('城塞之心'), roll: 1}; G.acc2 = null; G.hp = maxHp(); refreshHud(); await takeDrop({type: 'acc', item: {idx: A('審判之槍穗'), roll: 1}}, '擊敗了敵人'); return; }
  if (sc === 'bossacc') { setup('knight', 10); G.slot2 = true; G.acc = {idx: A('城塞之心'), roll: 1}; G.acc2 = {idx: A('審判之槍穗'), roll: 1.05}; G.hp = maxHp(); refreshHud(); await askAccSlot({idx: A('不屈紋章'), roll: 1.1}, '', 0, '回去重選'); return; }
  if (sc === 'fullcrit') { setup('rogue', 8); G.slot2 = true; G.acc = {idx: A('影刃耳環'), roll: 1}; G.acc2 = {idx: A('煙霧戒指'), roll: 1.3}; G.hp = maxHp(); refreshHud(); await takeDrop({type: 'acc', item: {idx: A('劍心之石'), roll: 1.1}}, '擊敗了敵人'); return; }
  if (sc === 'equip') { setup('knight', 8); G.slot2 = true; G.acc = {idx: A('城塞之心'), roll: 1}; G.acc2 = {idx: A('審判之槍穗'), roll: 1.05}; G.hp = maxHp(); refreshHud(); await openEquip(); return; }
  if (sc === 'shop') { setup('wizard', 6); G.gold = 3000; G.slot2 = true; G.acc = {idx: A('熔岩寶珠'), roll: 1}; G.acc2 = {idx: A('魔力護盾'), roll: 1}; G.hp = maxHp(); refreshHud(); await merchant(); return; }
})();
