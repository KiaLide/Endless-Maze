'use strict';
// ============ 共用工具 ============
// 可重現的亂數：每一步的結果在選路時就決定，讀檔會得到一樣的結果
let RNG_S = (Math.random() * 4294967296) >>> 0;
function rnd() {
  RNG_S = (RNG_S + 0x6D2B79F5) >>> 0;
  let t = RNG_S; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function reseed(s) { RNG_S = s >>> 0; }
function hashSeed(...xs) { let h = 2166136261 >>> 0; for (const c of xs.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = a => a[Math.floor(rnd() * a.length)];
const chance = p => rnd() < p;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = ms => window.__fast ? Promise.resolve() : new Promise(r => setTimeout(r, ms));
const fmtPct = v => (Math.round(v * 10) / 10).toString().replace(/\.0$/, '');

const STEPS_PER_FLOOR = 8, SHORT_STEPS = 3;
const CLASSES = DATA.characters.map(c => c.id);
const CHAR = Object.fromEntries(DATA.characters.map(c => [c.id, c]));
const CLASS_IDX = Object.fromEntries(CLASSES.map((c, i) => [c, i]));
const WEAPON = {}; DATA.weapons.forEach(w => { (WEAPON[w.class_id] = WEAPON[w.class_id] || [])[w.tier - 1] = w; });
const ARMOR = {}; DATA.armor.forEach(a => { (ARMOR[a.set_id] = ARMOR[a.set_id] || [])[a.tier - 1] = a; });
const ARMOR_SETS = Object.keys(ARMOR);
const ACCS = DATA.accessories;
const ITEMS = Object.fromEntries(DATA.items.items.map(i => [i.id, i]));
const MONS = DATA.monsters.monsters;

// 地區：每局打亂前五區的順序（G.regionOrder），古堡固定第 51 層起；舊存檔沒有順序時用原本的順序
function regionIdx(f) { if (f > 50) return 5; const i = Math.floor((f - 1) / 10); return G && G.regionOrder ? G.regionOrder[i] : i; }
// 第 1 區只從幽暗森林、沉沒水道、冰封墓城抽（熔岩、深淵當開頭太難）；第一次玩固定幽暗森林；每日迷宮照日期
const FIRST_REGIONS = [0, 1, 3];
function rollRegionOrder(seed, firstPlay) {
  const keep = RNG_S; reseed(hashSeed(seed, 'region'));
  const first = firstPlay ? 0 : pick(FIRST_REGIONS);
  const rest = [0, 1, 2, 3, 4].filter(r => r !== first);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  RNG_S = keep;
  return [first, ...rest];
}
function floorF(f) { return 1 + 0.1 * (f - 1); }
// 技能解鎖：技能 1 開局就有，技能 2 通過第 3 層、絕招通過第 8 層
const SKILL_UNLOCK = [0, 3, 8];
function unlockedSkills(f) { return SKILL_UNLOCK.filter(u => f > u).length; }
const unlockText = i => SKILL_UNLOCK[i] ? `通過第 ${SKILL_UNLOCK[i]} 層解鎖` : '開局就有';

// ============ 遊戲狀態 ============
let G = null;
function newGame(name, cls, daily) {
  const runSeed = daily ? hashSeed('daily', daily) : (Math.random() * 4294967296) >>> 0;
  reseed(runSeed);
  G = {
    runSeed, daily: daily || null, saveTag: runSeed.toString(36) + Date.now().toString(36),
    name, cls, floor: 1, step: 0, gold: 0, firstWpn: false,
    weapon: {cls, tier: 1, roll: 1},
    armor: {set: 'hp', tier: 1, roll: 1}, acc: null, acc2: null, slot2: false,   // 開局：第 1 階武器＋粗布戰袍；第二個飾品欄在第 5 層頭目後開放
    inv: [{id: '小藥水', n: 2}],
    seeds: {hp: 0, atk: 0, def: 0, spd: 0, crit: 0, eva: 0},
    buffs: [],            // {stat, val, dur:'steps'|'floor'|'long'|'next', left}
    poison: null,         // {pct, left|'long'}
    phoenix: false,
    next: {},             // 下一場戰鬥的特殊效果
    cds: [0, 0, 0],       // 技能冷卻：跨戰鬥共通，新戰鬥不重置
    blockHits: 0,
    dropFloor: 0,         // 掉落保底剩餘步數
    merchantStep: -1,
    lastCastleBoss: null,
    kills: 0, hp: 1,
    seenEv: {},           // 已遇過的事件（同類別遇完才重新洗牌）
    choiceMap: {},        // 抉擇事件每局重洗：哪些選項這局翻轉好壞
    steps: 0,
    heat: 0,              // 火苗 0～3：擋下大招會長大，滿了下一件裝備保底
    newLit: [],           // 這局圖鑑新點亮的（死亡畫面結算）
    hl: null,             // 這局的高光
  };
  G.choiceMap = rollChoiceMap();
  let firstPlay = false; try { firstPlay = !daily && !localStorage.getItem('em-played'); } catch (e) {}
  G.regionOrder = rollRegionOrder(runSeed, firstPlay);
  G.hp = maxHp();
}

// 抉擇事件每局重洗：每個事件三個選項的好壞傾向在選項之間重新打亂（同一局固定）
function rollChoiceMap() {
  const m = {};
  for (const c of CHOICES) {
    const lean = c.opts.map(o => o[2] ? 1 : 0), sh = lean.slice();
    for (let i = sh.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [sh[i], sh[j]] = [sh[j], sh[i]]; }
    const f = lean.map((v, i) => v !== sh[i] ? 1 : 0).join('');
    if (f !== '000') m[c.id] = f;
  }
  return m;
}
function choiceFlipped(id, i) { return !!(G.choiceMap && G.choiceMap[id] && G.choiceMap[id][i] === '1'); }

// ============ 能力值 ============
function weaponStats(w) {
  const d = WEAPON[w.cls][w.tier - 1];
  const s = {...d.stats};
  s.atk = Math.round(s.atk * w.roll);
  return s;
}
function armorStats(a) {
  const d = ARMOR[a.set][a.tier - 1];
  const s = {...d.stats};
  const main = a.set;   // 套裝 id 等於側重的能力
  if (s[main] != null) s[main] = main === 'crit' || main === 'eva' ? Math.round(s[main] * a.roll * 2) / 2 : Math.round(s[main] * a.roll);
  return s;
}
function accStats(a) {
  const d = ACCS[a.idx];
  const s = {...d.stats};
  const m = d.main_stat;
  s[m] = m === 'crit' || m === 'eva' ? Math.round(s[m] * a.roll * 2) / 2 : Math.round(s[m] * a.roll);
  return s;
}
// 飾品欄：G.acc（第一格）與 G.acc2（第 5 層頭目後開放）；兩件的詞條都生效
const ACC_SLOTS = ['acc', 'acc2'];
function accList() { return ACC_SLOTS.map(k => G[k]).filter(Boolean); }
function accOf(name) { return accList().find(a => ACCS[a.idx].name === name) || null; }
function hasAcc(name) { return !!accOf(name); }
function accOwn(name) { const a = accOf(name); return !!a && ACCS[a.idx].class_id === G.cls; }
function accScale(name) { return accOwn(name) ? 1 : 0.75; }   // 非本職飾品：詞條 ×0.75（針對技能的部分本來就不會觸發）
// 會把防禦換成別的動作的飾品：一次只能帶一件
// 會改掉防禦的飾品，條件和 battle.js 的 guardKind 一致：鷹眼單片鏡、氣功念珠只有本職才會改
const ACC_GUARD = ['城塞之心', '月影耳墜', '居合之鍔', '魔力護盾', '狂戰士之血'], ACC_GUARD_OWN = ['氣功念珠', '鷹眼單片鏡'];
const isGuardAcc = it => !!it && (ACC_GUARD.includes(ACCS[it.idx].name) || ACC_GUARD_OWN.includes(ACCS[it.idx].name) && ACCS[it.idx].class_id === G.cls);
// 這兩件要靠「防禦中」才會發揮；魔力護盾、本職氣功念珠的防禦不會進入防禦中
const ACC_NEED_GUARD = ['鐵壁戒指', '守誓者之盾'];
const noGuardState = it => !!it && (ACCS[it.idx].name === '魔力護盾' || ACCS[it.idx].name === '氣功念珠' && ACCS[it.idx].class_id === G.cls);
// 新飾品和另一格的飾品是否互相抵消；回傳 [不會發揮的那件, 造成的那件] 或 null
function accClash(it, other) {
  if (!it || !other) return null;
  if (ACC_NEED_GUARD.includes(ACCS[it.idx].name) && noGuardState(other)) return [it, other];
  if (noGuardState(it) && ACC_NEED_GUARD.includes(ACCS[other.idx].name)) return [other, it];
  return null;
}
// 新飾品會放進哪一格：空格、或唯一能換的那格；兩格都滿又沒有限制時回傳 null，由玩家選
// ---------- 飾品共鳴：兩件特定飾品同時帶著，而且這個職業有效 ----------
const resOk = r => hasAcc(r.a) && hasAcc(r.b) && (!r.cls || r.cls === G.cls);
function resActive() { return G ? RESONANCES.filter(resOk) : []; }
function resOn(id) { const r = RESONANCES.find(x => x.id === id); return !!r && !!G && resOk(r); }
// 新飾品帶上後，會和身上哪一件共鳴（第二欄已開、不會被自動頂掉、不是已經帶著的）
function resPartner(idx) {
  if (!G || !G.slot2 || accList().some(a => a.idx === idx)) return null;
  const name = ACCS[idx].name, tgt = accTarget({idx});
  for (const r of RESONANCES) {
    if (r.cls && r.cls !== G.cls) continue;
    const other = r.a === name ? r.b : r.b === name ? r.a : null; if (!other) continue;
    const k = ACC_SLOTS.find(s => G[s] && ACCS[G[s].idx].name === other);
    if (k && k !== tgt) return {r, slot: k, other};
  }
  return null;
}
// 夥伴優先：身上有一件能共鳴、這組還沒發現過、夥伴這局還沒被送過 → 送一次（頭目寶物第一次抽、暗商的飾品格）
// mark=false：先不記（暗商買下才算送過）
// known=true：只找已經發現過的那幾組（暗商一定上架、要花錢）
function resGift(excl = [], mark = true, known = false) {
  if (!G.slot2 && G.floor < 5) return null;
  const worn = accList(), off = G.resGift || (G.resGift = []), c = [];
  for (const r of RESONANCES) {
    if (r.cls && r.cls !== G.cls) continue;
    const seen = typeof codexHas === 'function' && codexHas('res', r.id);
    if (seen !== known) continue;
    for (const [have, want] of [[r.a, r.b], [r.b, r.a]]) {
      if (!worn.some(a => ACCS[a.idx].name === have)) continue;
      const i = ACCS.findIndex(a => a.name === want);
      if (i >= 0 && !worn.some(a => a.idx === i) && !off.includes(i) && !excl.includes(i) && !c.includes(i)) c.push(i);
    }
  }
  if (!c.length) return null;
  const i = pick(c); if (mark) off.push(i); return i;
}
// 身上飾品的共鳴夥伴（第二欄開之前，一般掉落與暗商不出這些）
function partnerIdxs() {
  const out = [];
  for (const r of RESONANCES) {
    if (r.cls && r.cls !== G.cls) continue;
    for (const [have, want] of [[r.a, r.b], [r.b, r.a]]) if (accList().some(a => ACCS[a.idx].name === have)) { const i = ACCS.findIndex(a => a.name === want); if (i >= 0) out.push(i); }
  }
  return out;
}
function accTarget(it) {
  const same = ACC_SLOTS.find(k => G[k] && G[k].idx === it.idx); if (same) return same;
  if (isGuardAcc(it)) { const k = ACC_SLOTS.find(k => G[k] && isGuardAcc(G[k]) && (k === 'acc' || G.slot2)); if (k) return k; }
  if (!G.acc) return 'acc';
  if (!G.slot2) return 'acc';
  if (!G.acc2) return 'acc2';
  return null;
}
// 主要效果要靠之後才學會的技能：飾品 idx → 需要的技能（第幾個，或需要幾個技能）
const ACC_NEED = {15: null, 16: 1, 17: 'two', 18: 'two', 23: 1, 29: 1, 32: 2, 37: 2, 42: 2};
function accNeed(idx) {
  const n = ACC_NEED[idx]; if (n == null) return null;
  const a = ACCS[idx]; if (a.class_id !== G.cls) return null;
  const k = n === 'two' ? 1 : n;
  if (unlockedSkills(G.floor) > k) return null;
  return {floor: SKILL_UNLOCK[k] + 1, skill: n === 'two' ? null : SKILLS[G.cls][k].name};
}

function buffSum(stat) { return G.buffs.filter(b => b.stat === stat).reduce((s, b) => s + b.val, 0); }

// 戰鬥外的能力值（不含戰鬥中的暫時效果）
function baseStats() {
  const b = CHAR[G.cls].base_stats;
  const s = {hp: b.hp, atk: b.atk, def: b.def, spd: b.spd, crit: b.crit, eva: b.eva};
  const add = o => { for (const k in o) s[k] = (s[k] || 0) + o[k]; };
  add(weaponStats(G.weapon));
  if (G.armor) add(armorStats(G.armor));
  for (const a of accList()) add(accStats(a));
  s.hp += G.seeds.hp * 10; s.atk += G.seeds.atk * 2; s.def += G.seeds.def * 2;
  s.spd += G.seeds.spd; s.crit += G.seeds.crit; s.eva += G.seeds.eva;
  if (hasAcc('城塞之心')) s.atk += Math.round(s.def * 0.2 * accScale('城塞之心'));
  for (const k of ['hp', 'atk', 'def', 'spd']) s[k] = Math.max(1, Math.round(s[k] * (1 + buffSum(k) / 100)));
  s.crit = Math.max(0, s.crit + buffSum('crit'));
  s.eva = clamp(s.eva + buffSum('eva'), 0, 50);
  s.hit = 100 + buffSum('hit');
  s.goldMul = Math.max(0, 1 + buffSum('gold') / 100);
  s.healMul = Math.max(0, 1 + buffSum('heal') / 100);
  return s;
}
function maxHp() { return baseStats().hp; }
function setHp(v) { G.hp = clamp(Math.round(v), 0, maxHp()); }
// 回復（套用回復效果倍率）；回傳溢出量
function healPct(p, isPotion) {
  const s = baseStats();
  let amt = s.hp * p * s.healMul;
  if (isPotion && G.cls === 'cleric') amt *= 1.5;   // 聖女被動：藥水效果 ×1.5
  const before = G.hp;
  setHp(G.hp + amt);
  return {healed: G.hp - before, over: Math.max(0, before + amt - s.hp)};
}

// 最大生命變動時，保持「目前生命」不超過上限；最大生命提升時同時加上同量
function withMaxHpChange(fn) {
  const before = maxHp();
  fn();
  const after = maxHp();
  if (after > before) G.hp += after - before;
  G.hp = clamp(G.hp, 1, after);
}

// ============ 道具 ============
function itemIcon(id) {
  const it = ITEMS[id] || {};
  if (id === '小藥水') return 'misc:potion_s';
  if (id === '中藥水') return 'misc:potion_m';
  if (id === '大藥水') return 'misc:potion_l';
  if (id === '女神之種') return 'misc:seed_god';
  if (id === '不死鳥之羽') return 'misc:phoenix';
  if (it.category === '永久') return 'misc:seed';
  if (it.category === '特殊道具') return 'misc:sp_' + it.key;
  return 'misc:scroll';
}
function itemDesc(id) {
  const it = ITEMS[id];
  if (!it) return '';
  if (it.category === '回復') return `回復最大生命 ${it.effect.heal_pct}%` + (G && G.cls === 'cleric' ? '（聖女加成）' : '');
  if (it.category === '特殊道具') return `${it.effect}（${{battle: '戰鬥中', any: '隨時', explore: '探索時'}[it.use]}）`;
  if (id === '女神之種') return '任選一個屬性 +1 點';
  if (it.category === '永久') return `${STAT_NAMES[it.stat]} 永久 +${it.value}${it.stat === 'crit' || it.stat === 'eva' ? '%' : ''}`;
  return it.effect || '';
}
function invCount() { return G.inv.length; }
// 放入道具欄；放不下回傳 false
// 道具欄：6 格，同一種道具只佔 1 格、最多 5 個；滿 5 個後多撿到的自動換成金幣
const STACK_MAX = 5, INV_SLOTS = 6;
function addItem(id, n = 1) {
  const r = {added: 0, sold: 0, ok: true};
  for (let i = 0; i < n; i++) {
    let slot = G.inv.find(s => s.id === id);
    if (!slot) {
      if (G.inv.length >= INV_SLOTS) { r.ok = false; break; }
      slot = {id, n: 0}; G.inv.push(slot);
    }
    if (slot.n < STACK_MAX) { slot.n++; r.added++; }
    else r.sold += itemSellValue(id);
  }
  G.gold += r.sold;
  return r;
}
function addItemText(id, r) {
  const t = [];
  if (r.added) t.push(`獲得 ${id}${r.added > 1 ? ' ×' + r.added : ''}`);
  if (r.sold) t.push(`${id}已滿 ${STACK_MAX} 個，多的換成 ${r.sold} 金幣`);
  if (!r.ok) t.push(`道具欄已滿，${id} 放不下`);
  return t.join('；');
}
function canStack(id) { const s = G.inv.find(x => x.id === id); return s ? s.n < STACK_MAX : G.inv.length < INV_SLOTS; }
function removeItem(id, n = 1) {
  const s = G.inv.find(x => x.id === id); if (!s) return 0;
  const t = Math.min(s.n, n); s.n -= t;
  G.inv = G.inv.filter(x => x.n > 0);
  return t;
}
// 消耗指定格子的道具
function removeAt(idx, n = 1) {
  const s = G.inv[idx]; if (!s) return 0;
  const t = Math.min(s.n, n); s.n -= t;
  G.inv = G.inv.filter(x => x.n > 0);
  return t;
}
// 合併重複的格子（舊存檔用），超過上限的換成金幣
function normalizeInv() {
  if (!(G.heat >= 0)) G.heat = 0; if (!Array.isArray(G.newLit)) G.newLit = []; if (!Array.isArray(G.resGift)) G.resGift = []; if (!Array.isArray(G.resOn)) G.resOn = [];   // 舊存檔沒有這些欄位
  const out = [];
  for (const s of G.inv) {
    const o = out.find(x => x.id === s.id);
    if (!o) { out.push({id: s.id, n: Math.min(s.n, STACK_MAX)}); if (s.n > STACK_MAX) G.gold += (s.n - STACK_MAX) * itemSellValue(s.id); continue; }
    const room = STACK_MAX - o.n, add = Math.min(room, s.n); o.n += add; G.gold += (s.n - add) * itemSellValue(s.id);
  }
  G.inv = out;
}
function rollSpecial(rarity) { return pick(DATA.items.items.filter(i => i.category === '特殊道具' && i.rarity === rarity)).id; }
function rollItemId(table) {
  const t = ITEM_DROP[table];
  let r = rnd() * t.reduce((s, x) => s + x[1], 0);
  for (const [id, w] of t) {
    if ((r -= w) > 0) continue;
    const stat = pick(['hp', 'atk', 'def', 'spd', 'crit', 'eva']);
    if (id === 'sp0' || id === 'sp1') return rollSpecial(id === 'sp0' ? '常見' : '珍品');
    if (id === 'seed') return SEED_NAMES[stat];
    return id;
  }
  return '小藥水';
}

// ============ 裝備掉落 ============
function dropTier(kind) {
  let t = Math.round(G.floor / 2) + ri(-1, 1);
  if (kind === 'elite') t += 2;   // 精英保底再高 2 階
  if (kind === 'boss') t += 1;
  return clamp(t, 1, 20);
}
// 新武器：第 17 階以上的本職武器有 25% 帶神話詞條（第 20 階必定有）
function newWeapon(cls, tier) {
  const w = {cls, tier, roll: rollRoll()};
  if (cls === G.cls && tier >= 17 && tier < 20 && chance(0.25)) w.myth = 1;
  return w;
}
function ownAccPool() { return ACCS.map((a, i) => i).filter(i => ACCS[i].class_id === G.cls); }
// 戰鬥的戰利品種類（選路時就決定，按鈕上預告）：weapon / armor / acc / item / none
function rollLoot(kind) {
  if (kind === 'boss') return 'boss';
  const r = rnd() * 100;
  if (kind === 'elite') return r < 40 ? 'weapon' : r < 80 ? 'armor' : 'acc';   // 精英必定掉本職裝備
  const t = r < 30 ? 'weapon' : r < 60 ? 'armor' : r < 75 ? 'acc' : 'item';
  return t !== 'item' && chance(0.5) ? 'none' : t;   // 一般戰鬥只有一半機率掉裝備
}
function rollRoll() {
  let lo = 0.85;
  if (G.dropFloor > 0 || G.heatOn) lo = 1.0;   // 事件的保底、滿火的保底
  return Math.round((lo + rnd() * (1.15 - lo)) * 100) / 100;
}
// 滿 3 級火苗：這次掉的裝備（頭目寶物三件都算）數值保底 100%，用掉後歸零
function makeDrop(kind, loot) {
  if (!loot) loot = rollLoot(kind);
  const hot = G.heat >= 3 && loot !== 'none' && loot !== 'item' && loot !== 'first';
  G.heatOn = hot;
  const d = makeDrop0(kind, loot);
  G.heatOn = false;
  if (hot && d && d.type !== 'item') { d.heat = true; G.heat = 0; (d.options || [d]).forEach(o => { if (o.item) o.item.hot = 1; }); }   // hot：這件是火苗保底的（卡片上刻痕旁有小火苗；熔煉進去多亮一格）
  return d;
}
function makeDrop0(kind, loot) {
  const hot = G.heatOn;
  // 火苗保底：階級至少比身上那件高一階（防具換別套時高兩階）
  const hotTier = (t, cur, plus = 1) => hot ? clamp(Math.max(t, cur + plus), 1, 20) : t;
  if (loot === 'boss') {   // 頭目：本職武器（階級 +1），或兩件本職飾品挑一件；第 5 層開第二欄那次改成三件飾品
    const pool = ownAccPool().filter(i => !accList().some(a => a.idx === i));
    const a = pick(pool); let b = pick(pool.filter(i => i !== a));
    const gift = resGift([a, b]); if (gift != null) b = gift;   // 夥伴優先：換掉其中一件
    const acc = i => ({type: 'acc', item: {idx: i, roll: rollRoll()}});
    if (!G.slot2 && G.floor >= 5) { const c = pick(pool.filter(i => i !== a && i !== b)); return {type: 'boss', options: [acc(c), acc(a), acc(b)]}; }
    return {type: 'boss', options: [{type: 'weapon', item: newWeapon(G.cls, hotTier(dropTier('boss'), G.weapon.cls === G.cls ? G.weapon.tier : 0))}, acc(a), acc(b)]};
  }
  const elite = kind === 'elite';
  if (loot === 'none') return null;
  if (loot === 'first') {   // 每局第一場一般戰鬥：本職武器，比開局那把高兩階，數值至少 100%
    G.firstWpn = true;
    const w = newWeapon(G.cls, 3); w.roll = Math.max(1, w.roll); return {type: 'weapon', item: w};
  }
  if (loot === 'weapon') {
    const cls = elite || hot || chance(0.5) ? G.cls : pick(CLASSES.filter(c => c !== G.cls));
    return {type: 'weapon', item: newWeapon(cls, hotTier(dropTier(kind), G.weapon.cls === G.cls ? G.weapon.tier : 0))};
  }
  if (loot === 'armor') {
    if (hot) {   // 火苗保底：身上那一套（高一階）或別套（高兩階）
      const same = chance(0.5);
      return {type: 'armor', item: {set: same ? G.armor.set : pick(ARMOR_SETS.filter(x => x !== G.armor.set)), tier: hotTier(dropTier(kind), G.armor.tier, same ? 1 : 2), roll: rollRoll()}};
    }
    return {type: 'armor', item: {set: pick(ARMOR_SETS), tier: dropTier(kind), roll: rollRoll()}};
  }
  if (loot === 'acc') {
    const own = elite || chance(0.5), noP = G.slot2 ? [] : partnerIdxs();
    const pool = ACCS.map((a, i) => i).filter(i => (own ? ACCS[i].class_id === G.cls : ACCS[i].class_id !== G.cls) && !accList().some(a => a.idx === i) && !noP.includes(i));
    return {type: 'acc', item: {idx: pick(pool), roll: rollRoll()}};
  }
  return {type: 'item', item: rollItemId(elite ? 'elite' : 'normal')};
}
// 熔煉：吃掉新裝備，讓目前同欄位的裝備數值 +5%，最多到 130%
const SMELT_MAX = 1.3;
// 飾品主數值不會再增加時就算到上限，不給熔煉（避免白熔）
function canSmelt(type, slot) { const c = G[slot || type]; if (!c || c.roll >= SMELT_MAX - 1e-9) return false;
  if (type !== 'acc') return true; const m = ACCS[c.idx].main_stat; return accStats({...c, roll: smeltRoll('acc', c)})[m] > accStats(c)[m]; }
// 熔煉後的數值：+5%；飾品主數值小，四捨五入後沒變時再往上加，保證主數值至少多 1（到上限為止）
function smeltRoll(type, c) {
  const step = r => Math.min(SMELT_MAX, Math.round(r * 100) / 100);
  let r = step(c.roll + 0.05);
  if (type === 'acc') { const m = ACCS[c.idx].main_stat, before = accStats(c)[m];
    while (r < SMELT_MAX - 1e-9 && accStats({...c, roll: r})[m] <= before) r = step(r + 0.01); }
  return r;
}
function smelt(type, slot, nw) { const c = G[slot || type]; if (c.r0 == null) c.r0 = c.roll; c.roll = smeltRoll(type, c); if (nw && nw.hot && c.roll < SMELT_MAX - 1e-9) c.roll = smeltRoll(type, c); }   // 吃掉火苗保底的那件：多亮一格   // r0：掉落時的數值（刻痕暗金的部分）
// 刻痕：固定 9 格，每格 5%，從 85% 到 130%
const notchOf = r => clamp(Math.floor((r - 0.85) / 0.05 + 1e-6), 0, 9);
// 道具售價基準（未乘樓層係數 F）；賣回給暗商為售價的 40%
function itemBasePrice(id) {
  const it = ITEMS[id];
  if (id.startsWith('女神')) return 600;
  if (it.category === '永久') return 300;
  if (it.category === '回復') return {小藥水: 25, 中藥水: 60, 大藥水: 120}[id] || 40;
  return it.price_F || 30;
}
function itemSellValue(id) { return Math.max(1, Math.round(itemBasePrice(id) * floorF(G.floor) * 0.4)); }
function sellValue(type, item) {
  if (type === 'acc') return Math.round(5 * floorF(G.floor));
  return item.tier;
}
function equipName(type, item) {
  if (type === 'weapon') return WEAPON[item.cls][item.tier - 1].name;
  if (type === 'armor') return ARMOR[item.set][item.tier - 1].name;
  if (type === 'acc') return ACCS[item.idx].name;
  return item;
}
function equipStats(type, item) {
  if (type === 'weapon') return weaponStats(item);
  if (type === 'armor') return armorStats(item);
  if (type === 'acc') return accStats(item);
  return {};
}
function statLine(s) {
  const ord = ['hp', 'atk', 'def', 'spd', 'crit', 'eva'], at = k => ord.includes(k) ? ord.indexOf(k) : 99;   // 數值固定順序，方便上下比較
  return Object.entries(s).filter(([k, v]) => v).sort((a, b) => at(a[0]) - at(b[0])).map(([k, v]) =>
    `${STAT_NAMES[k] || k} ${v > 0 ? '+' : ''}${fmtPct(v)}${k === 'crit' || k === 'eva' ? '%' : ''}`).join('、');
}
function rarityOf(type, item) {
  if (type === 'weapon') return WEAPON[item.cls][item.tier - 1].rarity;
  if (type === 'armor') return ARMOR[item.set][item.tier - 1].rarity;
  return '優良';
}

// ============ 暫時效果 ============
function addBuff(stat, val, dur) {
  const left = dur === 'steps' ? SHORT_STEPS : null;
  if (stat === 'hp') withMaxHpChange(() => G.buffs.push({stat, val, dur, left}));
  else G.buffs.push({stat, val, dur, left});
}
function clearBuffs(pred) { withMaxHpChange(() => { G.buffs = G.buffs.filter(b => !pred(b)); }); }
function tickStepBuffs() {
  withMaxHpChange(() => {
    G.buffs.forEach(b => { if (b.dur === 'steps') b.left--; });
    G.buffs = G.buffs.filter(b => b.dur !== 'steps' || b.left > 0);
  });
  if (G.dropFloor > 0) G.dropFloor--;
}

// ============ 事件效果 ============
// 回傳 {text:[], battle:null|kind}
function applyFx(fx, isBad) {
  const out = {text: [], battle: null};
  const half = isBad && hasAcc('黑貓鈴鐺') ? 1 - 0.5 * accScale('黑貓鈴鐺') : 1;   // 黑貓流：壞事件效果減半
  const F = floorF(G.floor);
  for (const e of fx) {
    const [k, a, b, c, d] = e;
    switch (k) {
      case 'heal': { const r = healPct(a); out.text.push(`回復 ${r.healed} 生命`); break; }
      case 'dmg': { const v = Math.round(maxHp() * a * half); setHp(Math.max(1, G.hp - v)); out.text.push(`受到 ${v} 傷害`); break; }
      case 'gold': {
        let v = Math.round(a * F * (a > 0 ? baseStats().goldMul : half));
        if (v < 0) v = -Math.min(G.gold, -v);
        G.gold += v; out.text.push(v >= 0 ? `獲得 ${v} 金幣` : `失去 ${-v} 金幣`); break;
      }
      case 'buff': {
        const v = a === 'heal' || a === 'gold' ? b : (b < 0 ? Math.round(b * half) : b);
        addBuff(a, v, c);
        const durT = {steps: '數步', floor: '本層內', long: '長時間', next: '下一場戰鬥'}[c];
        out.text.push(`${STAT_NAMES[a]} ${v > 0 ? '+' : ''}${v}%（${durT}）`); break;
      }
      case 'item': { out.text.push(addItemText(a, addItem(a, b))); break; }
      case 'randitem': {
        for (let i = 0; i < b; i++) {
          let id; do { id = rollItemId('normal'); } while (a === 'rare' && (id === '小藥水' || id.endsWith('・小')));
          out.text.push(addItemText(id, addItem(id)));
        }
        break;
      }
      case 'loseitem': {
        const n = removeItem(a, b);
        if (n) out.text.push(`失去 ${a} ×${n}`);
        else if (c) { const v = Math.round(maxHp() * c * half); setHp(Math.max(1, G.hp - v)); out.text.push(`沒有${a}，受到 ${v} 傷害`); }
        else out.text.push(`你沒有${a}，什麼也沒失去`);
        break;
      }
      case 'loserand': {
        if (!G.inv.length) { out.text.push('背包是空的，什麼也沒掉'); break; }
        const s = pick(G.inv); removeItem(s.id, 1); out.text.push(`失去 ${s.id}`); break;
      }
      case 'loseall': { G.inv = []; out.text.push('失去所有道具'); break; }
      case 'poison': {
        G.poison = {pct: a * half, left: b};
        out.text.push(`中毒（${b === 'long' ? '長時間' : b + ' 步'}，每步損失 ${fmtPct(a * half * 100)}% 生命）`); break;
      }
      case 'progress': {
        const before = G.step;
        G.step = clamp(G.step + a, 0, STEPS_PER_FLOOR - (G.floor % 5 === 0 ? 2 : 1));   // 頭目層保留最後一步給頭目
        const d = G.step - before;
        out.text.push(d >= 0 ? `本層進度 +${d} 步` : `本層進度 ${d} 步`); break;
      }
      case 'progress0': { G.step = 0; out.text.push('本層進度歸零'); break; }
      case 'weapon': {
        const t0 = G.weapon.tier;
        G.weapon.tier = clamp(t0 + a, 1, 20);
        out.text.push(`武器 ${a > 0 ? '+' : ''}${G.weapon.tier - t0} 階：${equipName('weapon', G.weapon)}`); break;
      }
      case 'phoenix': {
        if (G.phoenix) { G.gold += Math.round(60 * F); out.text.push(`已持有不死鳥之羽，改為獲得 ${Math.round(60 * F)} 金幣`); }
        else { G.phoenix = true; out.text.push('獲得不死鳥之羽'); }
        break;
      }
      case 'cleanse': {
        const neg = G.buffs.filter(b => b.val < 0);
        if (a === 'all') { clearBuffs(b => b.val < 0); G.poison = null; out.text.push('解除所有負面狀態'); }
        else if (G.poison) { G.poison = null; out.text.push('解除中毒'); }
        else if (neg.length) { const t = neg[0]; clearBuffs(b => b === t); out.text.push(`解除 ${STAT_NAMES[t.stat]}下降`); }
        else out.text.push('身上沒有負面狀態');
        break;
      }
      case 'removepos': { clearBuffs(b => b.val > 0); G.blockHits = 0; out.text.push('失去所有正面狀態'); break; }
      case 'sethp1': { G.hp = 1; out.text.push('生命降為 1'); break; }
      case 'dmgcur': { const v = Math.round(G.hp * a * half); setHp(Math.max(1, G.hp - v)); out.text.push(`受到 ${v} 傷害`); break; }
      case 'blockhits': { G.blockHits = Math.max(G.blockHits, a); out.text.push(`擋下接下來的 ${a} 次攻擊`); break; }
      case 'first': { G.next.first = a; out.text.push({player: '下一場戰鬥由你先攻', enemy: '下一場戰鬥由敵人先攻', enemy2: '下一場戰鬥敵人連續先攻兩次'}[a]); break; }
      case 'enemyhp': { G.next.enemyHp = a; out.text.push('下一個敵人生命 −10%'); break; }
      case 'battle': { out.battle = a; out.text.push({normal: '立刻遭遇戰鬥！', strong: '立刻遭遇強化怪物！', elite: '立刻遭遇精英怪物！'}[a]); break; }
      case 'skill': {
        G.next.skill = a;
        out.text.push(a === 'cdhalf' ? '下一場戰鬥：技能冷卻減半' : '下一場戰鬥：技能從冷卻中開始'); break;
      }
      case 'dropfloor': { G.dropFloor = SHORT_STEPS; out.text.push('數步內掉落的裝備數值保底 100%'); break; }
    }
  }
  return out;
}
