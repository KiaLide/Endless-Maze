'use strict';
// ============ 畫面與操作 ============
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const RARITY_COLOR = {'普通': '#b9b3a6', '優良': '#6cc36a', '稀有': '#5aa2ff', '史詩': '#b47aff', '傳說': '#ffa530', '神話': '#ff5a78'};
let ATLAS = null, AW = 1024, AH = 512;

let _mfc = null;
function monFlashCanvas(w, h) {
  if (!_mfc) _mfc = document.createElement('canvas');
  if (_mfc.width < Math.ceil(w)) _mfc.width = Math.ceil(w);
  if (_mfc.height < Math.ceil(h)) _mfc.height = Math.ceil(h);
  return _mfc;
}
// 震動：設定裡可關閉
function vib(ms) { try { if (SETTINGS.vibrate && navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
// 探索曲：依地區；古堡每 10 層升半音、加速 2%，最多 4 次
const REGION_TRACK = ['forest', 'waterway', 'lava', 'frost', 'abyss', 'castle'];
function exploreMusic(layer = 0) {
  if (!G) return;
  const r = regionIdx(G.floor), n = r === 5 ? Math.min(4, Math.floor((G.floor - 51) / 10)) : 0;
  // 地區順序每局打亂，越深越緊張改看樓層：第 31～50 層多疊一層高八度琶音，第 41～50 層再快一點
  const deep = G.floor > 30 && G.floor <= 50, fast = G.floor > 40 && G.floor <= 50 ? 1.05 : 1;
  AU.music(REGION_TRACK[r], {layer, shift: n, tempo: (1 + 0.02 * n) * fast, deep});
}
// 第一次點擊畫面時開啟聲音（瀏覽器規定）
document.addEventListener('pointerdown', () => { const first = !AU.on; AU.start(); if (first && !G) AU.music('title'); }, {capture: true});
document.addEventListener('keydown', () => { const first = !AU.on; AU.start(); if (first && !G) AU.music('title'); }, {capture: true});
function spr(key, scale = 2, frame = 0, extra = '') {
  const a = DATA.atlas[key]; if (!a) return '';
  let [x, y, w, h] = a;
  if (key.startsWith('wstrip:')) { x += frame * 32; w = 32; }
  return `<span class="spr ${extra}" style="width:${w * scale}px;height:${h * scale}px;background-position:-${x * scale}px -${y * scale}px;background-size:${AW * scale}px ${AH * scale}px"></span>`;
}
function equipIcon(type, item, scale = 2) {
  if (type === 'weapon') return spr('wstrip:' + item.cls, scale, item.tier - 1);
  if (type === 'armor') return spr('misc:armor_' + item.set, scale);
  if (type === 'acc') return spr('misc:acc' + item.idx, scale);
  return spr(itemIcon(item), scale);
}
// 裝備圖示＋圖示正下方的熔煉刻痕（暗金＝掉落時就有、亮金＝熔煉加上去、暗＝還沒亮）；九格全亮外圈熔鐵光
// rk：{faint}＝整條淡掉（要被熔掉的新裝備）；{pre: n}＝熔煉後會亮到第 n 格，先預閃
function ruler(it, rk) {
  if (!it || it.roll == null) return '';
  const n = notchOf(it.roll), n0 = Math.min(n, notchOf(it.r0 != null ? it.r0 : it.roll)), pre = rk && rk.pre || 0;
  let h = ''; for (let i = 0; i < 9; i++) h += `<i class="${i < n0 ? 'a' : i < n ? 'b' : i < pre ? 'pre' : ''}"></i>`;
  return `<span class="ruler${rk && rk.faint ? ' faint' : ''}" aria-hidden="true">${h}${it.hot ? '<em class="r-hot"></em>' : ''}</span>`;
}
function gearIco(type, it, scale = 2, rk) {
  const full = it && it.roll != null && notchOf(it.roll) >= 9;
  const res = type === 'acc' && G && accList().includes(it) && resActive().some(r => r.a === ACCS[it.idx].name || r.b === ACCS[it.idx].name);   // 共鳴中：青綠外框光
  return `<span class="gico${full ? ' molten' : ''}${res ? ' res-on' : ''}">${equipIcon(type, it, scale)}${ruler(it, rk)}</span>`;
}
// 新飾品卡片上的鍊環：發現過＝「會和○○共鳴」；沒發現過＝「？」鍊環（都不寫效果）
function resLine(it) {
  const p = it && it.idx != null ? resPartner(it.idx) : null; if (!p) return '';
  if (!codexHas('res', p.r.id)) { const c = codexData(); if (c.resq[p.r.id] == null) { c.resq[p.r.id] = it.idx; try { localStorage.setItem('em-codex', JSON.stringify(c)); } catch (e) {} } }
  return codexHas('res', p.r.id) ? `<p class="res-line">${chainIco()}會和「${p.other}」共鳴</p>` : `<p class="res-line q">${chainIco(true)}好像會和身上的某件起反應</p>`;
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c])); }

// 技能簡介（長按技能按鈕時顯示，不寫數值；完整倍率在說明頁）
const SKILL_BRIEF = {
  swordsman0: '快速連砍兩刀。', swordsman1: '架起劍擋下敵人下一次攻擊，並借敵人的力量反擊。', swordsman2: '蓄滿力的一擊，必定爆擊。',
  knight0: '盾擊後突刺，並削弱敵人的攻擊力。', knight1: '數回合內防禦大幅提升，被打中時會反擊。', knight2: '結合攻擊與防禦力的猛烈衝鋒。',
  rogue0: '從死角刺擊，非常容易爆擊。', rogue1: '敵人下一次攻擊必定落空，你的下一擊必定爆擊。', rogue2: '多段連刺，每一刀都可能爆擊。',
  wizard0: '火球轟擊，部分無視敵人防禦。', wizard1: '冰霜傷害並凍結敵人；強敵改為減速。', wizard2: '召喚天雷，單發傷害極高。',
  berserker0: '沉重的一擊。', berserker1: '數回合內攻擊大增、防禦下降。', berserker2: '連續旋轉劈砍，並吸取生命。',
  cleric0: '聖光攻擊並回復少量生命。', cleric1: '大量回復並解除負面狀態。', cleric2: '強力的神聖一擊，之後數回合持續回復。',
  fencer0: '快速突刺，有機會追加一擊。', fencer1: '數回合內閃避提升，閃避成功時反擊。', fencer2: '華麗的連續突刺，最後一擊必定爆擊。',
  witch0: '攻擊並吸取生命。', witch1: '數回合內降低敵人的攻擊與防禦。', witch2: '重擊並召喚深淵魔物協助攻擊數回合。',
  ranger0: '精準射擊，必定命中。', ranger1: '射擊並讓敵人長時間中毒。', ranger2: '大量箭矢連續落下。',
  monk0: '快速的多段連打。', monk1: '回復生命並在數回合內提升防禦。', monk2: '一陣百裂拳後接上昇龍收尾。',
};
// 飾品簡介（選擇畫面用，一句白話、不寫數值；完整詞條在裝備頁與說明頁）
const ACC_BRIEF = [
  '連續普通攻擊會多砍一兩刀，用技能或防禦就重新累積。', '防禦時被打會自動反擊，擋下重擊還能讓格擋反擊馬上再用。', '敵人蓄力時，你的攻擊必定爆擊而且更痛。', '吃下重擊後，下一擊傷害翻倍並直接削減破防。', '每次爆擊都讓一個技能更快冷卻好。',
  '防禦改為架盾，擋得比一般防禦更多，擋下的力量加到下一擊。', '速度比敵人快時，第一擊會把敵人的行動條撞回去。', '防禦時能完全擋下重擊和強力攻擊，並且反擊。', '每被打一次就累積審判，用技能時一次釋放。', '生命快見底時會回一大口血，之後幾回合傷害減半，每場一次。',
  '敵人剛出完手、還沒準備好時，你的攻擊必定爆擊。', '戰鬥一開始就能先出手，速度也一定比敵人快。', '普通攻擊會疊毒，死角突刺一次引爆。', '閃過攻擊後，下一擊必定爆擊。', '普通攻擊有機會偷到道具，暗商也賣得更便宜。',
  '普通攻擊有機會點燃敵人，火球術打中會引爆灼燒。', '冰霜新星凍得更久，打凍住的敵人會碎冰並受雙倍傷害；頭目不會被凍住。', '輪流使用不同技能會累積電荷，集滿就降下落雷。', '每用一次技能，其他技能就更快冷卻好。', '防禦改為張開護盾，但不再減半傷害；護盾還在時技能更痛。',
  '血越少打越痛，瀕死時防禦改為怒吼，下一擊必定爆擊並吸血。', '受到的傷害會記下來，之後靠攻擊吸回來。', '普通攻擊能打斷敵人蓄力，讓小怪和精英暈眩。', '嗜血狂怒時攻擊會吸血，血越少吸越多。', '狂戰旋風多砍一下，打倒敵人時回血。',
  '補血補過頭的部分會變成神聖傷害打向敵人。', '每次回血累積聖印，下一擊一次用掉，還能無視護盾。', '喝藥水補過頭的部分會化成守護天使，替你擋下攻擊。', '女神審判冷卻更短，生命全滿時傷害更高。', '治癒祈禱額外給你一層護盾。',
  '每次閃過攻擊，行動條立刻往前衝。', '防禦改為見切架式，必定閃開重擊並反擊。', '每次攻擊疊一層薔薇，薔薇終舞一次綻放。', '連續幾回合沒被打到，下一擊傷害翻倍。', '防禦後的下一擊，和每場的第一擊，必定爆擊。',
  '吸取溢出的生命會變成血契，讓下一個技能更痛。', '普通攻擊會延長詛咒，被詛咒的敵人蓄力會失敗並遭到反噬。', '深淵召喚的召喚物留得更久。', '敵人身上的中毒、灼燒越多種，你打得越痛。', '遇到壞事件時，壞效果減半。',
  '防禦改為瞄準，下一次瞄準射擊必定爆擊且傷害翻倍。', '中毒的敵人會變慢，出手延後。', '流星箭雨冷卻更短，趁敵人蓄力時放還能打斷。', '開場先出手且第一擊更痛，敵人一蓄力你就搶先行動。', '打倒敵人時會多掉道具。',
  '普通攻擊改為連打兩下，並讓連環拳更快冷卻好。', '防禦改為運氣，回血並累積氣，但不減傷；氣讓氣功護體更持久。', '每回合傷害越來越高，被打中就重新累積。', '閃過攻擊時回血，下一擊更痛。', '吃下重擊時傷害大減，反震讓敵人出手延後。',
];
// 選擇畫面的卡片：圖示、名稱、流派（或武器種類）、一句白話；頭目寶物多一句與目前裝備的比較
function pickCard(k, type, it, verdict) {
  const r = rarityOf(type, it);
  let sub, line;
  if (type === 'acc') { sub = ACCS[it.idx].style; line = ACC_BRIEF[it.idx] || ''; const nd = accNeed(it.idx); if (nd) line += `<span class="pick-need">${needText(nd)}</span>`; }
  else { const cur = G.weapon; sub = CHAR[it.cls].weapon_type; line = cur ? `會換掉你現在的「${equipName('weapon', cur)}」。` : ''; if (it.tier === 20 || it.myth) line += `附帶神話效果「${MYTHIC[it.cls].name}」。`; }
  return `<div class="pick-card" data-k="${k}" role="button" tabindex="0"><div class="pick-ic">${gearIco(type, it, 2)}</div><div class="pick-tx"><b style="color:${RARITY_COLOR[r]}">${equipName(type, it)}</b><small>${sub}</small><p>${line}</p>${verdict ? `<p class="pick-v v-${verdict.k}">${verdict.text}</p>` : ''}${type === 'acc' ? resLine(it) : ''}</div></div>`;
}
// 飾品主要效果還用不到時的說明
function needText(nd) { return nd.skill ? `第 ${nd.floor} 層學會「${nd.skill}」後才會發揮。` : `第 ${nd.floor} 層學會第二個技能後才會發揮。`; }
// 選擇畫面：點卡片選中，再按唯一的主按鈕確定；回傳選中的索引
async function pickModal(html, label) {
  let sel = -1;
  const done = modal(html, [[label, 'ok', 'primary']], 'wide pick');
  const btn = $('#modal-btns button'); if (btn) { btn.disabled = true; btn.textContent = '先點一張卡'; }
  const cards = [...$('#modal-body').querySelectorAll('.pick-card')];
  const choose = c => { if (modalLocked()) return; sel = +c.dataset.k; cards.forEach(x => x.classList.toggle('on', x === c)); if (btn) { btn.disabled = false; btn.textContent = label; } AU.sfx('tap'); };
  cards.forEach(c => { c.onclick = () => choose(c); c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(c); } }; });
  if (window.__fast) { sel = 0; if (btn) btn.disabled = false; }
  const v = await done;
  if (v === 'reroll') return 'reroll';   // 頭目寶物的重抽按鈕
  AU.sfx('buy');
  return sel;
}
// 第 20 階神話武器的特殊效果說明（不受非本職影響）
function mythicLine(it, tag = 'p') { if (it.tier !== 20 && !it.myth) return ''; const m = MYTHIC[it.cls]; return `<${tag} class="affix">神話・${m.name}：${m.text}（不受非本職影響）</${tag}>`; }
// 狀態說明（只寫效果，不寫數值）
const TIPS = {
  poison: '中毒：每回合開始時受到毒傷害。', burn: '灼燒：每回合開始時受到火焰傷害。', freeze: '凍結／暈眩：跳過下一次行動。',
  slow: '減速：速度下降，行動變慢。', cursed: '詛咒：攻擊與防禦下降。', shield: '護盾：先吸收受到的傷害，打破後才會扣生命。',
  broken: '破防中：跳過下一次行動，這段期間受到的傷害大幅增加。', enraged: '狂暴：攻擊力上升。',
  guard: '防禦中：到你下一次行動前，受到的傷害減半；被攻擊命中仍會中斷連擊。', bulwarkGuard: '架盾：到你下一次行動前，大幅減少受到的傷害，擋下的力量會加到下一次攻擊。',
  parry: '格擋：擋下敵人下一次攻擊並反擊。', smoke: '煙幕：敵人下一次攻擊必定落空，你的下一擊必定爆擊。', mikiri: '見切：閃避提高，閃避成功時反擊。',
  rage: '狂怒：攻擊大幅上升，防禦下降。', mikiriStance: '見切架式：到你下一次行動前，蓄力重擊與強力攻擊必定閃開並強力反擊；一般攻擊只減半傷害。', aim: '瞄準：下一次瞄準射擊大幅強化並必定爆擊。',
  mirror: '鏡盾：下一次受到的攻擊會完全反彈給敵人。', potRage: '狂暴藥：攻擊上升，但受到的傷害也增加。',
  unyield: '不屈：這段期間受到的傷害減半。', delay: '延遲傷害：不屈期間延後的傷害，之後每回合扣一部分。',
  combo: '連擊：每打中一段就累積，傷害越來越高；被攻擊命中就會中斷。中毒、灼燒不會中斷。多段攻擊多的職業每層加成較少、上限較高。',
  haste: '加速：速度上升，行動變快。', mercy: '慈悲：每回合開始時回復生命。', echo: '回響：上一個技能會在這回合以較弱的威力自動再施放一次。',
  pain: '痛苦轉嫁：你受到的傷害，會在牠接下來的行動時以詛咒傷害還給牠。', future: '先見：看得到敵人接下來的數次行動。',
  lucky: '幸運金幣：這場戰鬥獲勝時，掉落更好、金幣更多。', phoenix: '不死鳥之羽：倒下時會自動復活一次。',
  poisonWalk: '中毒：每走一步都會扣生命。', barrier: '守護結界：擋下接下來的攻擊。',
  judge: '審判：使用技能時消耗，層數越多技能越痛。', pact: '血契：使用技能時消耗，層數越多技能越痛。', volt: '電荷：滿層時下一次攻擊追加落雷。',
  qi: '氣：氣功護體會依層數持續更久。', bulwark: '架盾力量：會加到下一次攻擊上。', debt: '血債：之後的攻擊會依此回復生命。',
  iai: '拔刀：下一次攻擊必定爆擊並強化。', shout: '怒吼：下一次攻擊必定爆擊並吸取生命。', holyMark: '聖印：每次回復生命累積，下一次攻擊消耗全部，層數越多越痛，並無視護盾。',
  vg: '反擊架勢：每被打中一次累積，下一次攻擊消耗全部，層數越多越痛。', wall: '鋼鐵壁壘：防禦大幅提升，被攻擊命中時會反擊。',
  angel: '守護天使：完全擋下接下來的攻擊，數字是剩餘次數；擋下時不會中斷連擊。', undying: '不死吸血：狂怒期間攻擊會吸取生命，生命越低吸得越多。',
  chain: '雙刃：連續普通攻擊，第二下多砍一刀、第三下起多砍兩刀；用技能或防禦會歸零。', atkUp: '攻擊上升。', atkDown: '攻擊下降。', defUp: '防禦上升。', defDown: '防禦下降。', evaUp: '閃避上升。',
  evaDown: '閃避下降。', spdUp: '速度上升，行動變快。', spdDown: '速度下降，行動變慢。', hitUp: '命中上升。', hitDown: '命中下降，攻擊比較容易落空。',
  critUp: '爆擊率上升。', critDown: '爆擊率下降。',
  stack: '越戰越強：每次行動後攻擊力都會再提高。', phase2: '第二階段：攻擊與速度提升。', phase3: '最終階段：攻擊與速度提升，並會定期發動終焉一擊。',
  bat: '蝙蝠化：化成蝙蝠群，非常難以命中。', minion: '手下：每次敵人行動後，手下也會攻擊你，並中斷連擊。',
  iceArmor: '冰甲：前幾次受到的攻擊傷害降低，打碎後恢復正常。', stone: '石化：開場幾回合身體堅硬，受到的傷害降低。',
  nextCrit: '必定爆擊：你的下一次攻擊必定爆擊。', hot: '持續回復：每回合開始時回復生命。', qigong: '氣功護體：防禦提升中。',
  summon: '深淵魔物：每次你行動後追擊敵人並吸取生命，數字是剩餘回合。', nextBoost: '下一擊強化：你的下一次攻擊傷害提高。',
  dragon: '龍紋：沒有受傷的回合會累積增傷，受到傷害就歸零。', rose: '薔薇：命中會累積，薔薇終舞會依層數強化。',
  oath: '守誓之盾：防禦中可以完全擋下蓄力重擊或強力攻擊，並且反擊。', veteran: '老兵反擊：下一次攻擊傷害大幅提高，並削減敵人的破防值。',
  unyieldReady: '不屈待命：生命第一次降得很低時，會回復部分生命，接下來幾回合受到的傷害減半。', cdhalf: '這場戰鬥使用技能後的冷卻減半。',
  nextFirst: '下一場戰鬥由你先攻。', nextEnemyFirst: '下一場戰鬥由敵人先攻。', nextEnemyHp: '下一個敵人的生命降低。',
  nextCdStart: '下一場戰鬥開始時，技能都在冷卻中。', dropGuard: '裝備保底：接下來幾步拿到的裝備，數值不會低於標準。',
};
// 能力增減的標籤（依正負顯示上升或下降）
function modChips(u) {
  const out = [];
  for (const [k, n, up, dn] of [['atkMod', '攻擊', 'atkUp', 'atkDown'], ['defMod', '防禦', 'defUp', 'defDown'], ['spdMod', '速度', 'spdUp', 'spdDown'],
    ['evaMod', '閃避', 'evaUp', 'evaDown'], ['hitMod', '命中', 'hitUp', 'hitDown'], ['critMod', '爆擊', 'critUp', 'critDown']]) {
    const v = stSum(u, k); if (v) out.push(chip(n + (v > 0 ? '↑' : '↓'), v > 0 ? 'good' : 'bad', TIPS[v > 0 ? up : dn]));
  }
  if (stHas(u, 'haste')) out.push(chip('加速', 'good', TIPS.haste));
  return out;
}
// 下一次攻擊必定爆擊的條件（與 pHit 相同）
function sureCrit() {
  const {P, E} = B, it = E.intent;
  if (P.iai || P.shout) return true;
  if (!P.firstAttackDone && hasAcc('居合之鍔')) return true;
  if (hasAcc('破軍護符') && E.charging) return true;
  return shadowReady();
}
// 攻擊按鈕說明：依飾品變化
function attackTip(P) {
  const t = ['攻擊：用目前的武器普通攻擊。'];
  if (hasAcc('百裂綁手')) t.push(`普通攻擊改成打兩下${accOwn('百裂綁手') ? '，每 3 次讓連環拳冷卻縮短' : ''}。`);
  if (hasAcc('雙刃徽章')) t.push('連續普通攻擊會多砍一兩刀（雙刃）。');
  if (hasAcc('蛇牙項鍊')) t.push('命中會讓敵人中毒並疊加。');
  if (hasAcc('熔岩寶珠')) t.push('命中有機會讓敵人灼燒。');
  if (hasAcc('巨人腕環')) t.push('命中可以打斷敵人的蓄力。');
  if (hasAcc('金幣袋') && !B.stole) t.push('命中有機會偷到道具。');
  if (hasAcc('舞者腳鍊')) t.push(P.noDmgTurns >= 4 ? '舞姬之步已就緒：這次攻擊傷害大幅提高！' : '連續數回合沒受傷時，下一次普通攻擊大幅強化。');
  if (G.cls === 'monk') t.push('有機會追加連打。');
  t.push('連續命中會累積連擊。');
  return t.join('');
}
// 技能按鈕說明：飾品、武器帶來的變化
function skillNotes(i) {
  const c = G.cls, n = [];
  if (B && B.skillHalf) n.push('這場戰鬥冷卻減半');
  if (c === 'knight' && i === 2 && hasAcc('騎兵號角')) n.push('騎兵號角：冷卻縮短');
  if (c === 'cleric' && i === 2 && hasAcc('審判天秤')) n.push('審判天秤：冷卻縮短');
  if (c === 'berserker' && i === 2 && hasAcc('暴風腰帶')) n.push('暴風腰帶：段數增加');
  if (c === 'witch' && i === 2 && hasAcc('深淵之鑰')) n.push('深淵之鑰：召喚物留場更久');
  if (c === 'wizard' && i === 1 && hasAcc('永凍水晶')) n.push('永凍水晶：凍結更久');
  if (c === 'ranger' && i === 0 && stHas(B.P, 'aim')) n.push('瞄準完成：這次大幅強化並必定爆擊');
  if (c === 'ranger' && i === 2 && ownAcc('流星箭羽')) n.push('流星箭羽：冷卻縮短，可以打斷蓄力');
  if (c === 'rogue' && i === 0 && ownAcc('蛇牙項鍊')) n.push('蛇牙項鍊：引爆敵人身上的毒');
  if (c === 'wizard' && i === 0 && ownAcc('熔岩寶珠')) n.push('熔岩寶珠：引爆敵人身上的灼燒');
  if (c === 'monk' && i === 1 && ownAcc('氣功念珠') && B.P.qi) n.push('氣功念珠：依氣的層數持續更久');
  if (G.weapon.cls !== c) n.push('非本職武器：效果較弱');
  if (mythic('wizard')) n.push('創世：下一回合會回響一次');
  return n.length ? '（' + n.join('；') + '）' : '';
}
function bodyTip(b) {
  const d = BODY[b], weak = [], res = [];
  for (const k of ['slash', 'magic', 'dot']) { if (d[k] > 1) weak.push(DMG_NAMES[k]); if (d[k] < 1) res.push(DMG_NAMES[k]); }
  return `${b}：${d.desc}。弱點：${weak.join('、') || '無'}；抗性：${res.join('、') || '無'}。`;
}
// 狀態標籤：data-tip 是懸停（電腦）或長按（手機）時顯示的實際效果
function chip(text, cls, tip) { return `<b class="chip ${cls}" data-tip="${esc(tip || text)}" tabindex="0">${text}</b>`; }
const pct = v => `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;
function initTips() {
  const tip = document.createElement('div'); tip.id = 'tip'; tip.hidden = true; $('#app').appendChild(tip);
  // 手機（pt 為手指位置）：放在手指上方，避開手指與手掌；上方放不下才放到手指下方較遠處
  const showTip = (el, pt) => {
    tip.textContent = el.dataset.tip; tip.hidden = false;
    const r = el.getBoundingClientRect(), a = $('#app').getBoundingClientRect();
    const w = Math.min(260, a.width - 24); tip.style.maxWidth = w + 'px';
    let x, y;
    if (pt) {
      const px = pt.x - a.left, py = pt.y - a.top;
      x = px - tip.offsetWidth / 2;
      y = py - tip.offsetHeight - 56;
      if (y < 8) y = py + 64;
    } else {
      x = r.left - a.left; y = r.bottom - a.top + 6;
      if (y + tip.offsetHeight > a.height - 8) y = r.top - a.top - tip.offsetHeight - 6;
    }
    x = Math.max(8, Math.min(x, a.width - tip.offsetWidth - 8));
    y = Math.max(8, Math.min(y, a.height - tip.offsetHeight - 8));
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  };
  const hide = () => { tip.hidden = true; };
  document.addEventListener('mouseover', e => { const el = e.target.closest('[data-tip]'); if (el && matchMedia('(hover: hover)').matches) showTip(el); });
  document.addEventListener('mouseout', e => { if (e.target.closest('[data-tip]')) hide(); });
  document.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el && !pressEl) showTip(el); });
  document.addEventListener('focusout', hide);
  // 手機：按住 0.35 秒才顯示說明；顯示過說明的這次按壓，放開時不觸發按鈕
  let pressEl = null, pressTimer = 0, pressShown = false;
  document.addEventListener('touchstart', e => {
    clearTimeout(pressTimer); pressShown = false;
    const el = e.target.closest('[data-tip]'); pressEl = el;
    const t = e.touches[0], pt = t && {x: t.clientX, y: t.clientY};
    if (el) pressTimer = setTimeout(() => { if (pressEl === el) { pressShown = true; showTip(el, pt); } }, 350);
  }, {passive: true});
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-tip]');
    if (el && el === pressEl && pressShown) { e.stopImmediatePropagation(); e.preventDefault(); }
    pressEl = null; pressShown = false;
  }, true);
  const end = () => { clearTimeout(pressTimer); hide(); };
  document.addEventListener('touchend', end); document.addEventListener('touchmove', end, {passive: true}); document.addEventListener('touchcancel', end);
  document.addEventListener('contextmenu', e => { if (e.target.closest('[data-tip]')) e.preventDefault(); });
}
// 依迷宮視窗的長寬比決定畫布高度（寬固定 160 像素）
function fitView() {
  if (!view) return;
  const r = $('#view-wrap').getBoundingClientRect();
  const h = r.width ? clamp(Math.round(VIEW_W * r.height / r.width), 120, 340) : 200;
  if (h === VIEW_H && view.height === h) return;
  VIEW_H = h; view.width = VIEW_W; view.height = VIEW_H;
  vctx.imageSmoothingEnabled = false; vimg = vctx.createImageData(VIEW_W, VIEW_H);
}
function show(id) { $$('.screen').forEach(s => s.hidden = s.id !== id); if (id === 'scr-game') requestAnimationFrame(fitView); }
let toastT = 0;
// 自動消失的橫幅（過層、解鎖）；點一下可以提早關掉
async function flashBanner(html, ms = 1500, cls = '') {
  const b = $('#banner'); if (!b) return;
  b.innerHTML = html; b.className = 'flash-banner ' + cls; b.hidden = false;
  if (window.__fast) { b.hidden = true; return; }
  await new Promise(res => { const t = setTimeout(res, ms); b.onclick = () => { clearTimeout(t); res(); }; });
  b.hidden = true;
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 1800); }

// ---------- 通用視窗 ----------
let modalResolve = null, modalLockUntil = 0;
const modalLocked = () => Date.now() < modalLockUntil;
// opts.cancel：點視窗外、返回鍵、Esc 時回傳的值（沒給就不能這樣關閉）；opts.tapOut = false 時只有返回鍵、Esc 能關
let modalCancel = null;
function modal(html, buttons = [], cls = '', opts = {}) {
  const m = $('#modal');
  $('#log').textContent = '';   // 開視窗時清掉戰鬥訊息
  m.className = 'modal ' + cls;
  $('#modal-body').innerHTML = html;
  const bar = $('#modal-btns'); bar.innerHTML = '';
  modalCancel = 'cancel' in opts ? {v: opts.cancel, tap: opts.tapOut !== false} : null;
  return new Promise(res => {
    modalResolve = v => { m.hidden = true; modalResolve = null; modalCancel = null; res(v); };
    modalLockUntil = window.__fast ? 0 : Date.now() + 400;   // 視窗出現後 0.4 秒內不接受點擊，避免誤按
    buttons.forEach(([label, val, style]) => {
      const b = document.createElement('button'); b.className = 'btn ' + (style || ''); b.textContent = label;
      b.onclick = () => { if (!modalLocked()) { AU.sfx('tap'); modalResolve(val); } }; bar.appendChild(b);
    });
    m.hidden = false;
    const first = bar.querySelector('button'); if (first) first.focus({preventScroll: true});
  });
}

function cancelModal(byTap) {
  if (!modalResolve || !modalCancel || (byTap && !modalCancel.tap) || (byTap && modalLocked())) return false;
  modalResolve(modalCancel.v); return true;
}
// 點視窗外（半透明背景）關閉
document.addEventListener('click', e => { if (e.target.id === 'modal') cancelModal(true); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') cancelModal(false); });
// Android 返回鍵：有視窗時先關視窗（不能關的視窗就忽略返回鍵），沒有視窗才交給系統
window.onAndroidBack = () => {
  if (!$('#modal').hidden) { cancelModal(false); return true; }
  return false;
};

// ============ 場景渲染（簡易光線投射） ============
const VIEW_W = 160;
let VIEW_H = 200;   // 依畫面比例調整，讓迷宮填滿可用空間
// 十字路口：玩家停在路口前，前、左、右三條通道都延伸到霧裡，看不到盡頭
const MAP_N = 31, MAP_C = 15;
const MAP = Array.from({length: MAP_N}, (_, y) => Array.from({length: MAP_N}, (_, x) => (x === MAP_C || y === MAP_C) && x > 0 && y > 0 && x < MAP_N - 1 && y < MAP_N - 1 ? '.' : '#').join(''));
const CAM0 = {x: MAP_C + 0.5, y: MAP_C + 2.5, a: -Math.PI / 2};
const TEX = {};
let view, vctx, vimg;
const cam = {x: CAM0.x, y: CAM0.y, a: CAM0.a, bob: 0, fade: 0, region: 0};
const scene = {mon: null, monScale: 2.6, monShake: 0, monFlash: 0, monDead: 0, ev: null, wpnKick: 0, playerHit: 0, special: 0,
  clock: 0, freezeUntil: 0, monBox: null, knock: 0, squash: 0, flashCol: '#fff', lunge: 0, lungeBig: false, recoil: 0, parts: [], blocks: null, dying: null, wpnT0: -1e9, ghostUntil: 0, slash: null, star: null};
// 二次幀：怪物的畫布裁切，給碎裂用
let _snap = null;

function texFrom(key) {
  const [x, y, w, h] = DATA.atlas[key];
  const c = document.createElement('canvas'); c.width = 32; c.height = 32;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  try { g.drawImage(ATLAS, x, y, w, h, 0, 0, 32, 32); return g.getImageData(0, 0, 32, 32).data; }
  catch (e) {
    // 無法讀取像素時（例如 file:// 被視為跨來源），改用純色材質，避免整個畫面變黑
    const fb = {0: [92, 88, 84], 1: [52, 66, 48], 2: [30, 32, 36]}[key.split(':')[2]] || [80, 80, 80];
    const t = new Uint8ClampedArray(32 * 32 * 4);
    for (let i = 0; i < t.length; i += 4) { const n = ((i >> 2) % 32 === 0 || (i >> 7) % 16 === 0) ? 0.7 : 1; t[i] = fb[0] * n; t[i + 1] = fb[1] * n; t[i + 2] = fb[2] * n; t[i + 3] = 255; }
    return t;
  }
}
function regionTex(r) {
  if (TEX[r]) return TEX[r];
  const k = REGIONS[r].key;
  const floor = texFrom(`scene:${k}:1`), ceil = texFrom(`scene:${k}:2`);
  TEX[r] = {wall: texFrom(`scene:${k}:0`), floor, ceil, floorAvg: avgColor(floor), ceilAvg: avgColor(ceil), fog: hex(REGIONS[r].fog), sky: hex(REGIONS[r].sky)};
  return TEX[r];
}
function avgColor(t) {
  const c = [0, 0, 0];
  for (let i = 0; i < t.length; i += 4) { c[0] += t[i]; c[1] += t[i + 1]; c[2] += t[i + 2]; }
  return c.map(v => v / (t.length / 4));
}
function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function cell(x, y) { const r = MAP[Math.floor(y)]; return !r || r[Math.floor(x)] !== '.'; }

function renderView() {
  if (!vctx) return;
  const T = regionTex(cam.region), d = vimg.data;
  const W = VIEW_W, H = VIEW_H, fov = 0.66;
  const dirX = Math.cos(cam.a), dirY = Math.sin(cam.a), plX = -dirY * fov, plY = dirX * fov;
  const horizon = H / 2 + Math.sin(cam.bob) * 2;
  const zbuf = new Float32Array(W);
  const fogMax = 7;
  const shade = (dist, base) => Math.max(0, 1 - dist / fogMax) * base;
  // 地板與天花板
  for (let y = 0; y < H; y++) {
    const isFloor = y > horizon;
    const p = isFloor ? y - horizon : horizon - y;
    if (p < 0.5) { for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; d[i] = T.fog[0]; d[i + 1] = T.fog[1]; d[i + 2] = T.fog[2]; d[i + 3] = 255; } continue; }
    const rowDist = (W * 0.5) / p;
    const sx = (dirX - plX) * rowDist / W * 2, sy = (dirY - plY) * rowDist / W * 2;
    let fx = cam.x + rowDist * (dirX - plX), fy = cam.y + rowDist * (dirY - plY);
    const tex = isFloor ? T.floor : T.ceil, avg = isFloor ? T.floorAvg : T.ceilAvg;
    // 天花板越往上越暗，畫面重心落在中間
    const s = shade(rowDist, isFloor ? 1 : 0.45) * (isFloor ? 1 : 0.55 + 0.45 * (y / horizon));
    const m = clamp((rowDist - 1.5) / 2.5, 0, 1); // 越遠越接近平均色，避免條紋
    for (let x = 0; x < W; x++) {
      const tx = (Math.floor(fx * 32) & 31), ty = (Math.floor(fy * 32) & 31);
      const ti = (ty * 32 + tx) * 4, i = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) d[i + c] = (tex[ti + c] * (1 - m) + avg[c] * m) * s + T.fog[c] * (1 - s);
      d[i + 3] = 255;
      fx += sx; fy += sy;
    }
  }
  // 牆
  for (let x = 0; x < W; x++) {
    const camX = 2 * x / W - 1;
    const rx = dirX + plX * camX, ry = dirY + plY * camX;
    let mx = Math.floor(cam.x), my = Math.floor(cam.y);
    const ddx = Math.abs(1 / rx), ddy = Math.abs(1 / ry);
    let stepX, stepY, sdx, sdy, side = 0;
    if (rx < 0) { stepX = -1; sdx = (cam.x - mx) * ddx; } else { stepX = 1; sdx = (mx + 1 - cam.x) * ddx; }
    if (ry < 0) { stepY = -1; sdy = (cam.y - my) * ddy; } else { stepY = 1; sdy = (my + 1 - cam.y) * ddy; }
    let hit = false, guard = 0;
    while (!hit && guard++ < 64) {
      if (sdx < sdy) { sdx += ddx; mx += stepX; side = 0; } else { sdy += ddy; my += stepY; side = 1; }
      if (cell(mx + 0.5, my + 0.5)) hit = true;
    }
    const dist = side === 0 ? sdx - ddx : sdy - ddy;
    zbuf[x] = dist;
    const lh = W / dist;
    const top = Math.floor(horizon - lh / 2), bot = Math.floor(horizon + lh / 2);
    let wx = side === 0 ? cam.y + dist * ry : cam.x + dist * rx; wx -= Math.floor(wx);
    const tx = Math.floor(wx * 32) & 31;
    const s = shade(dist, side ? 0.78 : 1);
    for (let y = Math.max(0, top); y < Math.min(H, bot); y++) {
      const ty = Math.floor((y - top) / lh * 32) & 31;
      const ti = (ty * 32 + tx) * 4, i = (y * W + x) * 4;
      // 牆面降低一點飽和度，讓怪物與道具比背景搶眼
      const wr = T.wall[ti], wg = T.wall[ti + 1], wb = T.wall[ti + 2], gy = (wr + wg + wb) / 3 * 0.2;
      d[i] = (wr * 0.8 + gy) * s + T.fog[0] * (1 - s); d[i + 1] = (wg * 0.8 + gy) * s + T.fog[1] * (1 - s); d[i + 2] = (wb * 0.8 + gy) * s + T.fog[2] * (1 - s);
    }
  }
  // 只有直接吃下重擊時整個迷宮才泛紅，而且只有原本的 0.4 倍
  if (scene.playerHit > 0) for (let i = 0; i < d.length; i += 4) { d[i] = Math.min(255, d[i] + 36 * scene.playerHit); }
  vctx.putImageData(vimg, 0, 0);
  // 怪物或事件物件
  if (scene.mon && scene.monDead < 1) {
    const [x, y, w, h] = DATA.atlas[scene.mon];
    const E = B && B.E;
    const charging = !!(E && E.charging && !B.over);
    // 被打：壓扁 1.06/0.94、往後退 2px；敵人出手前：放大前衝；完美防禦：被震退
    const sq = scene.squash, kn = scene.knock, lg = scene.lunge, lgs = scene.lungeBig ? 0.15 : 0.08;
    const s = scene.monScale * (1 - 0.04 * kn) * (1 + lgs * lg) * (1 - 0.06 * scene.recoil);
    const dw = w * s * (1 + 0.06 * sq), dh = h * s * (1 - 0.06 * sq);
    const sx = (W - dw) / 2 - 2 * kn;
    const sy = horizon + 46 - dh + Math.sin(scene.clock / 380) * 1.5 - (scene.special * 6) + 3 * lg + (charging ? 3 : 0);
    vctx.save();
    vctx.fillStyle = 'rgba(0,0,0,.45)'; vctx.beginPath(); vctx.ellipse(W / 2, horizon + 46, dw * 0.36, 5, 0, 0, Math.PI * 2); vctx.fill();
    // 怪物先畫到離屏畫布：狀態染色、受擊閃色都只染怪物本身，不會蓋到牆
    const oc = monFlashCanvas(dw + 4, dh + 4), oc2 = oc.getContext('2d');
    oc2.setTransform(1, 0, 0, 1, 0, 0); oc2.clearRect(0, 0, oc.width, oc.height); oc2.imageSmoothingEnabled = false;
    oc2.globalCompositeOperation = 'source-over'; oc2.globalAlpha = 1; oc2.drawImage(ATLAS, x, y, w, h, 2, 2, dw, dh);
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 200);
    const tint = !E ? null : stHas(E, 'broken') ? ['#b070ff', 0.3 + 0.2 * pulse] : stHas(E, 'freeze') ? ['#7fd4ff', 0.45] : stHas(E, 'burn') ? ['#ff7a2a', 0.18 + 0.12 * pulse] : stHas(E, 'poison') ? ['#7ee04a', 0.18 + 0.12 * pulse] : null;
    oc2.globalCompositeOperation = 'source-atop';
    if (tint) { oc2.globalAlpha = tint[1]; oc2.fillStyle = tint[0]; oc2.fillRect(0, 0, dw + 4, dh + 4); }
    if (scene.monFlash > 0) { oc2.globalAlpha = Math.min(1, scene.monFlash) * 0.85; oc2.fillStyle = scene.flashCol; oc2.fillRect(0, 0, dw + 4, dh + 4); }
    oc2.globalAlpha = 1; oc2.globalCompositeOperation = 'source-over';
    const ox = Math.round(sx) - 2, oy = Math.round(sy) - 2, ow = Math.ceil(dw) + 4, oh = Math.ceil(dh) + 4;
    scene.monBox = {x: ox / W, y: oy / H, w: ow / W, h: oh / H};
    scene.monPx = {ox, oy, ow, oh};
    // 蓄力：怪物下沉一點、黃框閃、頭上一個「!」
    if (charging) {
      const yc = monTintCanvas(oc, ow, oh, '#ffd34a');
      vctx.save(); vctx.globalAlpha = 0.45 + 0.55 * pulse;
      for (const [ddx, ddy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) vctx.drawImage(yc, 0, 0, ow, oh, ox + ddx, oy + ddy, ow, oh);
      vctx.restore();
    }
    // 1px 黑色外框；精英紅光、頭目金光
    vctx.save(); vctx.filter = 'brightness(0)';
    for (const [ddx, ddy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) vctx.drawImage(oc, 0, 0, ow, oh, ox + ddx, oy + ddy, ow, oh);
    vctx.restore();
    if (charging) { vctx.shadowColor = '#ffd34a'; vctx.shadowBlur = 10 + 6 * pulse; }   // 蓄力一律黃光，紅留給致命
    else if (E && (E.rank === '精英' || E.rank === '頭目')) { vctx.shadowColor = E.rank === '頭目' ? '#ffcc33' : '#ff3b3b'; vctx.shadowBlur = 10 + 4 * pulse; }
    vctx.drawImage(oc, 0, 0, ow, oh, ox, oy, ow, oh);
    vctx.shadowBlur = 0;
    // 留一份怪物的樣子給碎裂用（被打閃白的那幾格不留，碎片才是怪物本來的顏色）
    if (!(scene.monFlash > 0.1)) {
      if (!_snap) _snap = document.createElement('canvas');
      if (_snap.width !== ow || _snap.height !== oh) { _snap.width = ow; _snap.height = oh; }
      const sc = _snap.getContext('2d'); sc.clearRect(0, 0, ow, oh); sc.drawImage(oc, 0, 0, ow, oh, 0, 0, ow, oh);
    }
    if (charging) {
      const bx = W / 2, by = oy - 6 + Math.sin(performance.now() / 120) * 1.5;
      vctx.font = '700 14px Silkscreen, monospace'; vctx.textAlign = 'center'; vctx.lineWidth = 3; vctx.strokeStyle = '#000';
      vctx.strokeText('!', bx, by); vctx.fillStyle = '#ffd34a'; vctx.fillText('!', bx, by);
    }
    // 護盾：一圈半透明的藍光
    if (E && stHas(E, 'shield')) { vctx.globalAlpha = 0.25 + 0.1 * pulse; vctx.strokeStyle = '#8fd0ff'; vctx.lineWidth = 2; vctx.beginPath(); vctx.ellipse(W / 2, sy + dh / 2, dw * 0.55, dh * 0.55, 0, 0, Math.PI * 2); vctx.stroke(); vctx.globalAlpha = 1; }
    // 破防：紫色光圈往外擴散
    if (scene.breakFx > 0) { const k = 1 - scene.breakFx; vctx.globalAlpha = scene.breakFx; vctx.strokeStyle = '#c58bff'; vctx.lineWidth = 3; vctx.beginPath(); vctx.ellipse(W / 2, sy + dh / 2, dw * (0.4 + k * 0.6), dh * (0.4 + k * 0.6), 0, 0, Math.PI * 2); vctx.stroke(); vctx.globalAlpha = 1; }
    vctx.restore();
  }
  drawHitFx(W, H);
  if (scene.ev) {
    const [x, y, w, h] = DATA.atlas[scene.ev];
    const s = 1.6, dw = w * s, dh = h * s, sx = (W - dw) / 2, sy = horizon + 40 - dh + Math.sin(performance.now() / 300) * 2;
    vctx.save(); vctx.globalAlpha = 0.35 + 0.15 * Math.sin(performance.now() / 250);
    vctx.fillStyle = '#ffe9a8'; vctx.beginPath(); vctx.ellipse(W / 2, horizon + 40, 22, 6, 0, 0, Math.PI * 2); vctx.fill(); vctx.restore();
    if (scene.evTone === 'down') { vctx.save(); vctx.filter = 'grayscale(0.7) brightness(0.7) sepia(0.4) hue-rotate(-40deg)'; }
    vctx.drawImage(ATLAS, x, y, w, h, Math.round(sx), Math.round(sy), dw, dh);
    if (scene.evTone === 'down') vctx.restore();
  }
  // 路線盡頭的光：顏色和路線按鈕一樣
  if (G && !B && $('#scr-game').dataset.mode === 'explore' && G.routes && cam.fade === 0) {
    const col = {battle: '232,179,106', elite: '255,90,74', event: '111,211,224', choice: '180,140,255', shop: '240,195,90', boss: '255,204,51'};   // 和路線按鈕同一張色表
    const pos = {l: 0.12, f: 0.5, r: 0.88}, a = 0.22 + 0.08 * Math.sin(performance.now() / 400);
    for (const d of ['l', 'f', 'r']) {
      const t = G.routes[d]; if (!t) continue;
      const gx = W * pos[d], gr = d === 'f' ? 26 : 34, gg = vctx.createRadialGradient(gx, horizon, 0, gx, horizon, gr);
      gg.addColorStop(0, `rgba(${col[t]},${a})`); gg.addColorStop(1, `rgba(${col[t]},0)`);
      vctx.fillStyle = gg; vctx.fillRect(gx - gr, horizon - gr, gr * 2, gr * 2);
    }
  }
  // 第一人稱武器（握在右下角）：揮擊分 4 格（舉起、揮下、收勢、回位），高階武器有稀有度光暈
  if (G) {
    const [x, y] = DATA.atlas['wstrip:' + G.weapon.cls];
    const wk = G.weapon.cls + G.weapon.tier + (G.weapon.myth ? 'm' : '');
    if (scene.lastWpn && scene.lastWpn !== wk && (G.weapon.tier >= 13 || G.weapon.myth)) scene.inspect = 1;
    scene.lastWpn = wk;
    // 揮擊用毫秒算：舉起 0–30、揮下 30–70（35 是命中那一格）、收勢 70–150、回位 150–220
    const e = scene.clock - scene.wpnT0, s = 2.4, sz = 32 * s;
    const ph = e < 30 ? 0 : e < 70 ? 1 : e < 150 ? 2 : e < 220 ? 3 : 4;
    const ang = [-0.35, 0.55, 0.85, 0.3, 0][ph];
    let sx = W - 70 + Math.cos(cam.bob) * 3 - (ph === 1 || ph === 2 ? 26 : 0), sy = H - 62 + Math.abs(Math.sin(cam.bob)) * 4 - (ph === 0 ? 10 : 0);
    // 爆擊：揮下時留一道殘影
    if (ph === 1 && scene.clock < scene.ghostUntil) {
      const [gx0, gy0] = DATA.atlas['wstrip:' + G.weapon.cls];
      vctx.save(); vctx.globalAlpha = 0.35; vctx.translate(Math.round(W - 70) + sz * 0.15, Math.round(H - 72) + sz * 0.85); vctx.rotate(-0.35);
      vctx.drawImage(ATLAS, gx0 + (G.weapon.tier - 1) * 32, gy0, 32, 32, -sz * 0.15, -sz * 0.85, sz, sz); vctx.restore();
    }
    let rot = ang;
    if (scene.inspect > 0) {   // 換上高階武器時舉到畫面中間端詳一下
      const t = scene.inspect, lift = Math.sin(Math.min(1, (1 - t) * 3) * Math.PI / 2) * (t > 0.2 ? 1 : t / 0.2);
      sx += (W / 2 - sz / 2 - sx) * lift; sy += (H / 2 - sz / 2 - sy) * lift; rot = -0.6 * lift + Math.sin(performance.now() / 300) * 0.08 * lift;
    }
    const tier = G.weapon.tier, glow = (tier >= 20 || G.weapon.myth) ? '#ffcc33' : tier >= 13 ? '#b070ff' : tier >= 7 ? '#5fa8ff' : null;
    vctx.save();
    vctx.translate(Math.round(sx) + sz * 0.15, Math.round(sy) + sz * 0.85); vctx.rotate(rot);
    if (glow) { vctx.shadowColor = glow; vctx.shadowBlur = 8 + 4 * Math.sin(performance.now() / 350); }
    vctx.drawImage(ATLAS, x + (tier - 1) * 32, y, 32, 32, -sz * 0.15, -sz * 0.85, sz, sz);
    vctx.restore();
  }
  // 久戰：超過 12 回合，畫面邊緣泛紅並越來越明顯
  if (B && B.P && B.P.turns > 12 && !B.over) {
    const k = Math.min(1, (B.P.turns - 12) / 8) * (0.7 + 0.3 * Math.sin(performance.now() / 300));
    const g = vctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(200,20,20,0)'); g.addColorStop(1, `rgba(200,20,20,${0.45 * k})`);
    vctx.fillStyle = g; vctx.fillRect(0, 0, W, H);
    if (B.P.turns === 13) hintOnce('fatigue', '戰鬥拖太久了，雙方的攻擊都會越來越痛');
  }
  if (cam.fade > 0) { vctx.fillStyle = `rgba(6,5,10,${cam.fade})`; vctx.fillRect(0, 0, W, H); }
}
function loop() {
  try { renderView(); comboTag(); } catch (e) { if (!loop.warned) { loop.warned = true; console.error(e); } }
  decay(); requestAnimationFrame(loop);
}
// 依實際經過的時間衰減（不同手機的更新率一樣快）；打擊停頓時怪物、武器、粒子都定格
let _lastT = 0;
function decay() {
  const now = performance.now(), raw = _lastT ? now - _lastT : 16.667; _lastT = now;
  const frozen = now < scene.freezeUntil;
  const ms = frozen ? 0 : Math.min(50, raw), dt = ms / 16.667;
  scene.clock += ms;
  const dn = (k, v) => { scene[k] = Math.max(0, (scene[k] || 0) - v * dt); };
  dn('monFlash', 0.12); dn('squash', 0.14); dn('knock', 0.1); dn('lunge', 0.12); dn('recoil', 0.11);
  dn('playerHit', 0.06); dn('special', 0.05); dn('breakFx', 0.03); dn('inspect', 0.012);
  if (ms) {
    scene.parts = scene.parts.filter(q => (q.life -= ms) > 0);
    for (const q of scene.parts) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.g || 0) * dt; q.vx *= q.drag || 1; }
    if (scene.blocks) for (const q of scene.blocks) { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += q.g * dt; }
  }
}
function monTintCanvas(src, w, h, col) {
  if (!monTintCanvas.c) monTintCanvas.c = document.createElement('canvas');
  const c = monTintCanvas.c; if (c.width < w) c.width = w; if (c.height < h) c.height = h;
  const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'source-over'; x.drawImage(src, 0, 0, w, h, 0, 0, w, h);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'source-over';
  return c;
}
// 火花、碎片、刀光、十字星、怪物碎裂
function drawHitFx(W, H) {
  vctx.save();
  const t = scene.clock;
  if (scene.slash && t < scene.slash.until) {
    const {cx, cy, r} = scene.slash, k = 1 - (scene.slash.until - t) / 90;
    vctx.globalAlpha = 1 - k; vctx.strokeStyle = '#fff'; vctx.lineWidth = 2; vctx.beginPath();
    vctx.moveTo(cx - r, cy - r * 0.8); vctx.lineTo(cx + r, cy + r * 0.8); vctx.stroke();
  }
  if (scene.star && t < scene.star.until) {
    const {cx, cy} = scene.star, k = (scene.star.until - t) / 120, L = 10 + 8 * (1 - k);
    vctx.globalAlpha = k; vctx.fillStyle = '#fff35c';
    vctx.fillRect(Math.round(cx - L), Math.round(cy) - 1, Math.round(L * 2), 2); vctx.fillRect(Math.round(cx) - 1, Math.round(cy - L), 2, Math.round(L * 2));
    vctx.fillStyle = '#fff'; vctx.fillRect(Math.round(cx) - 2, Math.round(cy) - 2, 4, 4);
  }
  for (const q of scene.parts) {
    vctx.globalAlpha = Math.min(1, q.life / (q.fade || 200)); vctx.fillStyle = q.col;
    vctx.fillRect(Math.round(q.x), Math.round(q.y), q.sz || 2, q.sz || 2);
  }
  if (scene.blocks && _snap && scene.dying) {
    const k = Math.min(1, (t - scene.dying.t0) / scene.dying.dur);
    vctx.globalAlpha = 1 - k;
    for (const q of scene.blocks) vctx.drawImage(scene.dying.snap, q.sx, q.sy, 4, 4, Math.round(q.x), Math.round(q.y), 4, 4);
    if (k >= 1) { scene.blocks = null; scene.dying = null; }
  }
  vctx.restore();
}
function spark(n, col, o = {}) {
  const b = scene.monPx; if (!b) return;
  const cx = o.cx != null ? o.cx : b.ox + b.ow / 2, cy = o.cy != null ? o.cy : b.oy + b.oh * 0.45;
  for (let i = 0; i < n; i++) {
    const a = o.down ? Math.PI * (0.15 + 0.7 * Math.random()) : Math.random() * Math.PI * 2, v = (o.v || 2.4) * (0.6 + Math.random() * 0.7);
    scene.parts.push({x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.down ? 0 : 0.6), g: o.g != null ? o.g : 0.12, drag: 0.94,
      life: o.life || 260 + Math.random() * 140, fade: o.fade || 200, col, sz: o.sz || 2});
  }
}
function tween(ms, fn) {
  if (window.__fast) { fn(1); return Promise.resolve(); }
  return new Promise(res => {
    const t0 = performance.now();
    const f = now => { const t = Math.min(1, (now - t0) / ms); fn(t); if (t < 1) requestAnimationFrame(f); else res(); };
    requestAnimationFrame(f);
  });
}
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
async function animateMove(dir) {
  AU.sfx('step', {mat: regionIdx(G.floor) % 6});
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const {x: x0, y: y0, a: a0} = CAM0;
  if (dir === 'f') {
    // 穿過路口繼續往前走
    await tween(reduce ? 120 : 360, t => { cam.y = y0 - ease(t) * 3.2; cam.bob = t * Math.PI * 2; });
  } else {
    // 走到路口中央、轉身、走進岔路（整段約 0.6 秒）
    await tween(reduce ? 80 : 120, t => { cam.y = y0 - ease(t) * 2.0; cam.bob = t * Math.PI; });
    const sgn = dir === 'l' ? -1 : 1;
    await tween(reduce ? 80 : 160, t => { cam.a = a0 + sgn * ease(t) * Math.PI / 2; });
    await tween(reduce ? 120 : 200, t => { cam.x = x0 + sgn * ease(t) * 1.6; cam.bob = Math.PI + t * Math.PI * 2; });
  }
  await tween(60, t => cam.fade = t);
  cam.x = x0; cam.y = y0; cam.a = a0; cam.bob = 0;
  await tween(80, t => cam.fade = 1 - t);
}

// ============ HUD ============
// ---------- 火苗（熱度）：12×16 像素，三格閃動 ----------
const HEAT_COL = [null, ['#6e2016', '#a8381a', '#d8602a'], ['#c04a1a', '#ff9428', '#ffd34a'], ['#ff9a2a', '#ffe066', '#fff8dc']];
const FLAME_SVG = {};
function flameSvg(lv) {
  if (FLAME_SVG[lv]) return FLAME_SVG[lv];
  const H = [0, 8, 12, 16][lv], Wm = [0, 3, 4.3, 5.6][lv], col = HEAT_COL[lv];
  let frames = '';
  [-0.7, 0.2, 0.9].forEach((wob, f) => {
    let r = '';
    for (let h = 0; h < H; h++) {
      const t = (h + 0.5) / H, cx = 6 + wob * t * t * 2.2;
      const hw = t < 0.3 ? Wm * (0.78 + 0.22 * t / 0.3) : Wm * Math.pow(Math.max(0, 1 - (t - 0.3) / 0.72), 0.8);
      for (let x = 0; x < 12; x++) {
        const d = Math.abs(x + 0.5 - cx); if (d > hw) continue;
        const c = d <= hw * 0.38 && t < 0.58 ? col[2] : d <= hw * 0.7 && t < 0.82 ? col[1] : col[0];
        r += `<rect x="${x}" y="${15 - h}" width="1" height="1" fill="${c}"/>`;
      }
    }
    if (lv === 3) [[2 + f % 2, -1 - f], [9 - f % 2, 1 - f * 1.5]].forEach(([x, y]) => { r += `<rect x="${x}" y="${Math.round(y)}" width="1" height="1" fill="#fff2a8"/>`; });
    frames += `<g class="fl f${f}">${r}</g>`;
  });
  return FLAME_SVG[lv] = `<svg viewBox="0 -4 12 20" width="24" height="40" shape-rendering="crispEdges">${frames}</svg>`;
}
// 熄滅：三格灰煙往上飄
function smokeSvg() {
  let frames = '';
  [[12, 2.4, 1], [9, 2.2, 0.75], [6, 1.8, 0.45]].forEach(([cy, rr, op], f) => {
    let r = '';
    for (let y = 0; y < 16; y++) for (let x = 0; x < 12; x++) { const d = Math.hypot(x + 0.5 - 6 - f * 0.5, y + 0.5 - cy); if (d <= rr) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${d < rr * 0.5 ? '#a8a2ae' : '#6e6874'}"/>`; }
    frames += `<g class="sm f${f}" opacity="${op}">${r}</g>`;
  });
  return `<svg viewBox="0 -4 12 20" width="24" height="40" shape-rendering="crispEdges">${frames}</svg>`;
}
function renderHeat(force) {
  const el = $('#hud-heat'); if (!el || !G || (el.dataset.busy && !force)) return;
  const lv = G.heat || 0;
  if (!force && el.dataset.lv === String(lv)) return;
  el.dataset.lv = lv; el.innerHTML = lv ? flameSvg(lv) : '';
}
function heatFx(k) {
  const el = $('#hud-heat'); if (!el) return Promise.resolve();
  if (k === 'out') {   // 熄滅：灰煙，不閃紅、不出聲
    el.dataset.busy = 1; el.dataset.lv = 0; el.innerHTML = smokeSvg(); el.classList.add('smoke');
    setTimeout(() => { el.classList.remove('smoke'); delete el.dataset.busy; renderHeat(true); }, 500);
    hintSoon('heatout', '被大招直接打中，火苗熄了');
    return Promise.resolve();
  }
  if (k === 'up') { renderHeat(true); el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); AU.sfx('heatUp', {lv: G.heat}); return Promise.resolve(); }
  // 用掉：火苗變成一顆火星，飛進地上的掉落光團
  AU.sfx('heatUse');
  const a = el.getBoundingClientRect(), v = $('#view-wrap').getBoundingClientRect();
  el.dataset.lv = 0; el.innerHTML = '';
  if (window.__fast) return Promise.resolve();
  const s = document.createElement('i'); s.className = 'heat-spark';
  s.style.left = (a.left + 8) + 'px'; s.style.top = (a.top + 4) + 'px';
  document.body.appendChild(s);
  const dx = v.left + v.width / 2 - a.left - 8, dy = v.top + v.height * 0.62 - a.top - 4;
  s.animate([{transform: 'translate(0,0)'}, {transform: `translate(${dx * 0.5}px,${dy * 0.5 - 40}px)`}, {transform: `translate(${dx}px,${dy}px)`}], {duration: 320, easing: 'ease-in'});
  return sleep(320).then(() => s.remove());
}
// ---------- 掉落光團：白色核心＋稀有度色外圈，越稀有越大、粒子越多 ----------
async function dropGlow(d) {
  const rr = Math.max(0, ['普通', '優良', '稀有', '史詩', '傳說', '神話'].indexOf(rarityOf(d.type, d.item)));
  const myth = rr >= 5 || (d.item && d.item.myth), lv = myth ? 5 : rr;
  const pal = myth ? RARITY_COLOR['神話'] : RARITY_COLOR[rarityOf(d.type, d.item)];
  const res = d.type === 'acc' && typeof resPartner === 'function' && resPartner(d.item.idx);
  const mid = '#' + [1, 3, 5].map(i => Math.round((parseInt(pal.substr(i, 2), 16) + 255) / 2).toString(16).padStart(2, '0')).join('');
  if (lv >= 3) { AU.sfx('dropRise'); await sleep(200); }
  if (myth) { AU.sfx('mythic'); vib([80, 60, 160]); } else AU.sfx('drop', {rare: rr});
  if (window.__fast) return;
  const wrap = $('#view-wrap'), W = wrap.clientWidth, H = wrap.clientHeight;
  const c = document.createElement('canvas'); c.className = 'drop-glow';
  const S = 3, size = 56; c.width = c.height = size; c.style.width = c.style.height = size * S + 'px';
  c.style.left = (W / 2 - size * S / 2) + 'px'; c.style.top = (H * 0.62 - size * S / 2) + 'px';
  wrap.appendChild(c);
  if (myth) { wrap.classList.add('myth-glow'); const v = wrap; v.style.setProperty('--shk', '6px'); v.classList.remove('shake'); void v.offsetWidth; v.classList.add('shake'); }
  const g = c.getContext('2d'), dur = [200, 280, 360, 440, 520, 600][lv], parts = [0, 2, 4, 6, 9, 12][lv];
  const R = [5, 6, 7, 8, 9, 11][lv], ring = [2, 2, 3, 3, 4, 5][lv];
  let skip = false; const tap = () => skip = true; wrap.addEventListener('pointerdown', tap, {once: true});
  const t0 = performance.now();
  await new Promise(done => {
    const frame = now => {
      const t = Math.min(1, (now - t0) / dur);
      g.clearRect(0, 0, size, size);
      const k = t < 0.25 ? t / 0.25 : 1, cx = size / 2, cy = size / 2;
      const disc = (r, col) => { g.fillStyle = col; for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y)); g.fillRect(cx - w, cy + y, w * 2 + 1, 1); } };
      const r0 = Math.max(1, Math.round(R * k));
      if (res) disc(r0 + ring + 2, '#5fe0c8');
      disc(r0 + ring, pal); disc(r0 + Math.ceil(ring / 2), mid);   // 三層實色：稀有度色外環／淺色環／白核
      disc(Math.max(1, r0 - 1), '#ffffff');
      g.fillStyle = pal;
      for (let i = 0; i < parts; i++) { const a = i / parts * Math.PI * 2 + t * 4, rd = r0 + ring + 3 + (i % 2) * 2; g.fillRect(Math.round(cx + Math.cos(a) * rd), Math.round(cy + Math.sin(a) * rd), 1, 1); }
      if (t >= 1 || skip) { done(); return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  wrap.removeEventListener('pointerdown', tap);
  if (!skip) await sleep(120);
  c.remove(); wrap.classList.remove('myth-glow');
}

// 共鳴成立：第一次＝橫幅「共鳴：○○」＋共鳴音，記進圖鑑；之後再成立＝一下很輕的「叮」
let RES_AFTER = 0;   // 解鎖音結束的時間（共鳴音排在它之後）
function checkRes() {
  const now = resActive().map(r => r.id), was = G.resOn || [];
  const fresh = now.filter(id => !was.includes(id));
  G.resOn = now;
  if (!fresh.length) return;
  const wait = Math.max(500, RES_AFTER - Date.now());
  setTimeout(() => {
    for (const id of fresh) {
      const r = RESONANCES.find(x => x.id === id);
      if (codexAdd('res', id, 'misc:acc' + accIdx(r.a))) {
        noteHl('res', '', `發現共鳴「${r.name}」`);
        AU.sfx('resonate'); flashBanner(`<h2 class="res-h">${chainIco()} 共鳴：${r.name}</h2>`, 1600, 'res');
      } else AU.sfx('ding');
    }
  }, window.__fast ? 0 : wait);
}
function refreshHud() {
  if (!G) return;
  renderHeat();
  if (B && !B.over) AU.lowHp(B.P.hp / B.P.maxHp, true); else AU.lowHp(G.hp / maxHp(), false);
  const r = regionIdx(G.floor);
  $('#hud-floor').textContent = `地下 ${G.floor} 層`;
  $('#hud-region').innerHTML = REGIONS[r].name + (G.floor > 50 ? '・無限地城' : '') + bossDots();
  const pips = $('#hud-steps'); pips.innerHTML = '';
  for (let i = 0; i < STEPS_PER_FLOOR; i++) {
    const p = document.createElement('i');
    p.className = i < G.step ? 'done' : i === G.step ? 'now' : '';
    if (G.floor % 5 === 0 && i === STEPS_PER_FLOOR - 1) p.classList.add('boss');
    if (i === G.merchantStep) p.classList.add('shop');
    pips.appendChild(p);
  }
  const mh = maxHp();
  const hp = B && !B.over ? B.P.hp : G.hp, mhp = B && !B.over ? B.P.maxHp : mh;
  $('#hp-fill').style.width = (100 * hp / mhp) + '%';
  $('#hp-text').textContent = `${Math.round(hp)} / ${mhp}`;
  $('#hud-gold').textContent = G.gold;
  $$('.mi-equip').forEach(e => e.innerHTML = spr('wstrip:' + G.weapon.cls, 0.7, G.weapon.tier - 1));
  $$('.mi-inv').forEach(e => { if (!e.firstChild) e.innerHTML = spr('misc:potion_s', 0.7); });
  const st = [];
  if (G.phoenix) st.push(chip('不死鳥之羽', 'good', TIPS.phoenix));
  if (G.poison) st.push(chip('中毒', 'bad', TIPS.poisonWalk));
  if (G.blockHits) st.push(chip(`結界 ×${G.blockHits}`, 'good', TIPS.barrier));
  if (G.next.first) st.push(G.next.first === 'player' ? chip('下一戰先攻', 'good', TIPS.nextFirst) : chip('下一戰敵人先攻', 'bad', TIPS.nextEnemyFirst));
  if (G.next.enemyHp) st.push(chip('下一敵人生命↓', 'good', TIPS.nextEnemyHp));
  if (G.next.skill === 'cdhalf') st.push(chip('下一戰冷卻減半', 'good', TIPS.cdhalf));
  if (G.next.skill === 'cdstart') st.push(chip('下一戰技能冷卻中', 'bad', TIPS.nextCdStart));
  if (G.dropFloor > 0) st.push(chip('裝備保底', 'good', TIPS.dropGuard));
  for (const r of resActive()) st.push(chip(`共鳴：${r.name}`, 'res', `共鳴「${r.name}」：${r.text}`));
  checkRes();
  const agg = {};
  G.buffs.forEach(b => { agg[b.stat] = (agg[b.stat] || 0) + b.val; });
  for (const k in agg) if (agg[k]) st.push(chip(`${STAT_NAMES[k]}${agg[k] > 0 ? '↑' : '↓'}`, agg[k] > 0 ? 'good' : 'bad', `${STAT_NAMES[k]}${agg[k] > 0 ? '上升' : '下降'}中（事件效果）。`));
  $('#hud-status').innerHTML = st.join('');
  codexGear();
  cam.region = r;
  renderRoutes();
}

// ============ 標題、命名、選角 ============
let chosenSex = '男', carIdx = 0, playerName = '', dailyMode = null;
// 今天的日期（本機時區），每日迷宮用它決定亂數
function todayStr() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }
// 名字存在本機：第一次才問；轉盤停在上次玩的職業
function toClass() {
  let n = '', last = null;
  try { n = localStorage.getItem('em-name') || ''; last = JSON.parse(localStorage.getItem('em-last') || 'null'); } catch (e) {}
  if (last && (last.sex === '男' || last.sex === '女')) { chosenSex = last.sex; carIdx = Math.max(0, Math.min(4, last.idx | 0)); }
  if (!n) { show('scr-name'); $('#name-input').focus(); return; }
  playerName = n; show('scr-class'); renderCarousel();
}
function initTitle() {
  const row = $('#title-heroes');
  row.innerHTML = CLASSES.map(c => spr('hero:' + c, 1)).join('');
  // 有進行中的局：點畫面任何地方＝繼續；開新局要先確認
  $('#scr-title').onclick = () => { if (!$('#modal').hidden) return; if (readRun()) { continueRun(); return; } dailyMode = null; toClass(); };
  const askDrop = async () => { const R = readRun(); if (!R) return true;
    return !!await modal(`<div class="banner"><h3>開新局？</h3><p>進行中的那局（地下 ${R.G.floor} 層）會消失，要開新局嗎？</p></div>`, [['開新局', 1, 'primary'], ['取消', 0]], 'center', {cancel: 0}); };
  const newRun = async daily => { if (!await askDrop()) return; dailyMode = daily; toClass(); };
  $('#title-continue').onclick = e => { e.stopPropagation(); continueRun(); };
  $('#title-new').onclick = e => { e.stopPropagation(); newRun(null); };
  $('#title-daily').onclick = e => { e.stopPropagation(); newRun(todayStr()); };
  $('#title-codex').onclick = e => { e.stopPropagation(); openCodex(); };
  $('#scr-title').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') $('#scr-title').click(); };
  $('#name-form').onsubmit = e => {
    e.preventDefault();
    const v = $('#name-input').value.trim();
    if (!v) { $('#name-err').hidden = false; return; }
    playerName = v.slice(0, 10); try { localStorage.setItem('em-name', playerName); } catch (e) {}
    show('scr-class'); renderCarousel();
  };
  $('#car-rename').onclick = () => { $('#name-input').value = playerName; show('scr-name'); $('#name-input').focus(); };
  $$('.sex-tab').forEach(b => b.onclick = () => { chosenSex = b.dataset.sex; carIdx = 0; renderCarousel(); });
  $('#car-prev').onclick = () => { carIdx = (carIdx + 4) % 5; renderCarousel(-1); };
  $('#car-next').onclick = () => { carIdx = (carIdx + 1) % 5; renderCarousel(1); };
  $('#car-go').onclick = () => startRun(classesOf(chosenSex)[carIdx].id, dailyMode);
  swipe($('#car-stage'), d => { if (d === 'l') $('#car-next').click(); if (d === 'r') $('#car-prev').click(); });
  $('#title-load').hidden = !hasAnySave();
  $('#title-load').onclick = async e => { e.stopPropagation(); if (await askDrop()) doLoad(true); };
  renderTitleBest(); renderTitleRun();
}
function renderTitleRun() {
  const R = readRun();
  $('#title-continue').hidden = !R; $('#title-new').hidden = !R; $('.title-tap').hidden = !!R;
  $('#scr-title').setAttribute('aria-label', R ? '點擊繼續' : '點擊開始');
  if (R) $('#title-continue').innerHTML = `${spr('hero:' + R.G.cls, 0.7)}<span>繼續・${R.G.daily ? `每日迷宮・地下 ${R.G.floor} 層` : `地下 ${R.G.floor} 層・${CHAR[R.G.cls].class_name}`}</span>`;
}
function renderTitleBest() {
  const best = readBest('em-best'), d = readBest('em-daily');
  const lines = [];
  if (best) lines.push(`最佳紀錄：${esc(best.name)}（${esc(best.cls)}）地下 ${best.floor} 層`);
  if (d && d.date === todayStr()) lines.push(`今日迷宮：地下 ${d.floor} 層`);
  $('#title-best').innerHTML = lines.join('<br>');
}
// 選職業卡不放數字：數值改成 1～5 格（跟所有職業比），被動用白話
function statPips(k, v) {
  const all = DATA.characters.map(c => c.base_stats[k]), lo = Math.min(...all), hi = Math.max(...all);
  return hi === lo ? 3 : 1 + Math.round((v - lo) / (hi - lo) * 4);
}
const PASSIVE_BRIEF = {
  swordsman: '生命還多的時候，攻擊和防禦都會變強。',
  knight: '受到的傷害比較少；每被打中一次就蓄一層反擊，下一擊更痛。',
  rogue: '閃開攻擊後，下一次行動來得更快。',
  wizard: '攻擊能穿過敵人一部分防禦，但自己比較脆。',
  berserker: '生命越少，打得越痛。',
  fencer: '爆擊時有機會再補刺一下。',
  cleric: '回復藥水補得更多。',
  witch: '每次攻擊都會吸回一點生命。',
  ranger: '攻擊不會被閃開。',
  monk: '普通攻擊有機會多打一拳。',
};
function classesOf(sex) { return DATA.characters.filter(c => c.sex === sex); }
function renderCarousel(dir = 0) {
  $$('.sex-tab').forEach(b => b.setAttribute('aria-pressed', b.dataset.sex === chosenSex));
  const list = classesOf(chosenSex), c = list[carIdx];
  const stage = $('#car-stage');
  stage.innerHTML = list.map((x, i) => {
    const off = ((i - carIdx + 7) % 5) - 2;
    return `<div class="car-item off${off}">${spr('hero:' + x.id, off === 0 ? 3 : 1.6)}</div>`;
  }).join('');
  const sk = SKILLS[c.id];
  const b = c.base_stats;
  $('#car-info').innerHTML = `
    <h2>${c.class_name}<small>${c.hero}</small></h2>
    <p class="desc">${c.desc}</p>
    <dl class="stats">${['hp', 'atk', 'def', 'spd', 'crit', 'eva'].map(k => `<div><dt>${STAT_NAMES[k]}</dt><dd class="pips" aria-label="${statPips(k, b[k])} / 5">${'<i class="on"></i>'.repeat(statPips(k, b[k]))}${'<i></i>'.repeat(5 - statPips(k, b[k]))}</dd></div>`).join('')}</dl>
    <p class="passive"><b>被動・${c.passive.name}</b>${PASSIVE_BRIEF[c.id] || c.passive.effect}</p>
    <ul class="skills">${sk.map((s, i) => `<li><b>${s.name}</b><span>${i === 0 ? '開局就有' : i === 1 ? '冒險途中解鎖' : '走得更深才解鎖'}</span></li>`).join('')}</ul>
    <p class="wtype">武器：${c.weapon_type}</p>`;
  $('#car-rename').textContent = `冒險者：${playerName}　改名`;
}

// ============ 一局 ============
async function startRun(cls, daily) {
  try { localStorage.setItem('em-last', JSON.stringify({sex: chosenSex, idx: carIdx})); } catch (e) {}
  clearRun();
  newGame(playerName, cls, daily);
  G.merchantStep = -1;
  show('scr-game');
  setMode('explore');
  refreshHud();
  busy = true;
  try {
    // 開場說明只在第一次遊玩顯示
    let first = true; try { first = !localStorage.getItem('em-played'); localStorage.setItem('em-played', '1'); } catch (e) {}
    if (first) await modal(`<div class="banner">${spr('hero:' + cls, 2)}<h2>${REGIONS[regionIdx(1)].name}</h2><p>${esc(G.name)}踏進了無盡迷宮。每一步只能選左、前、右。</p><p class="hint">手機：在畫面上往上、左、右滑動。電腦：方向鍵或 W、A、D。</p></div>`, [['出發', 1, 'primary']], 'center');
    // 開局飾品三選一：從本職 5 個流派中隨機抽 3 個
    // 只抽開局就能發揮主要效果的；不夠 3 件才補，卡片上寫明第幾層才有效果
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const ready = shuffle(ownAccPool().filter(i => !accNeed(i))), later = shuffle(ownAccPool().filter(i => accNeed(i)));
    const opts = [...ready, ...later].slice(0, 3).map(idx => ({idx, roll: rollRoll()}));
    const v = await pickModal(`<div class="cmp"><h3>選一件飾品出發</h3><p class="desc small">決定這一局的流派</p>
      <div class="pick-list">${opts.map((o, k) => pickCard(k, 'acc', o)).join('')}</div></div>`, '出發');
    withMaxHpChange(() => { G.acc = opts[v]; });
    G.hp = maxHp();
    writeRun(null);
  } finally { busy = false; }
  refreshHud();
  hintOnce('route', '三條路各寫著會遇到什麼，滑動或點按鈕選一條');
}
// 視窗裡的第一次提示：寫在視窗標題下方一行，留到視窗關掉；一個視窗最多一行
function hintSeen(key) { try { return !!JSON.parse(localStorage.getItem('em-hints') || '{}')[key]; } catch (e) { return true; } }
function modalHint(key, text) {
  if (hintSeen(key)) return '';
  let seen = {}; try { seen = JSON.parse(localStorage.getItem('em-hints') || '{}'); } catch (e) {}
  seen[key] = 1; try { localStorage.setItem('em-hints', JSON.stringify(seen)); } catch (e) {}
  return `<p class="mhint"><i>！</i>${text}</p>`;
}
// 情境教學：每種提示一輩子只出現一次。排成一條佇列，不互相蓋；先出重要的；
// 停滿約 3.5 秒、而且玩家又做了一個動作才算看過；有視窗時暫停；出現時一聲輕「叮」
const HINT_PRI = {charge: 5, perfect: 5, skill: 4, weak: 3, crit: 2, combobreak: 1};
const hintQ = [];
let hintCur = null, hintActed = false;
function hintMark(key) { let seen = {}; try { seen = JSON.parse(localStorage.getItem('em-hints') || '{}'); } catch (e) {} seen[key] = 1; try { localStorage.setItem('em-hints', JSON.stringify(seen)); } catch (e) {} }
function hintOnce(key, text) {
  if (hintSeen(key) || (hintCur && hintCur.key === key) || hintQ.some(q => q.key === key)) return;
  if (window.__fast) { hintMark(key); return; }
  hintQ.push({key, text, pri: HINT_PRI[key] || 3, mode: ($('#scr-game') || {dataset: {}}).dataset.mode});   // 只在同一個畫面（探索或戰鬥）出現
  hintQ.sort((x, y) => y.pri - x.pri);
  hintPump();
}
function hintPump() {
  const h = $('#hint-line'); if (!h) return;
  const mode = ($('#scr-game') || {dataset: {}}).dataset.mode, qi = hintQ.findIndex(q => !q.mode || q.mode === mode);
  if (!hintCur && qi >= 0 && $('#modal').hidden && !scene.dying) {   // 擊殺演出播完才出提示
    hintCur = hintQ.splice(qi, 1)[0]; hintCur.shown = 0; hintActed = false;
    h.textContent = hintCur.text; h.hidden = false; AU.sfx('ding');
  }
  if (!hintOnce.timer && (hintCur || hintQ.length)) hintOnce.timer = setInterval(hintTick, 250);
}
function hintTick() {
  const h = $('#hint-line');
  if (!hintCur) { const mode = ($('#scr-game') || {dataset: {}}).dataset.mode; if (hintQ.some(q => !q.mode || q.mode === mode)) hintPump(); else { clearInterval(hintOnce.timer); hintOnce.timer = null; } return; }
  const paused = !$('#modal').hidden || $('#scr-game').hidden;
  h.hidden = paused;
  if (paused) return;
  hintCur.shown += 250;
  if ((hintCur.shown >= 3500 && hintActed) || hintCur.shown >= 12000) { hintMark(hintCur.key); hintCur = null; h.hidden = true; hintPump(); }
}
// 換畫面時：還沒停滿的提示放回佇列，下次再出
function hintReset() {
  if (hintCur && hintCur.shown < 3500) { hintQ.unshift(hintCur); hintQ.sort((x, y) => y.pri - x.pri); }
  else if (hintCur) hintMark(hintCur.key);
  hintCur = null; const h = $('#hint-line'); if (h) h.hidden = true;
}

let busy = false;
function setMode(m) {
  const prevMode = $('#scr-game').dataset.mode;
  if (prevMode !== m) hintReset();
  if (m !== 'battle') $('#log').textContent = '';   // 離開戰鬥就清掉戰鬥訊息
  if (m === 'explore' && !(B && B.result === 'lose')) exploreMusic();
  $('#ctrl-explore').hidden = m !== 'explore';
  $('#ctrl-battle').hidden = m !== 'battle';
  $('#battle-top').hidden = m !== 'battle';
  $('#scr-game').dataset.mode = m;
  if (prevMode !== m) hintPump();
  if (m !== 'battle') $('#bt-intent').hidden = true;
  if (G) renderRoutes();
  requestAnimationFrame(fitView);
}

async function go(dir) {
  if (busy || !G || !$('#modal').hidden || $('#scr-game').hidden) return;
  hintActed = true;
  const rt = ensureRoutes();
  if (!rt[dir]) { toast('頭目就在前方，只能直走'); return; }
  busy = true; renderRoutes();
  try {
    writeRun({step: dir});   // 中斷自動存：記下這一步走哪條路（G 還是走之前的樣子）
    scene.ev = null; scene.mon = null;
    reseed(rt.seed[dir]);
    G.steps = (G.steps || 0) + 1;
    await animateMove(dir);
    await encounter(rt[dir], rt.loot[dir]);
    if (G && G.hp > 0) await afterStep();
    if (G && G.hp > 0) writeRun(null);
  } finally { busy = false; refreshHud(); }
}

// ---------- 路線預告：每一步事先決定三條路各會遇到什麼 ----------
// battle 戰鬥、elite 精英、event 隨機事件、choice 抉擇事件、shop 暗商、boss 頭目
const ROUTE_INFO = {
  battle: {name: '戰鬥', tip: '戰鬥：會遇到一般怪物。戰鬥是裝備與金幣的主要來源。'},
  elite:  {name: '精英', tip: '精英戰鬥：比一般怪物強得多，但掉落更好。'},
  event:  {name: '事件', tip: '隨機事件：可能是好事，也可能是壞事，走過去才知道。'},
  choice: {name: '抉擇', tip: '抉擇事件：會給你三個選項，選完才揭曉結果。'},
  shop:   {name: '暗商', tip: '暗商：可以買賣道具與裝備。這一層只有這條路會遇到。'},
  boss:   {name: '頭目', tip: '頭目：這一層的守關者，只能直走面對。'},
};
function rollRouteType() {
  if (chance(0.5)) return G.floor > 1 && chance(0.1) ? 'elite' : 'battle';   // 第 1 層沒有精英
  return chance(0.5) ? 'event' : 'choice';
}
const isBattleRoute = t => t === 'battle' || t === 'elite';
// 選路時就決定三條路的內容、戰利品種類和結果的亂數種子（存檔一起保存，讀檔結果一樣）
function ensureRoutes() {
  const key = `${G.floor}-${G.step}`;
  if (G.routes && G.routes.key === key) return G.routes;
  reseed(hashSeed(G.runSeed, G.floor, G.step, 'route'));
  const D = ['l', 'f', 'r'];
  const rt = {key, loot: {}, seed: {}};
  if (G.floor % 5 === 0 && G.step === STEPS_PER_FLOOR - 1) { rt.f = 'boss'; rt.loot.f = 'boss'; }
  else if (G.floor === 1 && G.step === 0) {   // 每局第一步：戰鬥、事件、抉擇各一條，位置隨機
    const ts = ['battle', 'event', 'choice'];
    for (const d of D) rt[d] = ts.splice(Math.floor(rnd() * ts.length), 1)[0];
    for (const d of D) if (isBattleRoute(rt[d])) rt.loot[d] = G.firstWpn ? rollLoot('normal') : 'first';
  }
  else {
    for (const d of D) rt[d] = rollRouteType();
    // 同一次選路，事件與抉擇路線合計最多 2 條
    if (D.every(d => !isBattleRoute(rt[d]))) rt[pick(D)] = 'battle';
    if (G.step === G.merchantStep) {   // 暗商只在其中一條路
      const ds = D.filter(d => !isBattleRoute(rt[d]) || D.filter(x => isBattleRoute(rt[x])).length > 1);
      rt[pick(ds.length ? ds : D)] = 'shop';
    }
    for (const d of D) if (isBattleRoute(rt[d])) rt.loot[d] = rt[d] === 'battle' && !G.firstWpn ? 'first' : rollLoot(rt[d] === 'elite' ? 'elite' : 'normal');
  }
  for (const d of D) if (rt[d]) rt.seed[d] = (rnd() * 4294967296) >>> 0;
  G.routes = rt; return rt;
}
async function encounter(type, loot) {
  if (type === 'boss') { await doBattle('boss', 'boss'); return; }
  if (type === 'shop') { await merchant(); return; }
  if (type === 'battle' || type === 'elite') { await doBattle(type === 'elite' ? 'elite' : 'normal', loot); return; }
  if (type === 'event') await randomEvent(); else await choiceEvent();
}
// 小地圖圖標（像素風 SVG）
function routeIcon(t) {
  const P = {
    battle: '<path d="M3 3l10 10M13 3L3 13M2 11l3 3M11 14l3-3" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="square"/>',
    elite: '<path d="M3 3l10 10M13 3L3 13M2 11l3 3M11 14l3-3" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="square"/>',
    event: '<path d="M5 5a3 3 0 1 1 4 2.8c-.8.4-1 .9-1 1.7V11" stroke="currentColor" stroke-width="1.9" fill="none"/><rect x="7" y="12.4" width="2" height="2" fill="currentColor"/>',
    choice: '<path d="M8 1.5L14.5 8 8 14.5 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 5.2L10.8 8 8 10.8 5.2 8z" fill="currentColor"/>',
    shop: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 4.5v7M6 6.2h3.2a1.2 1.2 0 0 1 0 2.4H6.8a1.2 1.2 0 0 0 0 2.4H10" stroke="currentColor" stroke-width="1.4" fill="none"/>',
    boss: '<path d="M3 7a5 5 0 0 1 10 0v3h-2v3H5v-3H3z" fill="currentColor"/><rect x="5" y="7" width="2" height="2" fill="#120e17"/><rect x="9" y="7" width="2" height="2" fill="#120e17"/>',
  };
  return `<svg viewBox="0 0 16 16" aria-hidden="true">${P[t]}</svg>`;
}
// 戰利品種類的小圖示（戰鬥路線預告）
const LOOT_INFO = {weapon: '武器', armor: '防具', acc: '飾品', item: '道具', none: '金幣', boss: '本職武器或飾品', first: '本職武器'};
function lootIcon(t) {
  const P = {
    weapon: '<path d="M12.5 2.5L6 9l1 1 6.5-6.5V2.5zM4 9.5l2.5 2.5M3 13l2-2M2.5 10.5l3 3" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="square"/>',
    armor: '<path d="M8 2l5 2v4c0 3-2.2 5-5 6-2.8-1-5-3-5-6V4z" fill="none" stroke="currentColor" stroke-width="1.6"/>',
    acc: '<circle cx="8" cy="9.5" r="4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M6 3.5h4L8 5.5z" fill="currentColor"/>',
    item: '<path d="M6 2h4v3l2.5 3.5V14h-9V8.5L6 5z" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="5" y="9" width="6" height="3.5" fill="currentColor"/>',
    none: '<circle cx="8" cy="8" r="6" fill="#e8b830" stroke="#7a5410" stroke-width="1.4"/><circle cx="8" cy="8" r="3.4" fill="none" stroke="#a87818" stroke-width="1"/><rect x="5" y="4.6" width="2" height="2" fill="#fff3b8"/>',
    boss: '<path d="M2 12l1.5-7 3 3L8 3l1.5 5 3-3L14 12z" fill="currentColor"/>',
  };
  if (t === 'first') t = 'weapon';
  return `<svg viewBox="0 0 16 16" aria-hidden="true">${P[t] || ''}</svg>`;
}
// 三個方向按鈕直接寫路線類型（文字＋圖示），角落小箭頭標方向；戰鬥路線另外標戰利品
function renderRoutes() {
  const show = G && !B && $('#scr-game').dataset.mode === 'explore' && !busy;
  if (!show) return;
  const rt = ensureRoutes();
  const dname = {l: '左', f: '前', r: '右'};
  for (const d of ['l', 'f', 'r']) {
    const b = $('#btn-' + d), t = rt[d];
    b.classList.toggle('blocked', !t);
    b.className = 'dir' + (t ? ' rt-' + t : ' blocked');
    const loot = rt.loot[d];
    b.innerHTML = `<i class="arrow ${d}"></i>${t ? `<i class="dir-ico">${routeIcon(t)}</i><span class="dir-name">${ROUTE_INFO[t].name}</span>` : '<span class="dir-name">—</span>'}${loot ? `<i class="dir-loot" title="${LOOT_INFO[loot]}">${lootIcon(loot)}${G.heat >= 3 && loot !== 'none' && loot !== 'item' && loot !== 'first' ? '<b class="loot-heat" aria-hidden="true"></b>' : ''}</i>` : ''}`;
    b.setAttribute('aria-label', `${dname[d]}：${t ? ROUTE_INFO[t].name + (loot ? '，戰利品：' + LOOT_INFO[loot] : '') : '不能走'}`);
    b.dataset.tip = t ? ROUTE_INFO[t].tip + (loot && loot !== 'boss' ? `戰利品：${LOOT_INFO[loot]}。` : '') : '頭目就在前方，只能直走。';
  }
  if (['l', 'f', 'r'].some(d => rt[d] === 'elite')) hintSoon('elite', '精英比較強，但打贏一定掉裝備，而且比較好');
}
// 選路畫面的第一次提示：同一步最多一句，已有就延到下一步
function hintSoon(key, text) { hintOnce(key, text); }

async function afterStep() {
  G.step++;
  if (G.poison) {
    const v = Math.max(1, Math.round(maxHp() * G.poison.pct));
    G.hp = Math.max(1, G.hp - v); toast(`毒素發作，失去 ${v} 生命`);
    if (G.poison.left !== 'long') { G.poison.left--; if (G.poison.left <= 0) G.poison = null; }
  }
  tickStepBuffs();
  if (G.step >= STEPS_PER_FLOOR) await floorClear();
  refreshHud();
}

// ---------- 每段結束時的鉤子：頭目距離、下一個頭目預告 ----------
// 第 f 層以後（含）的下一個頭目；古堡以後隨機，回傳 null
function nextBoss(f) {
  const bf = Math.ceil(f / 5) * 5, r = regionIdx(bf);
  if (r === 5) return null;
  const bosses = MONS.filter(m => m.region === REGIONS[r].name && m.rank === '頭目');
  return bosses[(bf - 1) % 10 < 5 ? 0 : 1] || null;
}
const SKULL = on => `<svg class="skull${on ? ' on' : ''}" viewBox="0 0 8 8" width="8" height="8" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M2 0h4v1H2zM1 1h6v1H1zM0 2h8v3H0zM1 5h6v1H1zM2 6h1v2H2zM5 6h1v2H5zM3 7h2v1H3z"/><path fill="#140c18" d="M1 3h2v1H1zM5 3h2v1H5zM3 5h2v1H3z"/></svg>`;
function bossDots() {
  const pos = (G.floor - 1) % 5, boss = G.floor % 5 === 0, lit = boss ? 4 : pos + 1;
  return `<span class="bdots" aria-label="${boss ? '頭目就在這一層' : `離頭目還有 ${5 - G.floor % 5} 層`}">${[0, 1, 2, 3].map(i => `<i class="${i < lit ? 'on' : ''}"></i>`).join('')}${SKULL(boss)}</span>`;
}
// 預告樣式：遇過＝原圖壓暗＋名字；沒遇過＝剪影＋「？？？」；古堡以後＝「？」
function monPreview(m, px, named = true) {
  if (!m) return `<span class="mpv"><b class="bq" style="width:${px}px;height:${px}px">？</b>${named ? '<small>？</small>' : ''}</span>`;
  const k = 'mon:' + m.name, seen = codexHas('mon', m.name);
  return `<span class="mpv"><span class="mpv-s">${preview(seen, k, fitScale(k, px))}</span>${named ? `<small>${seen ? m.name : '？？？'}</small>` : ''}</span>`;
}
async function floorClear() {
  const passed = G.floor;
  clearBuffs(b => b.dur === 'floor');
  G.floor++; G.step = 0;
  AU.sfx('stairs'); exploreMusic();
  const h = healPct(0.3);
  G.merchantStep = G.floor % 3 === 0 ? ri(0, STEPS_PER_FLOOR - 2) : -1;
  saveBest();
  const parts = [`<p>通過地下 ${passed} 層${h.healed > 0 ? `，回復 ${h.healed} 生命` : ''}。</p>`];
  const unlockAt = {[SKILL_UNLOCK[1] + 1]: 1, [SKILL_UNLOCK[2] + 1]: 2};
  if (unlockAt[G.floor] != null) {
    const sk = SKILLS[G.cls][unlockAt[G.floor]];
    parts.push(`<p class="unlock">解鎖技能：<b>${sk.name}</b><br><span>${SKILL_BRIEF[G.cls + unlockAt[G.floor]]}</span></p>`);
  }
  let pv = false;
  if ((G.floor - 1) % 10 === 0 || G.floor === 51) {
    const r = regionIdx(G.floor);
    parts.push(`<p class="region">進入新地區：<b>${REGIONS[r].name}</b>${G.floor === 51 ? '<br><span>無限地城開始了，怪物會越來越強。</span>' : ''}</p>`);
    const mons = MONS.filter(m => m.region === REGIONS[r].name && m.rank === '基本').slice(0, 3);
    parts.push(`<div class="bn-row">${mons.map(m => monPreview(m, 40, false)).join('')}<span class="bn-boss">${monPreview(nextBoss(G.floor), 48)}</span></div>`);
    pv = true;
  } else if (passed % 5 === 0) {
    parts.push(`<div class="bn-next"><span>下一個頭目</span>${monPreview(nextBoss(G.floor), 48)}</div>`);
    pv = true;
  }
  if (G.merchantStep >= 0) parts.push('<p class="hint">這一層會遇到暗商</p>');
  refreshHud();
  await flashBanner(`<h2>地下 ${G.floor} 層</h2>${parts.join('')}`, unlockAt[G.floor] != null || pv ? 2400 : 1500, unlockAt[G.floor] != null ? 'unlock' : '');
}

// 最佳紀錄：總紀錄 em-best，另外每個職業各記一份 em-best-cls；回傳這次是否破紀錄
function readBest(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
function saveBest() {
  const rec = {name: G.name, cls: CHAR[G.cls].class_name, floor: G.floor};
  const all = readBest('em-best'), mine = readBest('em-best-' + G.cls);
  const res = {newAll: !all || G.floor > all.floor, newCls: !mine || G.floor > mine.floor, clsBest: mine};
  try {
    if (res.newAll) localStorage.setItem('em-best', JSON.stringify(rec));
    if (res.newCls) localStorage.setItem('em-best-' + G.cls, JSON.stringify(rec));
    if (G.daily) { const d = readBest('em-daily'); if (!d || d.date !== G.daily || G.floor > d.floor) localStorage.setItem('em-daily', JSON.stringify({...rec, date: G.daily})); }
  } catch (e) {}
  return res;
}

// ---------- 事件 ----------
// 事件分級：好事、壞事用籤詩的吉凶，選擇型事件用風險程度
const GOOD_TIER = ['小吉', '中吉', '大吉', '天選'], BAD_TIER = ['小凶', '中凶', '大凶', '天譴'], CHOICE_TIER = ['', '可疑', '危險', '命運'];
function fxPreviewIcon(good) { return good ? 'misc:ev_good' : 'misc:ev_bad'; }
// 事件圖示依效果分 12 類：回復、金幣、武器升階、武器降階、中毒、陷阱、引發戰鬥、增益、減益、道具、傳送、命運
// 回傳 {key, tone}；tone 'down' 會把圖示染暗，表示壞的一面
function evIcon(fx, good, tier) {
  const ks = fx.map(e => e[0]), has = k => ks.includes(k), f0 = k => fx.find(e => e[0] === k);
  const tone = good ? '' : 'down';
  if (tier >= 3 || has('phoenix') || has('sethp1')) return {key: good ? 'misc:phoenix' : 'misc:sp_lucky', tone};
  if (has('weapon')) return f0('weapon')[1] > 0 ? {key: 'misc:sp_ench_slash', tone: ''} : {key: 'misc:sp_ench_slash', tone: 'down'};
  if (has('battle')) { const r = REGIONS[regionIdx(G.floor)].name, m = MONS.find(x => x.region === r && x.rank !== '頭目'); return {key: m ? 'mon:' + m.name : 'misc:ev_bad', tone: ''}; }
  if (has('progress')) return {key: 'misc:sp_teleport', tone: f0('progress')[1] > 0 ? '' : 'down'};
  if (has('poison')) return {key: 'misc:sp_ench_dot', tone: ''};
  if (has('heal') || has('cleanse')) return {key: 'misc:potion_l', tone: ''};
  if (has('dmg') || has('dmgcur')) return {key: 'misc:sp_fire', tone: ''};
  if (has('gold')) return {key: 'misc:gold', tone: f0('gold')[1] > 0 ? '' : 'down'};
  if (has('item') || has('randitem') || has('loseitem') || has('loserand') || has('loseall')) return {key: 'misc:chest', tone: good ? '' : 'down'};
  if (has('buff')) return {key: f0('buff')[2] > 0 ? 'misc:sp_berserk' : 'misc:sp_hourglass', tone: f0('buff')[2] > 0 ? '' : 'down'};
  return {key: good ? 'misc:ev_good' : 'misc:ev_bad', tone: ''};
}
// 不重複抽事件：先依原本的機率決定類別（好壞、強度），再從這個類別裡「還沒遇過」的事件抽；
// 同類別全部遇過才重新洗牌。遇過的紀錄存在 G.seenEv，存檔會一起保存。
function drawEvent(list, pool, ok = () => true) {
  const all = list.filter(ok);
  const sample = pick(all);
  const cls = e => `${pool}:${e.good == null ? '' : e.good}:${e.tier}`;
  const key = cls(sample);
  G.seenEv = G.seenEv || {};
  const seen = new Set(G.seenEv[key] || []);
  let cand = all.filter(e => cls(e) === key && !seen.has(e.id));
  if (!cand.length) { seen.clear(); cand = all.filter(e => cls(e) === key); }
  const ev = pick(cand);
  seen.add(ev.id); G.seenEv[key] = [...seen];
  return ev;
}
// 抉擇結果：原本的結果 50%、同方向的變化 30%、相反的意外 20%
const CHOICE_ODDS = [0.5, 0.3, 0.2];
// flipped：這一局這個選項的好壞傾向被翻轉（每局重洗），改用「相反結果 50%／新的相反結果 30%／原本結果 20%」
function rollOutcome(o, flipped) {
  const base = [[o[1], o[2], o[3]], ...(o[4] || [])];
  let outs = base;
  if (flipped && o[5]) { const opp = base.find(x => x[1] !== o[2]); if (opp) outs = [opp, o[5], base[0]]; }
  let r = rnd(), acc = 0;
  for (let i = 0; i < outs.length; i++) { acc += CHOICE_ODDS[i] / CHOICE_ODDS.slice(0, outs.length).reduce((a, b) => a + b, 0); if (r < acc) return outs[i]; }
  return outs[0];
}
async function randomEvent() {
  const n = unlockedSkills(G.floor);
  const ev = drawEvent(EVENTS, 'ev', e => (e.req || 0) <= n);
  const ic = evIcon(ev.fx, ev.good, ev.tier);
  scene.ev = ic.key; scene.evTone = ic.tone;
  codexAdd('ev', ev.id, ic.key);
  const tierName = (ev.good ? GOOD_TIER : BAD_TIER)[ev.tier];
  const res = applyFx(ev.fx, !ev.good);
  refreshHud();
  AU.sfx(ev.good ? 'evGood' : 'evBad', {tier: ev.tier});
  await modal(`<div class="ev ${ev.good ? 'good' : 'bad'}"><div class="ev-tag">${tierName}</div>
    <div class="ev-icon">${spr(ic.key, 2, 0, ic.tone)}</div><h3>${ev.name}</h3><p class="desc">${ev.desc}</p>
    <ul class="fx">${res.text.map(t => `<li>${t}</li>`).join('')}</ul></div>`, [['繼續', 1, 'primary']], 'center');
  scene.ev = null;
  if (res.battle) await doBattle(res.battle);
}
async function choiceEvent() {
  const n = unlockedSkills(G.floor);
  const ev = drawEvent(CHOICES, 'ch', e => (e.req || 0) <= n);
  scene.ev = 'misc:ev_choice'; scene.evTone = '';
  codexAdd('ev', ev.id, 'misc:ev_choice');   // 抉擇事件只記遇過，不記選項和結果
  const tierName = CHOICE_TIER[ev.tier];
  let i;
  if (RESUME && RESUME.choice != null) { i = RESUME.choice; RESUME = null; }   // 讀回中斷前按下的選項
  else {
    i = await modal(`<div class="ev choice"><div class="ev-tag">抉擇${tierName ? '・' + tierName : ''}</div>
      <div class="ev-icon">${spr('misc:ev_choice', 2)}</div><h3>${ev.name}</h3><p class="desc">${ev.desc}</p></div>`,
      ev.opts.map((o, k) => [o[0], k, 'opt']), 'center choice');
    patchRun({choice: i});
  }
  const o = ev.opts[i], [rDesc, rGood, rFx] = rollOutcome(o, choiceFlipped(ev.id, i));
  // 選完先擲骰 0.4 秒再揭曉
  AU.sfx('dice'); if (!window.__fast) await sleep(400);
  AU.sfx(rGood ? 'evGood' : 'evBad', {tier: ev.tier});
  const res = applyFx(rFx, !rGood);
  refreshHud();
  const ric = evIcon(rFx, rGood, ev.tier); scene.ev = ric.key; scene.evTone = ric.tone;
  await modal(`<div class="ev ${rGood ? 'good' : 'bad'}"><div class="ev-tag">${rGood ? '好結果' : '壞結果'}</div><div class="ev-icon">${spr(ric.key, 2, 0, ric.tone)}</div><h3>${ev.name}・${o[0]}</h3>
    <p class="desc">${rDesc}</p><ul class="fx">${res.text.map(t => `<li>${t}</li>`).join('')}</ul></div>`, [['繼續', 1, 'primary']], 'center');
  scene.ev = null;
  if (res.battle) await doBattle(res.battle);
}

// ---------- 戰鬥 ----------
async function doBattle(kind, loot) {
  setMode('battle');
  const res = await startBattle(kind, loot);
  if (res.result === 'win') { if (!scene.dying) scene.monDead = 1; await UI.dyingWait(); }
  setMode('explore');
  scene.mon = null; scene.monDead = 0;
  refreshHud();
  if (res.result === 'lose') { await gameOver(res.monster); return; }
  if (res.result === 'flee') { toast('你逃離了戰鬥'); B = null; refreshHud(); return; }
  // 勝利和掉落合成一張：裝備掉落時直接在比較視窗上方寫勝利；沒有裝備就只飄字
  const win = `打倒了${res.monster.name}，獲得 ${res.gold} 金幣`;
  if (res.monster.rank === '頭目') noteHl('boss', 'mon:' + res.monster.name, `打倒了${res.monster.name}`);
  const gear = res.drops.filter(d => d.type !== 'item'), items = res.drops.filter(d => d.type === 'item');
  // 獲勝後的聲音順序：怪物倒下 → 火苗升級 → 火星飛進光團 → 光團＋掉落音 → 視窗
  if (res.heatUp) { await heatFx('up'); await sleep(150); }
  if (res.heatUsed) { await heatFx('use'); await sleep(150); }
  const first = gear[0];
  if (first && first.type !== 'boss') { await dropGlow(first); GLOWED = first; }
  if (!gear.length) toast(win);
  await finishLoot(items.map(d => d.item), gear, win);
  GLOWED = null;
  B = null; refreshHud();
  if (res.heatUp === 1) hintSoon('heat', '敵人閃黃光的大招，擋下或躲開，火苗就會變大；長滿時，下一件裝備保底');
}
// 戰利品：開掉落視窗前先存一次（中斷後回到同一個掉落視窗）
let DROP_CTX = null, GLOWED = null;   // GLOWED：已經放過光團和掉落音的那件
async function finishLoot(items, gear, win) {
  writeRun({drop: {items, gear, head: win}});
  for (const id of items) await gainItem(id);
  for (let k = 0; k < gear.length; k++) { DROP_CTX = {k, gear: gear.slice(k), head: k === 0 ? win : ''}; await takeDrop(gear[k], DROP_CTX.head); }
  DROP_CTX = null;
}

// 裝備比較卡片；base 有值時，在數值下方標出與目前裝備的差距
// 與目前裝備的數值差（▲ 綠、▼ 紅）
// 非本職裝備的提示
function offTag(type, it) {
  if (type === 'weapon' && it.cls !== G.cls) return '<span class="tag warn">非本職：技能變弱</span>';
  if (type === 'acc' && ACCS[it.idx].class_id !== G.cls) return `<span class="tag warn">${offAccWarn(it)}</span>`;
  return '';
}
// 換上這件裝備後整體能力的變化（含城塞之心這類依其他能力計算的加成）
function statsIfEquip(type, it, slot) {
  const key = type === 'weapon' ? 'weapon' : type === 'armor' ? 'armor' : slot || (it && accTarget(it)) || 'acc', old = G[key];
  G[key] = it; const s = baseStats(); G[key] = old; return s;
}
function deltaHtml(type, it, base, slot) {
  const keys0 = ['hp', 'atk', 'def', 'spd', 'crit', 'eva'];
  if (type === 'acc' && !slot) slot = accTarget(it) || 'acc';
  const sa = statsIfEquip(type, it, slot), sb = statsIfEquip(type, base || null, slot);
  const a = Object.fromEntries(keys0.map(k => [k, sa[k]])), b = Object.fromEntries(keys0.map(k => [k, sb[k]]));
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(k => Math.round(((a[k] || 0) - (b[k] || 0)) * 10));
  return keys.length ? `<p class="delta">${keys.map(k => { const v = (a[k] || 0) - (b[k] || 0); return `<span class="${v > 0 ? 'up' : 'down'}">${STAT_NAMES[k] || k} ${v > 0 ? '▲+' : '▼'}${fmtPct(v)}${k === 'crit' || k === 'eva' ? '%' : ''}</span>`; }).join('')}</p>` : '';
}
function cmpCard(title, type, it, base, slot, rk) {
  if (!it) return `<div class="cmp-card empty"><div class="cmp-title">${title}</div><p>（無）</p></div>`;
  const r = rarityOf(type, it);
  let extra = '';
  if (type === 'weapon') { const own = it.cls === G.cls; extra = `<p class="tag ${own ? 'good' : 'warn'}">${CHAR[it.cls].weapon_type}${own ? '・本職' : '・非本職：技能變弱'}</p>${mythicLine(it)}`; }
  if (type === 'acc') { const a = ACCS[it.idx]; extra = `<p class="tag">${a.class_name}・${a.style}${a.class_id === G.cls ? '' : `（${offAccWarn(it)}）`}</p><p class="affix">${ACC_BRIEF[it.idx] || ''}</p>`; }
  if (type === 'armor') extra = `<p class="tag">${ARMOR[it.set][0].set_name}・${ARMOR[it.set][0].type}</p>`;
  const delta = base !== undefined && title !== '目前' ? deltaHtml(type, it, base, slot) : '';
  return `<div class="cmp-card"><div class="cmp-title">${title}</div><div class="cmp-head">${gearIco(type, it, 2, rk)}<div><b style="color:${RARITY_COLOR[r]}">${equipName(type, it)}</b><small>${type === 'acc' ? '飾品' : `第 ${it.tier} 階`}</small></div></div>
    <p class="sline">${statLine(equipStats(type, it))}</p>${delta ? `<p class="after-lbl">換上後</p>${delta}` : ''}${extra}${type === 'acc' && title !== '目前' && !accList().includes(it) ? resLine(it) : ''}</div>`;
}
const curEquip = (type, it) => type === 'weapon' ? G.weapon : type === 'armor' ? G.armor : it ? (accTarget(it) ? G[accTarget(it)] : null) : G.acc;

// 換上之後整體強弱的一句話建議（含非本職武器的技能折扣、神話詞條）
function powerScore(type, it) {
  const b = statsIfEquip(type, it);
  const w = type === 'weapon' ? it : G.weapon;
  let atk = b.atk * (1 + Math.min(b.crit, 100) / 200);
  if (w && w.cls !== G.cls) atk *= 0.88;
  if (w && (w.tier === 20 || w.myth)) atk *= 1.1;
  const surv = b.hp / (1 - b.def / (b.def + 50)) / (1 - Math.min(b.eva, 50) / 100);
  return atk * b.spd * surv;
}
function verdictOf(type, it) {
  if (type === 'acc') return accVerdict(it);
  const cur = curEquip(type);
  if (!cur) return {k: 'up', text: '目前這一欄是空的，直接裝上'};
  const r = powerScore(type, it) / powerScore(type, cur);
  if (r > 1.03) return {k: 'up', text: '整體較強'};
  if (r < 0.97) return {k: 'down', text: '整體較弱'};
  return {k: 'mix', text: '有取捨'};
}
function accVerdict(it) {
  const k = accTarget(it), cur = k && G[k];
  if (!k) return {k: 'mix', text: '兩個飾品欄都滿了，選一件換掉'};
  if (!cur) { const c = k === 'acc2' && accClash(it, G.acc);
    if (c) return {k: 'down', text: `和「${equipName('acc', G.acc)}」一起帶時，「${equipName('acc', c[0])}」不會發揮（防禦被改掉了）`};
    return {k: 'up', text: k === 'acc2' ? '放進空著的第二個飾品欄，兩件一起生效' : '目前飾品欄是空的，直接裝上'}; }
  if (isGuardAcc(it) && isGuardAcc(cur) && G.slot2) return {k: 'mix', text: `兩件都會改掉防禦，只能帶一件：會換掉「${equipName('acc', cur)}」`};
  if (k === 'acc2' || G.slot2) { const other = G[k === 'acc' ? 'acc2' : 'acc'], c = accClash(it, other);
    if (c) return {k: 'down', text: `和「${equipName('acc', other)}」一起帶時，「${equipName('acc', c[0])}」不會發揮（防禦被改掉了）`}; }
  return {k: 'mix', text: ACCS[it.idx].style === ACCS[cur.idx].style ? `和你現在的「${equipName('acc', cur)}」同流派，會換掉它` : `會換掉你現在的「${equipName('acc', cur)}」（${ACCS[cur.idx].style}）`};
}
// 兩格都滿時的飾品畫面：上方是新的那件（唯一金框），下方兩個飾品欄各一列，按鈕貼在作用的那一列右邊
// 非本職飾品的警告：鷹眼單片鏡、氣功念珠的詞條只有本職會改防禦，非本職整段無效
function offAccWarn(it) { return ACC_GUARD_OWN.includes(ACCS[it.idx].name) ? '非本職：這件的效果不會發揮' : '非本職：效果變弱'; }
function accLine(it, noStat) {
  const a = ACCS[it.idx], own = a.class_id === G.cls, r = rarityOf('acc', it);
  return `<div class="cmp-head">${gearIco('acc', it, 2)}<div><b style="color:${RARITY_COLOR[r]}">${equipName('acc', it)}</b><small>${a.class_name}・${a.style}</small></div></div>
    ${noStat ? '' : `<p class="sline">${statLine(equipStats('acc', it))}</p>`}${own ? '' : `<p class="tag warn">${offAccWarn(it)}</p>`}<p class="affix">${ACC_BRIEF[it.idx] || ''}</p>`;
}
function accSlotRow(k, it, acts) {
  const other = G[k === 'acc' ? 'acc2' : 'acc'], c = accClash(it, other);
  const rp = resPartner(it.idx), keep = rp && rp.slot === k;   // 這格和新的那件會起反應：留著它才湊得起來
  const delta = deltaHtml('acc', it, G[k], k).replace('<p class="delta">', '<p class="delta"><span class="dl">換掉後</span>');
  return `<div class="acc-slot"><div class="acc-info"><div class="acc-lab">${k === 'acc' ? '第一格' : '第二格'}${keep ? chainIco(!codexHas('res', rp.r.id)) : ''}</div>${accLine(G[k], !!delta)}${delta}
    ${keep ? '<p class="tag warn keep-warn" hidden>換掉它就湊不起來了</p>' : ''}
    ${isGuardAcc(G[k]) && !isGuardAcc(it) ? '<p class="tag warn">換掉後，防禦變回一般防禦</p>' : ''}
    ${c ? `<p class="tag warn">換上後和「${equipName('acc', other)}」一起帶，「${equipName('acc', c[0])}」不會發揮</p>` : ''}
    ${resActive().filter(r => (r.a === ACCS[G[k].idx].name || r.b === ACCS[G[k].idx].name) && ACCS[it.idx].name !== ACCS[G[k].idx].name).map(r => `<p class="tag warn">換掉後，共鳴「${r.name}」會消失</p>`).join('')}</div>
    <div class="acc-btns">${acts.map(([label, v, sub, cls]) => `<button class="btn acc-act ${cls || ''}" data-v="${v}"${keep && v === k ? ' data-warn' : ''}>${label}${sub ? `<small>${sub}</small>` : ''}</button>`).join('')}</div></div>`;
}
// 熔煉進這件後主數值的變化，例如「防禦 +1」
function smeltGain(k, nw) {
  const c = G[k], m = ACCS[c.idx].main_stat, r1 = smeltRoll('acc', c), r = nw && nw.hot ? smeltRoll('acc', {...c, roll: r1}) : r1, v = accStats({...c, roll: r})[m] - accStats(c)[m];
  return `${STAT_NAMES[m]} +${fmtPct(v)}${m === 'crit' || m === 'eva' ? '%' : ''}`;
}
// mode：{head, title, price, smelt（可以熔煉）, no（「不要」按鈕的字）}；回傳 'acc'、'acc2'、'smelt:acc'、'smelt:acc2' 或 'no'
async function accSlotModal(it, mode) {
  const fs = mode.smelt && ACC_SLOTS.some(k => canSmelt('acc', k)) && !hintSeen('m-smelt');
  const rows = ACC_SLOTS.map(k => {
    const acts = [[mode.price ? `付 ${mode.price} 換上` : '換上新的', k, `舊的換成 ${sellValue('acc', G[k])} 金幣`]];
    if (mode.smelt && canSmelt('acc', k)) acts.push(['熔煉進這件', 'smelt:' + k, `新的吃掉<br>${smeltGain(k, it)}`, 'smelt' + (fs ? ' glow' : '')]);
    return accSlotRow(k, it, acts);
  }).join('');
  const hint = fs ? modalHint('m-smelt', '熔煉：把新的吃掉，讓身上這件變強') : mode.hint ? modalHint(mode.hint, '挑一件換掉，或熔煉進其中一件') : '';
  const p = modal(`<div class="cmp acc-pick">${mode.head ? `<p class="win-line">${mode.head}</p>` : ''}<h3>${mode.title}</h3>${hint}
    <div class="acc-new"><div class="acc-lab">新的${mode.price ? `・${mode.price} 金幣` : ''}</div>${accLine(it)}${resLine(it)}</div>
    <p class="acc-sub">你的飾品欄${mode.price ? `（持有 ${G.gold} 金幣）` : ''}</p>${rows}</div>`, [[mode.no, 'no', 'ghost']], 'wide');
  if (document.activeElement) document.activeElement.blur();
  return p;
}
document.addEventListener('click', e => {
  const b = e.target.closest('.acc-act'); if (!b || !modalResolve || modalLocked()) return;
  if (b.hasAttribute('data-warn')) { const w = b.closest('.acc-slot').querySelector('.keep-warn'); if (w && w.hidden) { w.hidden = false; AU.sfx('tap'); return; } }   // 第一次點：先出黃字，再點一次才換
  AU.sfx('tap'); modalResolve(b.dataset.v);
});
// 兩格都滿時問要換掉哪一件；回傳欄位，或 null（不要）
async function askAccSlot(it, head, price, no = '不要') {
  const v = await accSlotModal(it, {title: head || '要換掉哪一件飾品？', price, no});
  return v === 'acc' || v === 'acc2' ? v : null;
}
// 掉落比較：裝備，或熔煉（吃掉新裝備讓目前的數值 +5%，到上限後改回換成金幣）
async function takeDrop(d, head = '') {
  if (d.type === 'item') { await gainItem(d.item); return; }
  if (d.type === 'boss') { await takeBossDrop(d, head); return; }
  if (d !== GLOWED) { const rr = ['普通', '優良', '稀有', '史詩', '傳說', '神話'].indexOf(rarityOf(d.type, d.item));
    if (rr >= 5 || (d.item && d.item.myth)) { AU.sfx('mythic'); vib([80, 60, 160]); } else AU.sfx('drop', {rare: Math.max(0, rr)}); }
  if (d.type === 'acc' && !accTarget(d.item)) { await takeAccChoose(d, head); return; }
  const slot = d.type === 'acc' ? accTarget(d.item) : null;
  const cur = curEquip(d.type, d.item);
  const sv = sellValue(d.type, d.item), smeltOk = canSmelt(d.type, slot);
  let vd = verdictOf(d.type, d.item);
  const same = cur && !deltaHtml(d.type, d.item, cur, slot);   // 數值完全相同：一樣強，熔煉最划算
  if (same) vd = {k: 'same', text: '一樣強'};
  let after = 0; if (smeltOk) { const r1 = smeltRoll(d.type, cur); after = notchOf(d.item.hot ? smeltRoll(d.type, {...cur, roll: r1}) : r1); }
  const card = (title, type, it) => cmpCard(title, type, it, it === d.item ? cur : null, slot, smeltOk ? (it === d.item ? {faint: 1} : {pre: after}) : null);
  const diffStyle = d.type === 'acc' && cur && ACCS[d.item.idx].style !== ACCS[cur.idx].style;   // 會換掉不同流派：不預設任何一顆，免得一按就丟掉流派
  const firstSmelt = smeltOk && !hintSeen('m-smelt') && vd.k !== 'up';   // 新的整體較強時不教熔煉，先教看▲▼
  const alt = smeltOk ? ['熔煉', 'smelt'] : [`換成金幣 ${sv}`, 'sell'];
  const hint = firstSmelt ? modalHint('m-smelt', '熔煉：把新的吃掉，讓身上這件變強') : cur ? modalHint('m-drop', '綠色▲是變強，紅色▼是變弱') : '';
  const mp = modal(`<div class="cmp">${head ? `<p class="win-line">${head}</p>` : ''}<h3>掉落了${{weapon: '武器', armor: '防具', acc: '飾品'}[d.type]}</h3>${hint}
    <p class="verdict v-${vd.k}">${vd.text}</p>
    <div class="cmp-row">${card('目前', d.type, cur)}${card('新的', d.type, d.item)}</div></div>`,
    [['裝備', 'equip', diffStyle || vd.k === 'down' || (same && smeltOk) ? '' : 'primary'], [alt[0], alt[1], (!diffStyle && (vd.k === 'down' || (same && smeltOk)) ? 'primary' : '') + (firstSmelt ? ' glow' : '')]], 'wide');
  if (document.activeElement) document.activeElement.blur();   // 不要讓焦點框看起來像預選了「裝備」
  const v = await mp;
  if (v === 'equip') equipNew(d.type, d.item, slot);
  else if (v === 'smelt') { const before = {...cur}; withMaxHpChange(() => smelt(d.type, slot, d.item)); await smeltFx(d.type, d.item, before, G[slot || d.type], 'h'); }
  else { G.gold += sv; toast(`獲得 ${sv} 金幣`); }
  refreshHud();
}
// 兩個飾品欄都滿時的掉落：換掉其中一件、熔煉進其中一件（還能變強的才給），或不要（換成金幣）
async function takeAccChoose(d, head) {
  const sv = sellValue('acc', d.item);
  const v = await accSlotModal(d.item, {head, title: '掉落了飾品：要換掉哪一件？', smelt: true, no: `不要（換成 ${sv} 金幣）`, hint: 'm-accfull'});
  if (v === 'acc' || v === 'acc2') equipNew('acc', d.item, v);
  else if (v && v.startsWith('smelt:')) { const sm = v.slice(6), before = {...G[sm]}; withMaxHpChange(() => smelt('acc', sm, d.item)); await smeltFx('acc', d.item, before, G[sm], 'v'); }
  else { G.gold += sv; toast(`獲得 ${sv} 金幣`); }
  refreshHud();
}
// 熔煉動畫：新裝備縮成光點沿弧線飛進舊裝備，舊圖示白閃一下、刻痕亮起；點一下跳過
async function smeltFx(type, nw, before, after, dir) {
  const n0 = notchOf(before.roll), n1 = notchOf(after.roll), full = n1 >= 9;
  AU.sfx('smelt', {notch: n1, full, two: !!(nw && nw.hot) && n1 - n0 >= 2});
  if (window.__fast || !document.createElement) { toast(`熔煉完成，${equipName(type, after)}變強了`); return; }
  const el = document.createElement('div'); el.className = 'smelt-fx ' + dir;
  el.innerHTML = `<div class="sf-box"><div class="sf-old">${gearIco(type, before, 3)}</div><div class="sf-new">${equipIcon(type, nw, 2)}</div></div><p>${esc(equipName(type, after))}變強了</p>`;
  $('#app').appendChild(el);
  let skip = false; el.onclick = () => { skip = true; };
  const wait = ms => new Promise(r => { const t0 = performance.now(); const f = () => (skip || performance.now() - t0 >= ms) ? r() : requestAnimationFrame(f); f(); });
  await wait(40); el.classList.add('go');
  await wait(330);
  const old = el.querySelector('.sf-old'); old.innerHTML = gearIco(type, after, 3);
  [...old.querySelectorAll('.ruler i')].forEach((x, i) => { if (i >= n0 && i < n1) x.classList.add('pop'); if (nw && nw.hot && i >= n0 && i < n1) x.classList.add('spk'); });
  el.classList.add('hit');
  await wait(full ? 1000 : 700);
  el.remove();
}
// 這局的高光（死亡畫面挑最好的一個）：神話武器 → 第一次發現共鳴 → 傳說裝備 → 打倒頭目
const HL_RANK = {myth: 4, res: 3, legend: 2, boss: 1};
function noteHl(k, icon, text) { if (!G) return; if (!G.hl || HL_RANK[k] >= HL_RANK[G.hl.k]) G.hl = {k, icon, text}; }
function noteGear(type, item) {
  if (type === 'weapon' && (item.tier === 20 || item.myth)) noteHl('myth', 'wstrip:' + item.cls + '#' + (item.tier - 1), `拿到「${equipName(type, item)}」`);
  else if (rarityOf(type, item) === '傳說') noteHl('legend', type === 'weapon' ? 'wstrip:' + item.cls + '#' + (item.tier - 1) : type === 'acc' ? 'misc:acc' + item.idx : 'misc:armor_' + item.set, `拿到「${equipName(type, item)}」`);
}
function equipNew(type, item, slot) {
  noteGear(type, item);
  const key = type === 'acc' ? slot || accTarget(item) || 'acc' : type;
  const cur = G[key];
  if (cur) G.gold += sellValue(type, cur);
  withMaxHpChange(() => { G[key] = item; });
  toast(cur ? `換上${equipName(type, item)}，舊裝備換成 ${sellValue(type, cur)} 金幣` : `裝備了${equipName(type, item)}`);
}
// 頭目獎勵：本職武器，或兩件本職飾品挑一件
// 頭目寶物重抽：三件全換；武器照一般規則，兩件飾品排除這次出現過的和身上的，本職不夠就從其他職業補
function rerollBoss(d) {
  const shown = new Set((d.seen || []).concat(d.options.filter(o => o.type === 'acc').map(o => o.item.idx)));
  const worn = accList().map(a => a.idx);
  const own = ownAccPool().filter(i => !shown.has(i) && !worn.includes(i));
  const other = ACCS.map((a, i) => i).filter(i => ACCS[i].class_id !== G.cls && !shown.has(i) && !worn.includes(i));
  const pickAcc = () => { const pool = own.length ? own : other; const i = pick(pool); pool.splice(pool.indexOf(i), 1); return i; };
  G.heatOn = !!d.heat;
  const w = newWeapon(G.cls, dropTier('boss')), a = pickAcc(), b = pickAcc();
  const opts = [{type: 'weapon', item: w}, {type: 'acc', item: {idx: a, roll: rollRoll()}}, {type: 'acc', item: {idx: b, roll: rollRoll()}}];
  G.heatOn = false;
  if (d.heat) opts.forEach(o => { o.item.hot = 1; });
  if (d.bump) opts.forEach(o => { if (o.item.tier) o.item.tier = Math.min(20, o.item.tier + 1); });
  d.seen = [...shown]; d.options = opts; d.rerolled = true;
}
// 中斷自動存：重抽後把新的三件和扣掉的金幣記進存檔裡的這次掉落
function patchDrop(d, gold) {
  try {
    const r = JSON.parse(localStorage.getItem(RUN_KEY) || 'null'); if (!r || !r.pending || !r.pending.drop) return;
    const k = DROP_CTX ? DROP_CTX.k : 0, g = r.pending.drop.gear;
    if (g && g[k] && g[k].type === 'boss') g[k] = JSON.parse(JSON.stringify(d));
    r.G.gold -= gold; localStorage.setItem(RUN_KEY, JSON.stringify(r));
  } catch (e) {}
}
document.addEventListener('click', e => { const b = e.target.closest('[data-reroll]'); if (b && !b.disabled && modalResolve && !modalLocked()) modalResolve('reroll'); });
async function takeBossDrop(d, head) {
  { const rr = Math.max(...d.options.map(o => ['普通', '優良', '稀有', '史詩', '傳說', '神話'].indexOf(rarityOf(o.type, o.item))));
    if (rr >= 5 || d.options.some(o => o.item && o.item.myth)) { AU.sfx('mythic'); vib([80, 60, 160]); } else AU.sfx('drop', {rare: Math.max(0, rr)}); }
  const opened = !G.slot2 && G.floor >= 5;
  if (opened) { G.slot2 = true; setTimeout(() => AU.sfx('unlock'), 700); RES_AFTER = Date.now() + 1600; }   // 打倒第 5 層頭目：開放第二個飾品欄
  const hint = modalHint('m-boss', '不滿意，可以交出這場打到的金幣重抽一次');
  let flip = false;
  while (true) {
    const cards = d.options.map((o, k) => pickCard(k, o.type, o.item, verdictOf(o.type, o.item))).join('');
    const canRe = !d.rerolled && d.gold > 0 && G.gold >= d.gold;
    const rb = d.gold > 0 ? `<button class="btn small reroll" data-reroll ${canRe ? '' : 'disabled'}>${d.rerolled ? '已重抽' : '↻ 重抽 <i class="coin"></i>'}</button>` : '';
    const v = await pickModal(`<div class="cmp${flip ? ' flip' : ''}">${head ? `<p class="win-line">${head}</p>` : ''}${opened ? '<p class="slot-open">第二個飾品欄開放了！之後可以同時帶兩件飾品，兩件一起生效。</p>' : ''}<h3 class="pick-head"><span>頭目的寶物</span>${rb}</h3>${hint}
      <div class="pick-list">${cards}</div></div>`, '拿走');
    flip = false;
    if (v === 'reroll') {
      G.gold -= d.gold; rerollBoss(d); patchDrop(d, d.gold); refreshHud();
      AU.sfx('reroll'); flip = true; continue;
    }
    const o = d.options[v];
    let slot = null;
    if (o.type === 'acc' && !accTarget(o.item)) { slot = await askAccSlot(o.item, '', 0, '回去重選'); if (!slot) continue; }
    equipNew(o.type, o.item, slot);
    break;
  }
  refreshHud();
}

async function gainItem(id) {
  AU.sfx('drop', {rare: 0});
  const r0 = addItem(id);
  if (r0.ok) { toast(addItemText(id, r0)); return; }
  const sell = Math.round(5 * floorF(G.floor));
  const v = await modal(`<div class="inv-full"><h3>道具欄已滿</h3><p>撿到了 ${spr(itemIcon(id), 1)} <b>${id}</b>。丟掉一格舊道具，或把它換成金幣。</p>
    <div class="inv-grid">${G.inv.map((s, i) => `<button class="slot" data-i="${i}">${spr(itemIcon(s.id), 2)}<span>${s.id} ×${s.n}</span></button>`).join('')}</div></div>`,
    [[`換成金幣 ${sell}`, 'sell', 'primary']], 'wide');
  if (v === 'sell') G.gold += sell;
  else { G.inv.splice(v, 1); addItem(id); toast(`丟掉舊道具，放入 ${id}`); }
}
// 道具欄裡的格子按鈕：點了就把索引交回 modal
document.addEventListener('click', e => {
  const s = e.target.closest('.inv-full .slot'); if (s && modalResolve && !modalLocked()) modalResolve(+s.dataset.i);
});

// ---------- 暗商 ----------
async function merchant() {
  scene.mon = 'misc:merchant'; AU.music('shop');
  const F = floorF(G.floor), disc = hasAcc('金幣袋') ? 1 - 0.2 * accScale('金幣袋') : 1;
  const priceOf = id => Math.round(itemBasePrice(id) * F * disc);
  // 10 項商品：前兩項固定是小藥水、中藥水（不會賣完），其餘每次刷新重新擺貨
  const rollGoods = () => {
    const goods = ['小藥水', '中藥水'].map(id => ({type: 'item', item: id, price: priceOf(id), fixed: true}));
    for (let i = 0; i < 3; i++) {
      const t = clamp(Math.round(G.floor / 2) + ri(0, 2), 1, 20);
      const it = chance(0.5) ? {type: 'weapon', item: newWeapon(chance(0.5) ? G.cls : pick(CLASSES), t)} : {type: 'armor', item: {set: pick(ARMOR_SETS), tier: t, roll: rollRoll()}};
      goods.push({...it, price: Math.round(t * 12 * F * disc)});
    }
    { const own = chance(0.5), noP = G.slot2 ? [] : partnerIdxs(); const pool = ACCS.map((a, i) => i).filter(i => (own ? ACCS[i].class_id === G.cls : ACCS[i].class_id !== G.cls) && !accList().some(a => a.idx === i) && !noP.includes(i));
      let gift = resGift([], false); if (gift == null) gift = resGift([], false, true);   // 沒發現過的夥伴優先，再來是發現過的那幾組
      goods.push({type: 'acc', item: {idx: gift != null ? gift : pick(pool), roll: rollRoll()}, price: Math.round(150 * F * disc), gift: gift != null}); }   // 夥伴優先
    for (let i = 0; i < 3; i++) { const id = rollItemId('normal').replace(/^(生命|力量|守護|迅捷|慧眼|幻影)之種$/, '中藥水').replace('女神之種', '大藥水'); goods.push({type: 'item', item: id, price: priceOf(id)}); }
    { const r = rnd(); const id = r < 0.05 ? '女神之種' : r < 0.3 ? SEED_NAMES[pick(['hp', 'atk', 'def', 'spd', 'crit', 'eva'])] : r < 0.7 ? rollSpecial('珍品') : pick(['小藥水', '中藥水']); goods.push({type: 'item', item: id, price: priceOf(id)}); }
    return goods;
  };
  let goods = rollGoods();
  // 刷新商品：第 1 次 20F，之後每次價格翻倍
  let refreshes = 0;
  const refreshCost = () => Math.round(20 * F * Math.pow(2, refreshes));
  let tab = 'buy';
  const shopScroll = {};
  const shint = modalHint('m-shop', '刷新只換裝備和道具，藥水一直都在');
  while (true) {
    refreshHud();
    const tabs = `<div class="shop-tabs" role="tablist">${[['buy', '購買'], ['sell', '出售']].map(([k, n]) => `<button class="shop-tab${tab === k ? ' on' : ''}" role="tab" aria-selected="${tab === k}" data-tab="${k}">${n}</button>`).join('')}</div>`;
    const buyList = `<div class="shop-list shop-scroll">${goods.map((g, i) => {
      const name = g.type === 'item' ? g.item : equipName(g.type, g.item);
      let sub;
      if (g.type === 'item') sub = `<small>${itemDesc(g.item)}</small>`;
      else {
        const a = g.type === 'acc' ? ACCS[g.item.idx] : null;
        const head = a ? `${a.class_name}・${a.style}${a.class_id === G.cls ? '' : '（非本職）'}` : g.type === 'weapon' ? `第 ${g.item.tier} 階・${CHAR[g.item.cls].weapon_type}${g.item.cls === G.cls ? '・本職' : '・非本職'}` : `第 ${g.item.tier} 階・防具`;
        sub = `<small>${head}</small>${a ? `<small class="affix">${ACC_BRIEF[g.item.idx] || ''}</small>` : ''}${a && accNeed(g.item.idx) ? `<small class="pick-need">${needText(accNeed(g.item.idx))}</small>` : ''}${a ? resLine(g.item).replace(/<p class="res-line( q)?">/, '<small class="res-line$1">').replace('</p>', '</small>') : ''}${a && !accTarget(g.item) ? '<small class="vs">兩個飾品欄都滿了，買下時選一件換掉</small>' : `<small class="vs">比目前：</small>${deltaHtml(g.type, g.item, curEquip(g.type, g.item))}`}`;
      }
      const poor = G.gold + (g.type === 'acc' && !accTarget(g.item) ? Math.max(...ACC_SLOTS.map(k => sellValue('acc', G[k]))) : 0) < g.price;
      return `<button class="shop-item${poor ? ' poor' : ''}${g.fixed ? ' fixed' : ''}" data-i="${i}" ${g.sold ? 'disabled' : ''}>${g.type === 'item' ? spr(itemIcon(g.item), 2) : gearIco(g.type, g.item, 2)}
        <span class="si-name">${name}${sub}</span><span class="si-price">${g.sold ? '售出' : g.price}</span></button>`;
    }).join('')}</div>
      <button class="btn shop-refresh" data-refresh="1" ${G.gold < refreshCost() ? 'disabled' : ''}>刷新商品（藥水以外）　<b class="gold">${refreshCost()}</b> 金幣</button>`;
    const sellList = `<div class="shop-scroll"><p class="desc">點一下賣掉 1 個。</p>
      <div class="inv-grid">${G.inv.length ? G.inv.map((it, i) => `<button class="slot" data-sellitem="${i}">${spr(itemIcon(it.id), 2)}<span>${it.id} ×${it.n}</span><b class="gold">+${itemSellValue(it.id)}</b></button>`).join('') : '<p class="desc">道具欄是空的</p>'}</div>
      <h4 class="shop-h">裝備</h4>
      <div class="shop-sell">${G.armor ? `<button class="btn small" data-sell="armor">賣掉${equipName('armor', G.armor)} +${sellValue('armor', G.armor)}</button>` : ''}${ACC_SLOTS.map(k => G[k] ? `<button class="btn small" data-sell="${k}">賣掉${equipName('acc', G[k])} +${sellValue('acc', G[k])}</button>` : '').join('')}<p class="desc">武器不能賣（不能空手）。</p></div></div>`;
    const html = `<div class="shop"><h3>暗商</h3>${shint}<p class="desc">「要買點什麼嗎？」　持有 <b class="gold">${G.gold}</b> 金幣</p>${tabs}${tab === 'buy' ? buyList : sellList}</div>`;
    // 視窗固定，只有商品清單捲動；重畫時保留捲動位置
    const pv = modal(html, [['離開', 'leave', 'primary']], 'wide shopwin', {cancel: 'leave', tapOut: false});
    const sc = $('.shop-scroll'), tb = tab;
    if (sc) { sc.scrollTop = shopScroll[tb] || 0; sc.onscroll = () => { shopScroll[tb] = sc.scrollTop; }; }
    const v = await pv;
    if (v === 'leave') break;
    if (typeof v === 'string' && v.startsWith('tab:')) { tab = v.slice(4); continue; }
    if (v === 'refresh') {
      const c = refreshCost(); if (G.gold < c) continue;
      G.gold -= c; refreshes++; goods = rollGoods(); shopScroll.buy = 0; toast(`商品刷新了（-${c} 金幣）`); continue;
    }
    if (typeof v === 'string' && v.startsWith('sellitem:')) {
      const slot = G.inv[+v.slice(9)]; if (!slot) continue;
      const gain = itemSellValue(slot.id); G.gold += gain; AU.sfx('gold'); removeAt(+v.slice(9), 1); toast(`賣掉 ${slot.id}，+${gain} 金幣`); continue;
    }
    if (typeof v === 'string' && v.startsWith('sell:')) {
      const t = v.slice(5), ty = t === 'acc2' ? 'acc' : t, gain = sellValue(ty, G[t]);
      G.gold += gain; AU.sfx('gold'); toast(`賣掉${equipName(ty, G[t])}，+${gain} 金幣`);
      withMaxHpChange(() => { G[t] = null; if (t === 'acc' && G.acc2) { G.acc = G.acc2; G.acc2 = null; } }); continue;
    }
    const g = goods[v];
    if (!g || g.sold) continue;
    if (g.type === 'item') {
      if (G.gold < g.price) { toast('金幣不夠，可以到「出售」賣掉用不到的道具'); continue; }
      if (!canStack(g.item)) { toast(G.inv.some(s => s.id === g.item) ? `${g.item}已經有 5 個了` : '道具欄已滿，先賣掉一些道具'); continue; }
      addItem(g.item);
      G.gold -= g.price; AU.sfx('buy'); if (!g.fixed) g.sold = true; toast(`買下 ${g.item}`); continue;
    }
    // 裝備：先跟目前的比較，再決定要不要買
    let slot = g.type === 'acc' ? accTarget(g.item) : null;
    if (g.type === 'acc' && !slot) { if (G.gold + Math.max(...ACC_SLOTS.map(k => sellValue('acc', G[k]))) < g.price) { toast('金幣不夠，可以到「出售」賣掉用不到的道具'); continue; } slot = await askAccSlot(g.item, `買下飾品：要換掉哪一件？`, g.price); if (!slot) continue;
      const back = sellValue('acc', G[slot]); G.gold += back - g.price; g.sold = true; AU.sfx('buy'); if (g.gift) (G.resGift || (G.resGift = [])).push(g.item.idx);
      withMaxHpChange(() => { G[slot] = g.item; }); toast(`換上${equipName('acc', g.item)}，舊飾品換成 ${back} 金幣`); continue; }
    const cur = g.type === 'acc' ? G[slot] : curEquip(g.type), back = cur ? sellValue(g.type, cur) : 0, enough = G.gold + back >= g.price;
    const pick2 = await modal(`<div class="cmp"><h3>${{weapon: '武器', armor: '防具', acc: '飾品'}[g.type]}・${g.price} 金幣</h3>
      <div class="cmp-row">${cmpCard('目前', g.type, cur)}${cmpCard('商品', g.type, g.item, cur, slot)}</div>
      <p class="desc">${cur ? `買下後，舊裝備自動換成 ${back} 金幣。` : ''}持有 ${G.gold} 金幣${enough ? '' : '，不夠買（可以到「出售」賣掉用不到的道具）'}</p></div>`,
      enough ? [[`買下並裝備（${g.price}）`, 'buy', 'primary'], ['返回', 'back']] : [['返回', 'back', 'primary']], 'wide', {cancel: 'back'});
    if (pick2 !== 'buy') continue;
    G.gold += back - g.price; g.sold = true; AU.sfx('buy'); if (g.gift) (G.resGift || (G.resGift = [])).push(g.item.idx);   // 暗商：買下才算送過
    withMaxHpChange(() => { G[g.type === 'acc' ? slot : g.type] = g.item; });
    toast(`換上${equipName(g.type, g.item)}`);
  }
  scene.mon = null; exploreMusic();
}
document.addEventListener('click', e => {
  if (!modalResolve) return;
  const s = e.target.closest('.shop-item'); if (s && !s.disabled) { modalResolve(+s.dataset.i); return; }
  const t = e.target.closest('[data-sell]'); if (t) { modalResolve('sell:' + t.dataset.sell); return; }
  const tb = e.target.closest('[data-tab]'); if (tb) { modalResolve('tab:' + tb.dataset.tab); return; }
  const rf = e.target.closest('[data-refresh]'); if (rf && !rf.disabled) { modalResolve('refresh'); return; }
  const it = e.target.closest('[data-sellitem]'); if (it) modalResolve('sellitem:' + it.dataset.sellitem);
});

// ---------- 裝備欄、道具欄 ----------
async function openEquip() {
  if (busy && !B) return;
  const s = baseStats(), c = CHAR[G.cls];
  const row = (label, type, it) => it ? `<div class="eq-row">${gearIco(type, it, 2)}<div><small>${label}</small><b style="color:${RARITY_COLOR[rarityOf(type, it)]}">${equipName(type, it)}</b>${offTag(type, it)}
      <span>${type !== 'acc' ? `第 ${it.tier} 階・` : ''}${statLine(equipStats(type, it))}</span>${type === 'acc' ? `<span class="affix">${ACCS[it.idx].affix}</span>${accNeed(it.idx) ? `<span class="pick-need">${needText(accNeed(it.idx))}</span>` : ''}` : ''}${type === 'weapon' ? mythicLine(it, 'span') : ''}</div></div>`
    : `<div class="eq-row empty"><span class="spr-blank"></span><div><small>${label}</small><b>（無）</b></div></div>`;
  const n = unlockedSkills(G.floor);
  const buffs = G.buffs.map(b => `<li class="${b.val > 0 ? 'good' : 'bad'}">${STAT_NAMES[b.stat]} ${b.val > 0 ? '+' : ''}${b.val}%（${{steps: `剩 ${b.left} 步`, floor: '本層內', long: '長時間', next: '下一場戰鬥'}[b.dur]}）</li>`).join('');
  await modal(`<div class="equip">
    <div class="eq-hero">${spr('hero:' + G.cls, 1.6)}<div><h3>${esc(G.name)}</h3><p>${c.class_name}・${c.hero}</p><p class="gold">金幣 ${G.gold}</p></div></div>
    <dl class="stats">${['hp', 'atk', 'def', 'spd', 'crit', 'eva'].map(k => `<div><dt>${STAT_NAMES[k]}</dt><dd>${k === 'hp' ? `${Math.round(B && !B.over ? B.P.hp : G.hp)}/${B && !B.over ? B.P.maxHp : s.hp}` : fmtPct(s[k]) + (k === 'crit' || k === 'eva' ? '%' : '')}</dd></div>`).join('')}</dl>
    ${row('武器', 'weapon', G.weapon)}${row('防具', 'armor', G.armor)}${row(G.slot2 ? '飾品・第一格' : '飾品', 'acc', G.acc)}${G.slot2 ? row('飾品・第二格', 'acc', G.acc2) : ''}
    <p class="passive"><b>被動・${c.passive.name}</b>${c.passive.effect}</p>
    <ul class="skills">${SKILLS[G.cls].map((k, i) => `<li class="${i < n ? '' : 'locked'}"><b>${k.name}</b><span>${i < n ? `冷卻 ${k.cd}・${k.text}` : unlockText(i)}</span></li>`).join('')}</ul>
    ${buffs || G.poison || G.phoenix ? `<ul class="buffs">${buffs}${G.poison ? '<li class="bad">中毒中</li>' : ''}${G.phoenix ? '<li class="good">持有不死鳥之羽</li>' : ''}</ul>` : ''}
    ${['hp', 'atk', 'def', 'spd', 'crit', 'eva'].some(k => G.seeds[k]) ? `<p class="seeds">永久之種：${['hp', 'atk', 'def', 'spd', 'crit', 'eva'].filter(k => G.seeds[k]).map(k => `${STAT_NAMES[k]} +${G.seeds[k]}`).join('、')}</p>` : ''}
  </div>`, [['關閉', 1, 'primary']], 'wide', {cancel: 1});
}

// 現在不能用的原因（null 表示可以用）
function itemWhyNot(id, inBattle) {
  const it = ITEMS[id];
  if (inBattle) return B && !B.over ? itemBlock(id) : null;
  if (it.category === '特殊道具' && it.use === 'battle') return `${id}只能在戰鬥中使用`;
  if (it.category === '回復' && G.hp >= maxHp()) return '生命已滿';
  return null;
}
async function openInventory(inBattle) {
  if (!inBattle && busy) return null;
  while (true) {
    if (!G.inv.length) { await modal('<div class="inv"><h3>道具欄</h3><p class="desc">背包是空的。</p></div>', [['關閉', null, 'primary']], 'wide', {cancel: null}); return null; }
    const v = await modal(`<div class="inv"><h3>道具欄 <small>${G.inv.length} / 6 格</small></h3>
      <div class="inv-list">${G.inv.map((s, i) => { const why = itemWhyNot(s.id, inBattle); return `<button class="inv-item${why ? ' off' : ''}" data-use="${i}"${why ? ` data-tip="${esc(why)}"` : ''}>${spr(itemIcon(s.id), 2)}<span><b>${s.id}</b> ×${s.n}<small>${itemDesc(s.id)}</small></span><em>${why ? '不能用' : '使用'}</em></button>`; }).join('')}</div>
      ${inBattle ? '<p class="hint">使用道具不消耗回合，用完可以繼續行動。</p>' : '<p class="hint">標示「戰鬥中」的特殊道具只能在戰鬥裡使用。</p>'}</div>`,
      [['關閉', null, 'primary']], 'wide', {cancel: null});
    if (v == null) return null;
    if (inBattle) return v;
    await useItemOutside(v); refreshHud(); if (!busy && G && G.hp > 0) writeRun(null);
  }
}
document.addEventListener('click', e => { const s = e.target.closest('[data-use]'); if (s && modalResolve) modalResolve(+s.dataset.use); });

async function useItemOutside(idx) {
  const id = G.inv[idx].id, it = ITEMS[id];
  if (it.category === '回復') {
    if (G.hp >= maxHp()) { toast('生命已滿'); return; }
    removeAt(idx); const r = healPct(it.effect.heal_pct / 100, true); toast(`回復 ${r.healed} 生命`);
  } else if (it.category === '特殊道具') {
    if (it.use === 'battle') { toast(`${id}只能在戰鬥中使用`); return; }
    if (it.key === 'cure') {
      removeAt(idx); G.poison = null; clearBuffs(b => b.val < 0);
      const r = healPct(0.15, true); toast(`解除負面狀態，回復 ${r.healed} 生命`);
    } else if (it.key === 'teleport') {
      if (G.floor % 5 === 0 && G.step >= STEPS_PER_FLOOR - 2) { toast('前方就是頭目，傳送不過去'); return; }
      removeAt(idx); const res = applyFx([['progress', 3]]); toast(res.text.join('；') || '前進了 3 步');
    }
  } else if (it.category === '永久') {
    const stat = it.stat === '任選' ? await chooseStat() : it.stat;
    if (!stat) return;
    removeAt(idx); withMaxHpChange(() => { G.seeds[stat]++; }); toast(`${STAT_NAMES[stat]} 永久 +1 點`);
  }
}
async function chooseStat() {
  return modal('<div class="banner"><h3>女神之種</h3><p>選擇要提升的屬性（+1 點）</p></div>',
    ['hp', 'atk', 'def', 'spd', 'crit', 'eva'].map(k => [STAT_NAMES[k], k, 'opt']), 'center choice');
}

async function gameOver(mon) {
  AU.music(null); AU.lowHp(1); AU.sfx('playerDie'); vib(200);
  const rb = saveBest();
  clearRun();
  const cause = (B && B.cause) || '攻擊';
  // 死亡後這一局的存檔全部作廢
  for (let i = 1; i <= SAVE_SLOTS; i++) { const s = readSlot(i); if (s && s.G && s.G.saveTag === G.saveTag) try { localStorage.removeItem(saveKey(i)); } catch (e) {} }
  const cname = CHAR[G.cls].class_name, cls = G.cls, daily = G.daily;
  const prev = rb.clsBest, best = rb.newCls || !prev ? G.floor : prev.floor;
  // 死在頭目手上：死因下面一條細生命條
  const bossBar = mon.rank === '頭目' ? `<div class="ov-boss">${spr('mon:' + mon.name, fitScale('mon:' + mon.name, 20))}<div class="ov-bar"><i style="width:${Math.max(2, Math.round(100 * Math.max(0, mon.hp) / mon.maxHp))}%"></i></div></div>` : '';
  // 進度條：起點第 1 層，終點＝下一個地區的入口；第 51 層以後＝下一個頭目層
  const f = G.floor, end = f <= 50 ? Math.floor((f - 1) / 10) * 10 + 11 : Math.ceil(f / 5) * 5;
  const span = Math.max(1, end - 1), at = Math.min(1, (f - 1) / span), bAt = Math.min(1, (best - 1) / span);
  const endMon = end <= 50 ? MONS.filter(m => m.region === REGIONS[regionIdx(end)].name && m.rank === '頭目')[0] : null;
  const prog = `<div class="ov-prog" style="--at:${at}"><div class="ov-track"><i class="ov-fill"></i></div>
    <span class="ov-me${rb.newCls ? ' rec' : ''}" style="left:${at * 100}%"><b>${f}</b></span>
    ${rb.newCls ? '' : `<span class="ov-flag" style="left:${bAt * 100}%" title="${esc(cname)}最佳">⚑ ${best}${best > end ? ' →' : ''}</span>`}
    <span class="ov-end">${monPreview(endMon, 32, false)}<small>${end}</small></span></div>`;
  // 高光＋新點亮
  const lit = (G.newLit || []).slice(0, 5), more = (G.newLit || []).length > 5;
  const hl = G.hl ? `<span class="ov-hl">${G.hl.k === 'res' ? chainIco() : iconOf(G.hl.icon, fitScale(G.hl.icon.split('#')[0], 20))}<span style="color:${{myth: RARITY_COLOR['神話'], legend: RARITY_COLOR['傳說'], res: '#5fe0c8', boss: '#ffd34a'}[G.hl.k] || ''}">${esc(G.hl.text)}</span></span>` : '';
  const nl = lit.length ? `<span class="ov-lit">${lit.map(k => iconOf(k, fitScale(k.split('#')[0], 20))).join('')}${more ? '<b>…</b>' : ''}</span>` : '';
  const row = hl || nl ? `<div class="ov-row">${hl}${hl && nl ? '<i class="ov-sep"></i>' : ''}${nl}</div>` : '';
  const done = modal(`<div class="banner over"><h2>倒下了</h2><p class="cause">被${esc(mon.name)}的${esc(cause)}打倒</p>${bossBar}
    ${rb.newCls ? '<p class="new-rec">新紀錄</p>' : ''}${prog}${row}</div>`,
    [['同職業再來', 'again', 'primary'], ['換職業', 'cls'], ['回到標題', 'title']], 'center choice over-v');
  { const p = $('#modal-body .ov-prog'); if (p) p.onclick = () => p.classList.add('done'); }
  if (lit.length) setTimeout(() => AU.sfx('ding'), 1200);
  const v = await done;
  G = null; B = null; scene.mon = null;
  if (v === 'again') { show('scr-game'); await startRun(cls, daily); return; }
  if (v === 'title') { backToTitle(); return; }
  show('scr-class'); renderCarousel();
}


// ---------- 說明頁 ----------
const HELP_TABS = [['basic', '操作'], ['battle', '戰鬥'], ['class', '職業'], ['skill', '技能'], ['status', '狀態'], ['body', '體質'], ['weapon', '裝備'], ['acc', '飾品'], ['item', '道具'], ['event', '事件']];
function helpBody(tab) {
  const dl = rows => `<dl class="help-dl">${rows.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl>`;
  if (tab === 'basic') return dl([
    ['選路', '手機在畫面上往上、左、右滑動，或直接點下方的方向按鈕；電腦用方向鍵或 W、A、D。8 次選路為一層。不能往回走。'],
    ['路線預告', '三個方向按鈕寫著那條路會遇到什麼：戰鬥、精英（紅框）、事件、抉擇、暗商、頭目，戰鬥路線另外標出可能掉落的東西。走廊盡頭的光也用顏色提示。每次選路至少會有一條戰鬥路線。'],
    ['小視窗', '道具、說明、設定等視窗，點視窗外、按手機返回鍵或電腦 Esc 都能關閉。暗商視窗只能用「離開」或返回鍵關閉，避免誤觸。'],
    ['樓層', '每 5 層的最後一步是頭目，只能直走；第 3、6、9…層會在某一步遇到暗商。每過一層回復部分生命。'],
    ['裝備', '武器、防具、飾品各一格。撿到裝備時可以比較後換上或換成金幣。非本職武器的技能效果較弱。'],
    ['道具欄', '6 格，同種道具只佔一格、最多 5 個，點哪一格就用哪一格。'],
    ['存檔', '設定裡可以存檔、讀取，共 3 格，只能在探索時使用。每一步的結果在選路時就決定了，重新讀檔也一樣；倒下後這一局的存檔會作廢。'],
    ['每日迷宮', '標題畫面的「每日迷宮」用當天日期決定路線，同一天每次挑戰的迷宮都一樣。'],
    ['狀態標籤', '生命條與敵人名稱下方的小標籤，電腦滑鼠移上去、手機按住，就會顯示效果。'],
  ]);
  if (tab === 'battle') return dl([
    ['行動順序', '速度決定行動條累積快慢，畫面下方顯示接下來的出手順序。'],
    ['攻擊／技能', '每回合選一個。技能有冷卻，冷卻整局共通、跨戰鬥延續；技能 1 開局就有，技能 2、絕招隨樓層解鎖。'],
    ['防禦', '到你下一次行動前受到的傷害減半，並讓技能冷卻多減 1。防禦中擋下蓄力重擊或強力攻擊算「完美防禦」，傷害更低並削減敵人破防值。部分飾品會把防禦換成別的動作。手機往下滑、電腦按 S 或 ↓ 也能防禦。'],
    ['道具', '戰鬥中使用道具不消耗回合，用完可以繼續行動。'],
    ['意圖預告', '敵人下一步要做什麼會先顯示出來。看到蓄力、強力攻擊時，可以防禦、打斷或先下手。預估傷害足以打倒你時，意圖框會變紅並寫「致命」；超過一半生命時變黃，手上有藥水時道具按鈕會發亮。'],
    ['久戰', '一場戰鬥拖得太久，雙方的攻擊都會越來越痛，畫面邊緣會泛紅。'],
    ['蓄力', '所有怪物都可能蓄力：蓄力那次不攻擊，下一次行動會重擊。'],
    ['特殊技能', '精英與頭目的特殊技能會在第一次行動就發動，之後固定間隔再發動。'],
    ['連擊', '每打中一段 +1 層（多段技能每段都算，反擊、追擊也算）。每層加成與上限依職業：騎士、法師、聖女、魔女每層 +10%、最多 10 層；劍士、盜賊、狂戰士、劍姬、遊俠每層 +5%、最多 20 層；武鬥家每層 +2.5%、最多 40 層。最多都是 +100%。被攻擊命中就中斷（防禦中被打也會中斷），閃避、格擋、中毒、灼燒不算。'],
    ['弱點與破防', '打中體質弱點傷害 ×1.4，打到抗性 ×0.7。打中弱點、使用技能、完美防禦都會削減破防值，歸零時敵人破防：跳過下一次行動，期間受到的傷害 ×2。'],
  ]);
  if (tab === 'class') {
    const order = G ? [G.cls, ...CLASSES.filter(c => c !== G.cls)] : CLASSES;
    return '<p class="hint">任何職業都能用任何武器；用自己職業的武器，技能才能發揮完整效果。</p>' + order.map(c => {
      const ch = CHAR[c], s = ch.base_stats;
      return `<h4 class="help-h">${ch.class_name}<small> ${ch.hero}${G && c === G.cls ? '（目前）' : ''}</small></h4>` + dl([
        ['介紹', ch.desc],
        ['武器', `${ch.weapon_type}・${DMG_NAMES[CLASS_DMG[c] || 'slash']}傷害`],
        ['初始能力', ['hp', 'atk', 'def', 'spd', 'crit', 'eva'].map(k => `${STAT_NAMES[k]} ${s[k]}${k === 'crit' || k === 'eva' ? '%' : ''}`).join('、')],
        [`被動<small>${ch.passive.name}</small>`, ch.passive.effect],
        ['技能', SKILLS[c].map((k, i) => `<b>${k.name}</b>：${SKILL_BRIEF[c + i]}`).join('<br>')],
      ]);
    }).join('');
  }
  if (tab === 'skill') {
    const order = G ? [G.cls, ...CLASSES.filter(c => c !== G.cls)] : CLASSES;
    return `<p class="hint">傷害 ＝ 你的攻擊 × 技能倍率 × 防禦減免 × 浮動（0.9～1.1）。防禦減免 ＝ 1 − 敵方防禦 ÷（敵方防禦 ＋ 50）。爆擊時 ×1.5。技能傷害另外整體 ×1.3（下面列的是原始倍率）。用非本職武器時，技能倍率與效果 ×0.75。另外會乘上連擊、體質弱點、破防等加成。</p>` +
      order.map(c => `<h4 class="help-h">${CHAR[c].class_name}${G && c === G.cls ? '（目前）' : ''}</h4>` +
        dl(SKILLS[c].map((s, i) => [`${s.name}<small>${unlockText(i)}・冷卻 ${s.cd}</small>`, `${SKILL_BRIEF[c + i]}<br><span class="formula">${s.text}</span>`])) +
        `<p class="hint">被動・${CHAR[c].passive.name}：${CHAR[c].passive.effect}</p>`).join('');
  }
  if (tab === 'weapon') return dl([
      ['熔煉', '掉落同一類的新裝備時，可以把新的吃掉，讓身上這件變強，圖示下面的刻痕多亮一格。九格全亮就是最好，裝備外圈會發出熔鐵的光。飾品熔煉保證主數值變高。'],
      ['刻痕', '暗金色的是掉落時就有的，亮金色的是熔煉加上去的。'],
      ['名字的顏色', '從灰、綠、藍、紫、橘到紅，越後面越好。'],
    ]) + '<p class="hint">任何職業都能拿任何武器，非本職武器的技能效果 ×0.75。第 20 階的神話武器各有一個特殊效果，這個效果不受非本職影響，可以拿來跟其他職業混搭。</p>' +
    dl(CLASSES.map(c => [`${WEAPON[c][19].name}<small>${CHAR[c].weapon_type}・${MYTHIC[c].name}</small>`, MYTHIC[c].text]));
  if (tab === 'event') return dl([
    ['一般事件', '走到某一步時自動發生，分好事與壞事。'],
    ['好事分級', GOOD_TIER.join(' → ') + '，越後面越少見、效果越大。'],
    ['壞事分級', BAD_TIER.join(' → ') + '，越後面越少見、後果越嚴重。'],
    ['抉擇事件', '給你三個選項，選完才揭曉結果。有些會標上可疑、危險或命運，越後面賭得越大。'],
    ['持續時間', '「數步」為接下來 3 步；「本層內」到這層結束；「長時間」到打完一場精英或頭目戰；「下一場戰鬥」到下一場戰鬥結束。'],
  ]);
  if (tab === 'status') return dl(Object.entries({
    中毒: TIPS.poison, 灼燒: TIPS.burn, '凍結／暈眩': TIPS.freeze, 減速: TIPS.slow, 詛咒: TIPS.cursed, 護盾: TIPS.shield, 破防: TIPS.broken,
    防禦中: TIPS.guard, 格擋: TIPS.parry, 煙幕: TIPS.smoke, 見切: TIPS.mikiri, 狂怒: TIPS.rage, 鏡盾: TIPS.mirror, 不屈: TIPS.unyield,
    連擊: TIPS.combo, 加速: TIPS.haste, 慈悲: TIPS.mercy, 回響: TIPS.echo, 痛苦轉嫁: TIPS.pain, 不死鳥之羽: TIPS.phoenix,
  }).map(([k, v]) => [k, v.replace(/^[^：]+：/, '')]));
  if (tab === 'body') return `<p class="hint">法師、聖女、魔女是魔法傷害，其他職業是斬擊傷害；中毒、灼燒是持續傷害。附魔道具可以改變傷害類型，但效果比本職稍弱。</p>` +
    dl(Object.keys(BODY).map(b => [b, bodyTip(b).replace(/^[^：]+：/, '')]));
  if (tab === 'acc') return CLASSES.map(c => `<h4 class="help-h">${CHAR[c].class_name}</h4>` +
    dl(ACCS.filter(a => a.class_id === c).map(a => [`${a.style}<small>${a.name}</small>`, a.affix]))).join('') +
    '<p class="hint">飾品任何職業都能裝備；非本職時，跟技能有關的效果無效，其餘效果較弱。打倒第 5 層頭目後開放第二個飾品欄，兩件一起生效；會改掉防禦的飾品一次只能帶一件。</p><p class="hint">共鳴：某些兩件飾品一起帶，會多出一個效果，飾品圖示和狀態列會亮青綠色；卡片上的青綠鍊環表示這件會和身上的某件起反應。發現過的組合記在圖鑑。</p>';
  if (tab === 'item') {
    const SP = {stun: '打斷敵人的蓄力或強力攻擊，讓牠跳過下一次行動（頭目只會被打斷）。', escape: '逃離戰鬥，沒有掉落；頭目戰不能用。',
      fire: '造成無視防禦的火焰傷害，並讓敵人灼燒。', ice: '凍結敵人；精英可能抵抗、頭目免疫，這時改為減速。', cure: '解除所有負面狀態並回復少量生命。',
      mirror: '下一次受到的攻擊完全反彈給敵人。', hourglass: '所有技能冷卻歸零。', berserk: '這場戰鬥攻擊上升，但受到的傷害也增加。',
      lucky: '這場戰鬥獲勝時，掉落更好、金幣更多。', teleport: '在本層直接前進幾步（不會跳過頭目）。',
      ench_slash: '這場戰鬥的攻擊改為斬擊傷害（比本職稍弱）。', ench_magic: '這場戰鬥的攻擊改為魔法傷害（比本職稍弱）。', ench_dot: '這場戰鬥每次攻擊都讓敵人中毒。'};
    const USE = {battle: '戰鬥中', any: '隨時', explore: '探索時'};
    return dl(DATA.items.items.map(i => {
      if (i.category === '回復') return [i.id, `回復${i.id === '大藥水' ? '大量' : i.id === '中藥水' ? '中量' : '少量'}生命；聖女使用效果加倍。`];
      if (i.category === '特殊道具') return [`${i.id}<small>${USE[i.use]}・${i.rarity}</small>`, SP[i.key]];
      if (i.id === '女神之種') return [i.id, '任選一個能力永久提升。'];
      if (i.category === '永久') return [i.id, `${STAT_NAMES[i.stat]}永久提升。`];
      return [i.id, '倒下時自動復活一次；只能從事件取得。'];
    }));
  }
  return '';
}
async function openHelp() {
  let tab = 'basic';
  while (true) {
    const v = await modal(`<div class="help"><h3>說明</h3><div class="help-tabs" role="tablist">${HELP_TABS.map(([k, n]) => `<button class="help-tab${k === tab ? ' on' : ''}" role="tab" aria-selected="${k === tab}" data-help="${k}">${n}</button>`).join('')}</div><div class="help-body">${helpBody(tab)}</div></div>`, [['返回', 0, 'primary']], 'wide', {cancel: 0});
    if (typeof v === 'string' && v.startsWith('help:')) { tab = v.slice(5); continue; }
    return;
  }
}
document.addEventListener('click', e => { const t = e.target.closest('[data-help]'); if (t && modalResolve) modalResolve('help:' + t.dataset.help); });

// ============ 設定、存檔、讀取 ============
const SAVE_SLOTS = 3;
const saveKey = i => 'em-save-' + i;
// ---------- 中斷自動存（em-run，一格，不佔手動 3 格） ----------
// pending：{step: 方向, choice: 抉擇選項} 這一步走到一半；{drop: {items, gear, head}} 掉落視窗還沒選完
const RUN_KEY = 'em-run';
let RESUME = null;
function writeRun(pending) {
  if (!G) return;
  try { localStorage.setItem(RUN_KEY, JSON.stringify({v: 1, time: Date.now(), rng: RNG_S, pending: pending || null, G})); } catch (e) {}
}
function patchRun(p) {
  try { const r = JSON.parse(localStorage.getItem(RUN_KEY) || 'null'); if (!r || !r.pending) return; Object.assign(r.pending, p); localStorage.setItem(RUN_KEY, JSON.stringify(r)); } catch (e) {}
}
function readRun() { try { const r = JSON.parse(localStorage.getItem(RUN_KEY) || 'null'); return r && r.G && r.G.hp > 0 ? r : null; } catch (e) { return null; } }
function clearRun() { try { localStorage.removeItem(RUN_KEY); } catch (e) {} }
// 切到背景時把目前的局存起來（不在一步之中時）
function idleSave() { if (G && !busy && G.hp > 0 && !$('#scr-game').hidden && !(B && !B.over)) writeRun(null); }
document.addEventListener('visibilitychange', () => { if (document.hidden) idleSave(); });
window.addEventListener('pagehide', idleSave);
async function continueRun() {
  const R = readRun(); if (!R) return false;
  newGame(R.G.name, R.G.cls, R.G.daily);
  Object.assign(G, R.G);
  if (R.G.regionOrder === undefined) G.regionOrder = null;
  if (R.G.firstWpn === undefined) G.firstWpn = G.floor > 1 || G.step > 1;   // 舊存檔：已經走過的局不再給首戰武器
  normalizeInv();
  RNG_S = R.rng >>> 0;
  B = null; busy = false; scene.mon = null; scene.ev = null; scene.monDead = 0;
  playerName = G.name;
  show('scr-game'); setMode('explore'); refreshHud();
  const p = R.pending;
  if (p && p.drop) {
    busy = true;
    try {
      await finishLoot(p.drop.items || [], p.drop.gear || [], p.drop.head || '');
      if (G && G.hp > 0) await afterStep();
      if (G && G.hp > 0) writeRun(null);
    } finally { busy = false; refreshHud(); }
  } else if (p && p.step) {
    RESUME = {choice: p.choice};
    await go(p.step);
    RESUME = null;
  }
  return true;
}
// ---------- 圖鑑（em-codex：和存檔分開，死了不刪；也是預告「遇過／沒遇過」的依據） ----------
let CODEX = null;
function codexData() {
  if (!CODEX) { try { CODEX = JSON.parse(localStorage.getItem('em-codex') || '{}') || {}; } catch (e) { CODEX = {}; } }
  for (const k of ['mon', 'ev', 'acc', 'myth', 'res', 'resq']) CODEX[k] = CODEX[k] || {};   // resq：在卡片上看過「？」的共鳴（記下看到的那件）
  return CODEX;
}
function codexHas(cat, key) { return !!codexData()[cat][key]; }
// 新點亮的記在這局（死亡畫面結算一次），局中不跳任何提示
function codexAdd(cat, key, icon) {
  const c = codexData(); if (c[cat][key]) return false;
  c[cat][key] = 1; try { localStorage.setItem('em-codex', JSON.stringify(c)); } catch (e) {}
  if (G && icon) (G.newLit = G.newLit || []).push(icon);
  return true;
}
// 圖示代號：'key' 或 'key#frame'
function iconOf(spec, scale) { const [k, f] = String(spec).split('#'); return spr(k, scale, +f || 0); }
function codexGear() {
  if (!G) return;
  for (const a of accList()) codexAdd('acc', String(a.idx), 'misc:acc' + a.idx);
  if (G.weapon && (G.weapon.tier === 20 || G.weapon.myth)) codexAdd('myth', G.weapon.cls, 'wstrip:' + G.weapon.cls + '#' + (G.weapon.tier - 1));
}
// 沒遇過的剪影：深灰紫填色＋1px 古銅外框（透明度門檻拉高、去掉零散點）
const SIL = {};
function silhouette(key, scale = 1, frame = 0) {
  const a = DATA.atlas[key]; if (!a) return '';
  let [x, y, w, h] = a; if (key.startsWith('wstrip:')) { x += frame * 32; w = 32; }
  const id = key + '#' + frame;
  if (SIL[id] === undefined) {
    SIL[id] = null;
    try {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      g.drawImage(ATLAS, x, y, w, h, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h), px = d.data, on = new Uint8Array(w * h), keep = new Uint8Array(w * h);
      const at = (X, Y, arr) => X >= 0 && Y >= 0 && X < w && Y < h && arr[Y * w + X];
      for (let i = 0; i < w * h; i++) on[i] = px[i * 4 + 3] > 160 ? 1 : 0;
      for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) if (on[Y * w + X]) keep[Y * w + X] = (at(X + 1, Y, on) + at(X - 1, Y, on) + at(X, Y + 1, on) + at(X, Y - 1, on)) >= 2 ? 1 : 0;
      for (let Y = 0; Y < h; Y++) for (let X = 0; X < w; X++) {
        const i = Y * w + X, o = i * 4;
        if (!keep[i]) { px[o + 3] = 0; continue; }
        const edge = !(at(X + 1, Y, keep) && at(X - 1, Y, keep) && at(X, Y + 1, keep) && at(X, Y - 1, keep) && at(X + 2, Y, keep) && at(X - 2, Y, keep) && at(X, Y + 2, keep) && at(X, Y - 2, keep));   // 外框 2 格
        const col = edge ? [0xb0, 0x92, 0x58] : [0x4b, 0x3f, 0x63];
        px[o] = col[0]; px[o + 1] = col[1]; px[o + 2] = col[2]; px[o + 3] = 255;
      }
      g.putImageData(d, 0, 0); SIL[id] = c.toDataURL();
    } catch (e) {}
  }
  if (!SIL[id]) return spr(key, scale, frame, 'sil-off');
  return `<img class="spr sil" src="${SIL[id]}" style="width:${w * scale}px;height:${h * scale}px" alt="">`;
}
// 遇過＝原圖壓暗；沒遇過＝剪影
function preview(seen, key, scale = 1, frame = 0) { return seen ? spr(key, scale, frame, 'dim25') : silhouette(key, scale, frame); }
const fitScale = (key, px) => { const a = DATA.atlas[key]; return a ? px / Math.max(key.startsWith('wstrip:') ? 32 : a[2], a[3]) : 1; };
// 9×9 青綠鍊環（共鳴）；q＝中間換成「？」
// 鍊環：兩個斜扣的橢圓環（11×7），左環在第一個交叉壓在上面；「？」版右環換成問號
function chainIco(q, gray) {
  return `<svg class="chain" viewBox="0 0 11 7" width="22" height="14" shape-rendering="crispEdges" aria-hidden="true">${(q
    ? '<path fill="#5fe0c8" d="M0 1h1v1h-1zM0 2h1v1h-1zM0 3h1v1h-1zM1 0h1v1h-1zM1 4h1v1h-1zM2 0h1v1h-1zM2 4h1v1h-1zM3 0h1v1h-1zM3 4h1v1h-1zM4 0h1v1h-1zM4 4h1v1h-1zM5 1h1v1h-1zM5 2h1v1h-1zM5 3h1v1h-1z"/><path fill="#8a7aa0" d="M6 1h1v1h-1zM7 0h1v1h-1zM8 0h1v1h-1zM8 4h1v1h-1zM8 6h1v1h-1zM9 0h1v1h-1zM9 3h1v1h-1zM10 1h1v1h-1zM10 2h1v1h-1z"/>'
    : '<path fill="#5fe0c8" d="M0 1h1v1h-1zM0 2h1v1h-1zM0 3h1v1h-1zM1 0h1v1h-1zM1 4h1v1h-1zM2 0h1v1h-1zM2 4h1v1h-1zM3 0h1v1h-1zM3 4h1v1h-1zM4 0h1v1h-1zM5 1h1v1h-1zM5 2h1v1h-1zM5 3h1v1h-1z"/><path fill="#3fb09c" d="M4 3h1v1h-1zM4 4h1v1h-1zM4 5h1v1h-1zM5 6h1v1h-1zM6 6h1v1h-1zM7 2h1v1h-1zM7 6h1v1h-1zM8 2h1v1h-1zM8 6h1v1h-1zM9 2h1v1h-1zM9 6h1v1h-1zM10 3h1v1h-1zM10 4h1v1h-1zM10 5h1v1h-1z"/>').replace(/fill="#[0-9a-f]+"/g, m => gray ? 'fill="#4a4058"' : m)}</svg>`;
}
const accIdx = name => ACCS.findIndex(a => a.name === name);
const CODEX_TABS = [['mon', '怪物'], ['ev', '事件'], ['acc', '飾品'], ['myth', '頂級武器'], ['res', '共鳴']];
function codexBody(tab) {
  const c = codexData();
  let items = [], body = '';
  if (tab === 'mon') {
    items = MONS.map(m => c.mon[m.name]);
    body = `<div class="cx-grid">${MONS.map(m => { const k = 'mon:' + m.name, sc = fitScale(k, 40);
      return `<div class="cx-cell">${c.mon[m.name] ? spr(k, sc) : silhouette(k, sc)}<span>${c.mon[m.name] ? esc(m.name) : '？？？'}</span></div>`; }).join('')}</div>`;
  } else if (tab === 'ev') {
    const all = [...EVENTS, ...CHOICES];
    items = all.map(e => c.ev[e.id]);
    body = `<ul class="cx-list">${all.map(e => `<li class="${c.ev[e.id] ? '' : 'off'}">${c.ev[e.id] ? esc(e.name) : '？？？'}</li>`).join('')}</ul>`;
  } else if (tab === 'acc') {
    items = ACCS.map((a, i) => c.acc[i]);
    body = `<div class="cx-grid">${ACCS.map((a, i) => `<div class="cx-cell">${c.acc[i] ? spr('misc:acc' + i, 1.25) : silhouette('misc:acc' + i, 1.25)}<span>${c.acc[i] ? esc(a.name) : '？？？'}</span></div>`).join('')}</div>`;
  } else if (tab === 'myth') {
    items = CLASSES.map(k => c.myth[k]);
    body = `<div class="cx-grid">${CLASSES.map(k => `<div class="cx-cell">${c.myth[k] ? spr('wstrip:' + k, 1.25, 19) : silhouette('wstrip:' + k, 1.25, 19)}<span>${CHAR[k].class_name}</span></div>`).join('')}</div>`;
  } else {
    items = RESONANCES.map(r => c.res[r.id]);
    body = `<ul class="cx-res">${RESONANCES.map(r => c.res[r.id]
      ? `<li><span class="cx-pair">${spr('misc:acc' + accIdx(r.a), 1)}${chainIco()}${spr('misc:acc' + accIdx(r.b), 1)}</span><span><b>${r.name}</b><small>${r.a}＋${r.b}${r.cls ? `・只有${CHAR[r.cls].class_name}` : ''}</small><small>${r.text}</small></span></li>`
      : c.resq[r.id] != null
      ? `<li class="off"><span class="cx-pair cx-q">${spr('misc:acc' + c.resq[r.id], 1)}${chainIco(true, true)}？</span><span><b>？？？</b></span></li>`
      : `<li class="off"><span class="cx-pair cx-q">？${chainIco(true, true)}？</span><span><b>？？？</b></span></li>`).join('')}</ul>`;
    return `<div class="cx-bar seg">${RESONANCES.map(r => `<i class="${c.res[r.id] ? 'on' : ''}"></i>`).join('')}</div>${body}`;   // 15 小段，發現的亮青綠
  }
  const pct = items.length ? items.filter(Boolean).length / items.length : 0;
  return `<div class="cx-bar"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>${body}`;
}
async function openCodex() {
  let tab = 'mon';
  while (true) {
    const v = await modal(`<div class="help codex"><h3>圖鑑</h3><div class="help-tabs cx-tabs" role="tablist">${CODEX_TABS.map(([k, n]) => `<button class="help-tab${k === tab ? ' on' : ''}" role="tab" aria-selected="${k === tab}" data-help="cx:${k}">${n}</button>`).join('')}</div><div class="help-body">${codexBody(tab)}</div></div>`, [['返回', 0, 'primary']], 'wide', {cancel: 0});
    if (typeof v === 'string' && v.startsWith('help:cx:')) { tab = v.slice(8); continue; }
    return;
  }
}
function readSlot(i) { try { return JSON.parse(localStorage.getItem(saveKey(i)) || 'null'); } catch (e) { return null; } }
function hasAnySave() { for (let i = 1; i <= SAVE_SLOTS; i++) if (readSlot(i)) return true; return false; }
function fmtTime(t) { const d = new Date(t), p = n => String(n).padStart(2, '0'); return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`; }
function slotText(i) {
  const s = readSlot(i);
  return s ? `${i}．${s.name}・${s.cls}・地下 ${s.floor} 層（${fmtTime(s.time)}）` : `${i}．（空）`;
}
// 選擇存檔欄位；回傳 1～3 或 null
async function pickSlot(title) {
  const btns = [];
  for (let i = 1; i <= SAVE_SLOTS; i++) btns.push([slotText(i), i, 'opt slot-btn']);
  btns.push(['返回', 0]);
  const v = await modal(`<div class="banner"><h3>${title}</h3><p class="hint">存檔只保存在這台裝置上。</p></div>`, btns, 'center choice', {cancel: 0});
  return v || null;
}
function saveGame(i) {
  try {
    localStorage.setItem(saveKey(i), JSON.stringify({v: 1, time: Date.now(), name: G.name, cls: CHAR[G.cls].class_name, floor: G.floor, G}));
    return true;
  } catch (e) { return false; }
}
function loadGame(i) {
  const s = readSlot(i); if (!s || !s.G) return false;
  newGame(s.G.name, s.G.cls);
  Object.assign(G, s.G);        // 以新局的預設值補齊舊存檔缺少的欄位
  if (s.G.regionOrder === undefined) G.regionOrder = null;   // 舊存檔：地區照原本的順序
  if (s.G.slot2 === undefined && G.floor > 5) G.slot2 = true;   // 舊存檔：已過第 5 層頭目就開放第二個飾品欄
  if (s.G.firstWpn === undefined) G.firstWpn = G.floor > 1 || G.step > 1;
  normalizeInv();
  B = null; busy = false; scene.mon = null; scene.ev = null; scene.monDead = 0;
  playerName = G.name;
  show('scr-game'); setMode('explore'); refreshHud();
  $('#log').textContent = `讀取存檔：地下 ${G.floor} 層`;
  writeRun(null);
  return true;
}
async function doSave() {
  const i = await pickSlot('存檔'); if (!i) return;
  if (readSlot(i)) {
    const ok = await modal(`<div class="banner"><h3>覆蓋存檔？</h3><p>${esc(slotText(i))}</p></div>`, [['覆蓋', 1, 'primary'], ['取消', 0]], 'center', {cancel: 0});
    if (!ok) return;
  }
  toast(saveGame(i) ? `已存到欄位 ${i}` : '存檔失敗：這個環境不允許保存資料');
}
async function doLoad(fromTitle) {
  const i = await pickSlot('讀取'); if (!i) return false;
  if (!readSlot(i)) { toast('這個欄位是空的'); return false; }
  if (!fromTitle) {
    const ok = await modal('<div class="banner"><h3>讀取存檔？</h3><p>目前這一局會換成存檔裡的那一局。</p></div>', [['讀取', 1, 'primary'], ['取消', 0]], 'center', {cancel: 0});
    if (!ok) return false;
  }
  if (!loadGame(i)) { toast('存檔損毀，無法讀取'); return false; }
  toast(`已讀取欄位 ${i}`);
  return true;
}
function backToTitle() {
  G = null; B = null; busy = false; scene.mon = null; scene.ev = null;
  $('#title-load').hidden = !hasAnySave();
  renderTitleBest(); renderTitleRun();
  AU.lowHp(1); AU.music('title');
  show('scr-title');
}
// 聲音設定：音樂、音效音量，靜音，震動；戰鬥中也能調
async function openSound() {
  const row = (k, label) => `<label class="snd-row"><span>${label}</span><input type="range" min="0" max="100" step="5" data-k="${k}" value="${SETTINGS[k]}"><b>${SETTINGS[k]}</b></label>`;
  const tog = (k, label) => `<label class="snd-row tog"><span>${label}</span><input type="checkbox" data-k="${k}" ${SETTINGS[k] ? 'checked' : ''}></label>`;
  const p = modal(`<div class="banner snd"><h3>聲音與畫面</h3>${row('music', '音樂')}${row('sfx', '音效')}${tog('mute', '靜音')}${tog('vibrate', '震動')}${tog('shake', '畫面晃動')}</div>`, [['完成', 0, 'primary']], 'center', {cancel: 0});
  document.querySelectorAll('#modal-body input').forEach(el => {
    el.oninput = () => {
      const k = el.dataset.k;
      if (el.type === 'checkbox') SETTINGS[k] = el.checked; else { SETTINGS[k] = +el.value; el.nextElementSibling.textContent = el.value; }
      saveSettings();
      if (k === 'sfx') AU.sfx('tap');
      if (k === 'vibrate' && el.checked) vib(30);
    };
    el.onchange = el.oninput;
  });
  await p;
}
async function openSettings() {
  if (!G || !$('#modal').hidden) return;
  if (B && !B.over) {   // 戰鬥中：只能看說明
    while (true) {
      const v = await modal('<div class="banner"><h3>設定</h3><p class="hint">戰鬥中不能存檔、讀取或回到標題。</p></div>', [['聲音與畫面', 'sound', 'opt'], ['說明', 'help', 'opt'], ['關閉', 0, 'primary']], 'center choice', {cancel: 0});
      if (v === 'sound') { await openSound(); continue; }
      if (v === 'help') { await openHelp(); continue; }
      return;
    }
  }
  if (busy) { toast('事件進行中，請稍候'); return; }
  busy = true;
  try {
    while (true) {
      const v = await modal('<div class="banner"><h3>設定</h3></div>', [['存檔', 'save', 'opt'], ['讀取', 'load', 'opt'], ['聲音與畫面', 'sound', 'opt'], ['說明', 'help', 'opt'], ['回到標題', 'title', 'opt'], ['關閉', 0, 'primary']], 'center choice', {cancel: 0});
      if (v === 'sound') { await openSound(); continue; }
      if (v === 'save') { await doSave(); continue; }
      if (v === 'load') { if (await doLoad(false)) return; continue; }
      if (v === 'help') { await openHelp(); continue; }
      if (v === 'title') { writeRun(null); backToTitle(); return; }   // 這一局會自動留著，標題畫面可以繼續
      return;
    }
  } finally { busy = false; }
}

// ============ 戰鬥介面（給 battle.js 呼叫） ============
let actResolve = null;
// 打擊分級：停頓（ms）、閃色、火花數與顏色、晃動 [px, ms]、震動
const HIT_TIER = {
  resist: {f: 30, col: '#9a9a9a', sp: 0, v: 8},
  normal: {f: 45, col: '#ffffff', sp: 4, v: 12},
  weak: {f: 60, col: '#ff9a3c', sp: 8, spc: '#ff9a3c', v: 18},
  crit: {f: 80, col: '#fff35c', sp: 12, spc: '#fff35c', sh: [2, 100], v: 25},
  weakcrit: {f: 95, col: '#fff35c', sp: 12, spc: '#ffb060', sh: [2, 100], v: 28},
  brkhit: {f: 130, col: '#c58bff', sp: 0, sh: [3, 150], v: 40},
};
function motionOk() { return SETTINGS.shake !== false && !(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); }
// 只晃戰鬥畫面本身：A、−0.6A、+0.3A、0；你打人上下晃，被打左右晃
function shakeView(px, ms, axis = 'x') {
  if (window.__fast || !motionOk()) return;
  const v = $('#view'); if (!v || !v.animate) return;
  const tf = n => axis === 'y' ? `translateY(${n}px)` : `translateX(${n}px)`;
  v.animate([{transform: tf(0)}, {transform: tf(px)}, {transform: tf(-0.6 * px)}, {transform: tf(0.3 * px)}, {transform: tf(0)}], {duration: ms, easing: 'linear'});
}
// 被打時畫面邊緣紅閃（不閃全畫面）
function edgeFlash(w, ms, col) {
  const e = $('#edge'); if (!e || window.__fast) return;
  const c = col || (w >= 4 ? '#ff1a1a' : '#c8102e'), glow = col ? 'rgba(255,204,51,.6)' : w >= 4 ? 'rgba(255,26,26,.7)' : 'rgba(200,16,46,.55)';
  e.style.boxShadow = `inset 0 0 0 ${w}px ${c}, inset 0 0 ${w >= 4 ? 40 : 30}px ${glow}`;
  if (e.animate) e.animate([{opacity: 1}, {opacity: 0}], {duration: ms, easing: 'ease-out', fill: 'forwards'});
}
// ---------- 傷害數字：五條道（H 怪物頭上、T 更上面、S 怪物兩側、P 你的左下、C 正中央） ----------
const DN = {H: [], T: [], S: [], P: [], C: []}, DN_CAP = {H: 5, T: 1, S: 4, P: 3, C: 1};
let dnH = 0, dnSide = 0, dnLastAct = -1;
const DN_STATUS_BLOCK = new Set(['格擋', '完全擋下', '天使擋下', '結界擋下', '反彈']);
function dnNum(v) { const n = Math.round(+v); return n >= 10000 ? n.toLocaleString('en-US') : String(n); }
function dnKind(u, text, cls, o) {
  const isNum = typeof text === 'number' || /^\d+$/.test(String(text));
  const c = String(cls || '');
  if (!u.isP) {
    if (o.tier) return {lane: 'H', kind: o.tier};
    if (text === '破防！') return {lane: 'T', kind: 'brkword'};
    if (c.includes('miss')) return {lane: 'H', kind: 'miss'};
    if (c.includes('res')) return {lane: 'S', kind: 'res'};
    if (c === 'poison') return {lane: 'S', kind: 'poison'};
    if (c === 'burn') return {lane: 'S', kind: 'burn'};
    if (c === 'holy') return {lane: 'S', kind: 'holy'};
    if (c === 'pain') return {lane: 'S', kind: 'pain'};
    if (c === 'heal') return {lane: 'S', kind: 'eheal'};
    if (c === 'shield') return {lane: 'S', kind: 'shield'};
    if (isNum) return {lane: 'S', kind: 'reflect'};
    return {lane: 'S', kind: 'status'};
  }
  if (c === 'guardw') return {lane: 'C', kind: 'perfect'};
  if (c.includes('miss')) return {lane: 'C', kind: 'dodge'};
  if (DN_STATUS_BLOCK.has(text)) return {lane: 'C', kind: 'block'};
  if (c === 'heal') return {lane: 'P', kind: 'heal'};
  if (c.includes('res')) return {lane: 'P', kind: 'res'};
  if (c === 'poison' || c === 'burn') return {lane: 'P', kind: 'pdot', ex: c === 'poison' ? 'pz' : 'bz'};
  if (isNum && c === 'crit') return {lane: 'P', kind: 'ecrit'};
  if (isNum && o.dot) return {lane: 'P', kind: 'pdot'};
  if (isNum) return {lane: 'P', kind: 'hurt'};
  return {lane: 'P', kind: 'status'};
}
const DN_PX = {resist: 16, normal: 24, weak: 24, crit: 32, weakcrit: 32, brkhit: 32, brkword: 24, miss: 15, poison: 16, burn: 16, holy: 16, pain: 16, eheal: 16, reflect: 16, shield: 15, status: 15, res: 16, perfect: 24, dodge: 20, block: 20, heal: 16, pdot: 16, hurt: 24, ecrit: 32};
const DN_MS = {resist: 900, normal: 1000, weak: 1100, crit: 1300, weakcrit: 1300, brkhit: 1400, brkword: 1200, miss: 800, poison: 900, burn: 900, holy: 900, pain: 900, eheal: 1000, reflect: 900, shield: 800, status: 1000, res: 1000, perfect: 1000, dodge: 1000, block: 1000, heal: 1000, pdot: 900, hurt: 1000, ecrit: 1200};
let dnPerfectT = -1e9;
function dnFloat(u, text, cls, o = {}) {
  const snd = {'落空': 'miss', '暈眩': 'clang', '連擊中斷': 'comboBreak'}[text];
  if (snd) AU.sfx(snd);
  if (text === '破防！') AU.sfx('shatter', {duck: o.duck !== false});
  if (text === '完美防禦') { AU.sfx('perfect'); dnPerfectT = performance.now(); }
  const box = $('#floats'); if (!box) return;
  const k = dnKind(u, text, cls, o);
  let {lane, kind} = k;
  const cl = ['dn', 'k-' + kind]; if (k.ex) cl.push(k.ex);
  let px = DN_PX[kind] || 16, ms = DN_MS[kind] || 1000;
  const isNum = typeof text === 'number' || /^\d+$/.test(String(text));
  let label = isNum ? dnNum(text) : String(text);
  const now = performance.now();
  if (kind === 'heal') {
    const amt = +String(text).replace('+', '') || 0;
    if (u.maxHp && amt >= u.maxHp * 0.1) { cl.push('hb'); px = 24; }
    if (u.isP) { const s = px > 16 ? 'heal' : 'healSoft'; if (now - dnPerfectT < 150) setTimeout(() => AU.sfx(s), 90); else AU.sfx(s); }   // 跟完美防禦聲錯開一點
    // 吸血：300ms 內的回復合併成一個數字
    const last = DN.P.find(x => x.kind === 'heal' && now - x.t < 300);
    if (last && amt) { last.amt += amt; last.inner.textContent = '+' + dnNum(last.amt); return; }
    label = '+' + dnNum(amt);
  }
  if (kind === 'hurt' && ((u.maxHp && +text >= u.maxHp * 0.25) || o.heavy)) { cl.push('hb'); px = 32; ms = 1200; }
  if (kind === 'eheal') label = '+' + dnNum(String(text).replace('+', ''));
  if (isNum && (kind === 'hurt' || kind === 'ecrit' || kind === 'pdot')) label = '-' + label;   // 自己扣血一律帶負號，不會看成打在怪物身上
  if (kind === 'crit' || kind === 'weakcrit') label += '!';
  if (o.kill) { cl.push('kill'); px += 8; ms = 1100; }
  if (o.onbrk && kind === 'normal') cl.push('onbrk');
  if (px >= 32) cl.push('big');
  if (kind === 'dodge') UI.dodgeFx();
  // 位置
  const mb = scene.monBox || {x: 0.3, y: 0.3, w: 0.4, h: 0.4};
  let x, y;
  if (lane === 'H' || lane === 'T') {
    if (B && B.actN !== dnLastAct) { dnLastAct = B.actN; dnH = 0; }
    const offs = [0, -0.22, 0.22, -0.11, 0.11];
    let off = offs[dnH % 5] + (Math.random() - 0.5) * 0.06;
    if (dnH === 0 && B && B.E && B.E.charging) off = Math.random() < 0.5 ? -0.2 : 0.2;   // 蓄力時「!」在正中間，數字往旁邊讓
    if (lane === 'H') dnH++;
    x = mb.x + mb.w / 2 + off * mb.w;
    y = Math.max(0.22, mb.y + 0.15 * mb.h);
    if (lane === 'T') { x = mb.x + mb.w / 2; y = Math.max(0.08, y - 0.17); }   // 狀態字放高一點，不被往上推的數字蓋到
  } else if (lane === 'S') {
    dnSide ^= 1; x = mb.x + mb.w / 2 + (dnSide ? 0.45 : -0.45) * mb.w; y = mb.y + mb.h * 0.5;
  } else if (lane === 'P') {
    const wrap = $('#view-wrap'), bot = document.querySelector('.bt-bottom');
    x = 0.22; y = 0.62;
    if (wrap && bot && bot.offsetHeight) { const hh = wrap.clientHeight || 1; y = Math.min(y, (hh - bot.offsetHeight - 8 - 36) / hh); }
  } else { x = 0.5; y = 0.58; }
  const el = document.createElement('div');
  el.className = cl.join(' ');
  const inner = document.createElement('i');
  inner.textContent = label;
  if (o.up || o.down) { const tri = document.createElement('span'); tri.className = o.up ? 'tu' : 'td'; inner.appendChild(tri); }
  el.appendChild(inner);
  el.style.left = (x * 100).toFixed(1) + '%'; el.style.top = (y * 100).toFixed(1) + '%';
  const rec = {el, inner, t: now, kind, px, dy: 0, amt: kind === 'heal' ? +String(label).replace(/[+,]/g, '') : 0};
  // 同一條道 600ms 內的舊數字往上推（P 道往下推）
  const list = DN[lane];
  const step = Math.round(px * 1.15 / 3) * 3;   // 往上推一整行多一點，上下兩個字不會黏在一起
  for (const r of list) if (now - r.t < 600) { r.dy -= step; r.el.style.transform = `translate(-50%, -50%) translateY(${r.dy}px)`; }
  list.push(rec);
  while (list.length > DN_CAP[lane]) { const old = list.shift(); old.el.classList.add('out'); setTimeout(() => old.el.remove(), 100); }
  box.appendChild(el);
  setTimeout(() => { el.remove(); const i = list.indexOf(rec); if (i >= 0) list.splice(i, 1); }, ms + 50);
}
// 怪物腳下：連擊數與雙刃的刀刃格
function comboTag() {
  const el = $('#combo-tag'); if (!el) return;
  const P = B && B.P, mb = scene.monBox;
  const blade = P && hasAcc('雙刃徽章');
  const show = P && !B.over && mb && scene.mon && scene.monDead < 1 && (P.combo > 0 || (blade && P.chain > 0));
  if (!show) { if (!el.hidden) el.hidden = true; return; }
  const cap = comboCap(), f = P.combo / cap, lv = P.combo <= 0 ? 0 : f >= 1 ? 3 : f >= 0.75 ? 2 : f >= 0.5 ? 1 : 0;
  const pips = blade ? (P.chain >= 2 ? 2 : P.chain >= 1 ? 1 : 0) : -1;
  const key = P.combo + ':' + lv + ':' + pips;
  if (el.dataset.k !== key) {
    el.dataset.k = key; el.className = 'combo-tag l' + lv;
    el.innerHTML = (P.combo > 0 ? `<span class="cn">${P.combo}</span><span>連擊</span>` : '') + (pips >= 0 ? `<span class="blades" title="雙刃">${[0, 1].map(i => `<b class="${i < pips ? 'on' : ''}"></b>`).join('')}</span>` : '');
  }
  const l = ((mb.x + mb.w / 2) * 100).toFixed(1) + '%', t = (Math.min(0.9, mb.y + mb.h + 0.02) * 100).toFixed(1) + '%';
  if (el.style.left !== l) el.style.left = l; if (el.style.top !== t) el.style.top = t;
  el.hidden = false;
}
const UI = {
  async battleBegin(B) {
    scene.mon = 'mon:' + B.E.name; scene.monDead = 0;
    if (MONS.some(m => m.name === B.E.name)) codexAdd('mon', B.E.name, 'mon:' + B.E.name);
    // 一般戰在同一首曲子疊鼓與低音，精英多一層；頭目換專屬曲（中頭目／區域頭目／古堡頭目）
    if (B.E.rank === '頭目') { AU.sfx('bossIn'); AU.music(G.floor > 50 ? 'boss3' : G.floor % 10 === 0 ? 'boss2' : 'boss1', {phase: 1}); }
    else exploreMusic(B.E.rank === '精英' ? 2 : 1);
    scene.monScale = B.E.rank === '頭目' ? 3 : B.E.rank === '精英' ? 2.6 : 2.2;
    $('#bt-name').innerHTML = `${B.E.rank !== '基本' ? `<em class="rank ${B.E.rank === '頭目' ? 'boss' : 'elite'}">${B.E.rank}</em>` : ''}${B.E.name}`;
    $('#bt-name').dataset.tip = `${B.E.name}：${B.E.data.behavior}`;
    $('#log').textContent = '';
    this.battleRefresh(B);
    UI.log(B.E.rank === '頭目' ? `頭目「${B.E.name}」擋住了去路！` : `${B.E.name}出現了！`);
    await sleep(500);
  },
  battleRefresh(B) {
    const {P, E} = B;
    AU.lowHp(P.hp / P.maxHp, true);
    if (E.rank === '頭目' && E.hp > 0) AU.music(G.floor > 50 ? 'boss3' : G.floor % 10 === 0 ? 'boss2' : 'boss1', {phase: E.hp / E.maxHp > 0.66 ? 1 : E.hp / E.maxHp > 0.33 ? 2 : 3});
    const hw = 100 * E.hp / E.maxHp, lag = $('#bt-hp-lag');
    $('#bt-hp').style.width = hw + '%';
    if (lag) { const lw = parseFloat(lag.style.width); if (!(lw > hw) || B.E !== lag._e) { lag._e = B.E; lag.style.transition = 'none'; lag.style.width = hw + '%'; void lag.offsetWidth; lag.style.transition = ''; } else lag.style.width = hw + '%'; }
    $('#bt-hptext').textContent = `${E.hp} / ${E.maxHp}`;
    const tags = [];
    const tm = typeMul();
    tags.push(chip(E.body, 'body', bodyTip(E.body)));
    if (stHas(E, 'broken')) tags.push(chip('破防中', 'bad', TIPS.broken));
    else {
      const cleave = mythic('berserker'), hot = tm > 1 || cleave;
      tags.push(chip(`破防 ${E.breakV}/${E.breakMax}`, hot ? 'warn' : '', `破防值：用牠弱點的傷害類型攻擊會削減，歸零時破防（跳過行動、受到更多傷害）。${tm > 1 ? '你現在打的是弱點！' : cleave ? '劈開萬物：你的每次攻擊都會削減破防值。' : '你現在打的不是弱點。'}`));
    }
    if (stHas(E, 'poison')) tags.push(chip(E.venom ? `中毒 ×${E.venom}` : '中毒', 'bad', TIPS.poison));
    if (stHas(E, 'burn')) tags.push(chip('灼燒', 'bad', TIPS.burn));
    if (stHas(E, 'freeze')) tags.push(chip('凍結', 'bad', TIPS.freeze));
    if (stHas(E, 'slow')) tags.push(chip('減速', 'bad', TIPS.slow));
    if (stHas(E, 'cursed')) tags.push(chip('詛咒', 'bad', TIPS.cursed));
    if (E.pain.length) tags.push(chip('痛苦轉嫁', 'bad', TIPS.pain));
    if (stHas(E, 'shield')) tags.push(chip(`護盾 ${Math.round(stGet(E, 'shield').v)}`, 'good', TIPS.shield));
    tags.push(...modChips(E));
    if (E.enraged) tags.push(chip('狂暴', 'good', TIPS.enraged));
    if (E.stack) tags.push(chip(`攻擊 +${Math.round(E.stack * 100)}%`, 'good', TIPS.stack));
    if (E.phase >= 2) tags.push(chip(`第 ${E.phase} 階段`, 'good', E.phase >= 3 ? TIPS.phase3 : TIPS.phase2));
    if (E.batTurns > 0) tags.push(chip('蝙蝠化', 'good', TIPS.bat));
    const mons = B.summonsE.filter(x => x.turns > 0).length;
    if (mons) tags.push(chip(`手下 ×${mons}`, 'good', TIPS.minion));
    if (E.fx.iceArmor && E.iceHits < E.fx.iceArmor) tags.push(chip(`冰甲 ${E.fx.iceArmor - E.iceHits}`, 'good', TIPS.iceArmor));
    if (E.fx.stoneStart && E.turns < E.fx.stoneStart) tags.push(chip('石化', 'good', TIPS.stone));
    if (E.fx.defUpLow && hpFrac(E) < E.fx.defUpLow[0]) tags.push(chip('防禦↑', 'good', TIPS.defUp));
    if (E.fx.spdUpLow && hpFrac(E) < E.fx.spdUpLow[0]) tags.push(chip('速度↑', 'good', TIPS.spdUp));
    $('#bt-status').innerHTML = tags.join('');
    const ii = intentInfo();
    const ie = $('#bt-intent'); ie.hidden = !ii;
    if (ii) {
      ie.textContent = (mythic('ranger') ? '先見：' : '下一步：') + ii.text;
      if (ii.warn && B._warned !== E.intent) { B._warned = E.intent; AU.sfx(ii.lvl === 'lethal' ? 'lethal' : 'warn'); }
      ie.classList.toggle('warn', ii.warn); ie.classList.toggle('lethal', ii.lvl === 'lethal'); ie.classList.toggle('danger', ii.lvl === 'danger');
      if (E.intent && (E.intent.k === 'charge')) hintOnce('charge', '敵人在蓄力：下一下會很痛，可以防禦或打斷');
      if (E.intent && E.intent.k === 'heavy') hintOnce('perfect', '敵人下一下是蓄力重擊：現在防禦，就是減傷更多的「完美防禦」');
    }
    const potion = G.inv.some(x => ITEMS[x.id] && ITEMS[x.id].category === '回復');
    $('#bt-item').classList.toggle('glow', !!(ii && ii.lvl && potion));
    const order = predictOrder(6);
    $('#bt-order').innerHTML = order.map(o => o === 'P' ? `<i class="me">${spr('hero:' + G.cls, 0.32)}</i>` : `<i class="foe">${spr('mon:' + E.name, 0.6)}</i>`).join('');
    // 玩家
    $('#hp-fill').style.width = (100 * P.hp / P.maxHp) + '%';
    $('#hp-text').textContent = `${Math.round(P.hp)} / ${P.maxHp}`;
    const pt = [];
    const has = k => stHas(P, k);
    if (has('poison')) pt.push(chip('中毒', 'bad', TIPS.poison));
    if (has('burn')) pt.push(chip('灼燒', 'bad', TIPS.burn));
    if (has('slow')) pt.push(chip('減速', 'bad', TIPS.slow));
    if (has('haste')) pt.push(chip('加速', 'good', TIPS.haste));
    if (has('mercy')) pt.push(chip('慈悲', 'good', TIPS.mercy));
    if (P.echo != null) pt.push(chip('回響・' + SKILLS[G.cls][P.echo].name, 'good', TIPS.echo));
    if (has('freeze')) pt.push(chip('凍結', 'bad', TIPS.freeze));
    if (has('guard')) pt.push(hasAcc('城塞之心') ? chip('架盾', 'good', TIPS.bulwarkGuard) : chip('防禦中', 'good', TIPS.guard));
    if (has('shield')) pt.push(chip(`護盾 ${Math.round(stGet(P, 'shield').v)}`, 'good', TIPS.shield));
    if (G.blockHits) pt.push(chip(`結界 ×${G.blockHits}`, 'good', TIPS.barrier));
    if (has('nextCrit') || sureCrit()) pt.push(chip('必定爆擊', 'good', TIPS.nextCrit));
    if (has('hot') || has('qigong')) pt.push(chip(has('hot') ? '持續回復' : '氣功護體', 'good', has('hot') ? TIPS.hot : TIPS.qigong));
    if (B.summonP && B.summonP.turns > 0) pt.push(chip(`深淵魔物 ×${B.summonP.turns}`, 'good', TIPS.summon));
    if (P.nextBoost > 1) pt.push(chip('下一擊強化', 'good', TIPS.nextBoost));
    if (hasAcc('龍紋腰帶') && P.dragonStack > 0) pt.push(chip(`龍紋 +${Math.round(P.dragonStack * 100)}%`, 'good', TIPS.dragon));
    if (hasAcc('薔薇胸針') && P.roseStacks > 0) pt.push(chip(`薔薇 ×${P.roseStacks}`, 'good', TIPS.rose));
    if (hasAcc('守誓者之盾') && has('guard')) pt.push(chip('守誓', 'good', TIPS.oath));
    if (P.vetBreak) pt.push(chip('老兵反擊', 'good', TIPS.veteran));
    if (P.vg) pt.push(chip(`反擊架勢 ×${P.vg}`, 'good', TIPS.vg));
    if (has('wall')) pt.push(chip('壁壘反擊', 'good', TIPS.wall));
    if (P.holy) pt.push(chip(`聖印 ×${P.holy}`, 'good', TIPS.holyMark));
    if (P.angel) pt.push(chip(`守護天使 ×${P.angel}`, 'good', TIPS.angel));
    if (hasAcc('不死圖騰') && stHas(P, 'rage')) pt.push(chip('不死吸血', 'good', TIPS.undying));
    if (hasAcc('不屈紋章') && !P.unyieldUsed) pt.push(chip('不屈待命', 'good', TIPS.unyieldReady));
    if (B.skillHalf) pt.push(chip('技能冷卻減半', 'good', TIPS.cdhalf));
    for (const [k, n] of [['parry', '格擋'], ['smoke', '煙幕'], ['mikiri', '見切'], ['rage', '狂怒'], ['mikiriStance', '見切架式'], ['aim', '瞄準'], ['mirror', '鏡盾'], ['potRage', '狂暴藥'], ['unyield', '不屈']])
      if (has(k)) pt.push(chip(n, 'good', TIPS[k]));
    if (!has('unyield') && P.delayPool > 0) pt.push(chip('延遲傷害', 'bad', TIPS.delay));
    if (B.enchant) pt.push(chip(`附魔・${DMG_NAMES[B.enchant]}`, 'good', B.enchant === 'dot' ? '附魔：每次攻擊讓敵人中毒。' : `附魔：攻擊改為${DMG_NAMES[B.enchant]}傷害（效果比本職稍弱）。`));
    if (B.lucky) pt.push(chip('幸運金幣', 'good', TIPS.lucky));
    const acc = [[P.judge && ownAcc('審判之槍穗'), `審判 ×${P.judge}`, 'judge'], [P.pact && ownAcc('血月墜飾'), `血契 ×${P.pact}`, 'pact'], [P.volt, `電荷 ×${P.volt}`, 'volt'], [P.qi, `氣 ×${P.qi}`, 'qi'],
      [P.bulwark > 0, '架盾力量', 'bulwark'], [P.debt > 0, '血債', 'debt'], [P.iai, '拔刀', 'iai'], [P.shout, '怒吼', 'shout']];
    for (const [on, t, k] of acc) if (on) pt.push(chip(t, 'good', TIPS[k]));
    pt.push(...modChips(P));
    if (G.phoenix) pt.push(chip('不死鳥之羽', 'good', TIPS.phoenix));
    $('#hud-status').innerHTML = pt.join('');
    $('#hud-gold').textContent = G.gold;
    // 防禦按鈕：依飾品與狀態變成不同動作
    const gi = GUARD_INFO[guardKind()], gb = $('#bt-guard');
    const gk = guardKind(), gnote = [];
    if (['guard', 'bulwark', 'iai'].includes(gk)) {
      if (hasAcc('守誓者之盾')) gnote.push('守誓之盾：防禦中能完全擋下蓄力重擊或強力攻擊，並且反擊。');
      if (hasAcc('鐵壁戒指')) gnote.push('鐵壁戒指：防禦中被攻擊時會反擊。');
    }
    gb.innerHTML = `${gi.name}<small>${gi.sub}</small>`; gb.dataset.tip = gi.tip + gnote.join('');
    gb.classList.toggle('alt', gi !== GUARD_INFO.guard);
    $('#bt-attack').dataset.tip = attackTip(P);
    $('#bt-item').dataset.tip = '道具：使用道具不消耗回合，用完還能繼續行動。';
    // 技能按鈕
    const n = unlockedSkills(G.floor);
    $$('.sk-btn').forEach((b, i) => {
      const sk = SKILLS[G.cls][i];
      const locked = i >= n, cd = P.cds[i];
      b.disabled = false; b.classList.toggle('off', locked || cd > 0);
      b.dataset.tip = locked ? `${sk.name}：${SKILL_BRIEF[G.cls + i]}（通過第 ${SKILL_UNLOCK[i]} 層後解鎖）` : `${sk.name}：${SKILL_BRIEF[G.cls + i]}${skillNotes(i)}`;
      b.classList.toggle('locked', locked);
      b.setAttribute('aria-label', locked ? `${sk.name}（未解鎖）` : sk.name);
      b.innerHTML = locked ? '<i class="lock" aria-hidden="true"></i>' : `<b>${sk.name}</b><small>${cd > 0 ? `冷卻 ${cd}` : '可使用'}</small>`;
      // 第一次看到剛解鎖的技能：按鈕播放亮起動畫
      if (!locked && G.skSeen != null && i >= G.skSeen) { b.classList.remove('unlock'); void b.offsetWidth; b.classList.add('unlock'); AU.sfx('unlock'); }
      b.title = locked ? '' : `${sk.text}；冷卻 ${skillCd(i)}`;
    });
    $('#bt-item').disabled = !G.inv.length;
    G.skSeen = n;
    if (n >= 1 && P.cds[0] === 0) hintOnce('skill', '技能有冷卻；技能打中也會削減破防值');
  },
  waitAction(B, again) {
    this.battleRefresh(B);
    const cb = $('#ctrl-battle'); cb.classList.toggle('first-turn', !B._waited); B._waited = true;
    cb.classList.add('ready');
    return new Promise(res => { actResolve = a => { actResolve = null; $('#ctrl-battle').classList.remove('ready'); res(a); }; });
  },
  float(u, text, cls = '', o = {}) { dnFloat(u, text, cls, o); },
  log(t) { const l = $('#log'); l.textContent = t; },
  // 揮武器：第一段先舉 35ms 再命中；之後的段數直接打
  attackAnim(first = true) {
    scene.wpnT0 = scene.clock;
    if (window.__fast || !first) return Promise.resolve();
    return sleep(35);
  },
  // 打中敵人：依級數決定停頓、閃色、火花、晃動和震動
  hitEnemy(o = {}) {
    if (typeof o !== 'object') o = {tier: o ? 'crit' : 'normal'};
    const tier = o.tier || 'normal', seg = (o.idx || 0) > 0, amp = seg ? 0.7 : 1;
    const T = HIT_TIER[tier] || HIT_TIER.normal;
    if (tier === 'crit' || tier === 'weakcrit') hintOnce('crit', '黃色的大字是爆擊');
    let freeze = seg ? 25 : T.f;
    scene.monFlash = 1; scene.flashCol = T.col; scene.squash = amp; scene.knock = amp;
    if (window.__fast) return Promise.resolve();
    const b = scene.monPx;
    if (b) {
      const cx = b.ox + b.ow / 2, cy = b.oy + b.oh * 0.45;
      if (o.magic) spark(8, '#9ad0ff', {v: 2.6, g: 0});
      else if (tier !== 'resist') scene.slash = {cx, cy, r: Math.min(14, b.ow * 0.3), until: scene.clock + 90};
      const n = seg ? 3 : T.sp;
      if (n) spark(n, T.spc || '#fff8d0', {v: tier === 'crit' || tier === 'weakcrit' ? 3 : 2.4});
      if (tier === 'crit' || tier === 'weakcrit') { scene.star = {cx, cy, until: scene.clock + 120}; scene.ghostUntil = scene.clock + 120; }
      if (tier === 'brkhit') spark(10, '#c58bff', {down: true, v: 1.6, g: 0.18, sz: 3, life: 500, fade: 300});
    }
    if (o.kill) freeze = o.rank === '頭目' ? 260 : o.rank === '精英' ? 170 : 140;
    if (!seg) {
      if (o.kill) shakeView(o.rank === '頭目' ? 7 : o.rank === '精英' ? 5 : 3, o.rank === '頭目' ? 320 : o.rank === '精英' ? 220 : 150, 'y');
      else if (T.sh) shakeView(T.sh[0], T.sh[1], 'y');
      vib(o.kill ? (o.rank === '頭目' ? [60, 40, 120] : o.rank === '精英' ? [30, 30, 50] : 30) : T.v);
    }
    scene.freezeUntil = performance.now() + freeze;
    return sleep(freeze);
  },
  // 敵人出手前的預備動作：第一下 70ms、後續段數與反擊 40ms、重擊 110ms（放大、黃框）
  enemyWindup(kind = 'first') {
    scene.lunge = 1; scene.lungeBig = kind === 'heavy';
    if (window.__fast) return Promise.resolve();
    return sleep(kind === 'heavy' ? 110 : kind === 'quick' ? 40 : 70);
  },
  // 被打：依傷害佔最大生命的比例分級；直接吃下重擊時整個畫面才泛紅
  hitPlayer(frac = 0.1, heavy = false, o = {}) {
    if (frac <= 0 && !heavy) return Promise.resolve();
    AU.sfx(heavy ? 'heavy' : 'hurt', {big: frac >= 0.25 || o.crit});
    if (window.__fast) return Promise.resolve();
    let freeze = 0;
    if (heavy) { freeze = 100; scene.playerHit = 1; edgeFlash(4, 450); shakeView(8, 320, 'x'); vib(80); }
    else if (frac >= 0.25 || o.crit) { freeze = 50; edgeFlash(4, 450); shakeView(6, 220, 'x'); vib(60); }
    else if (frac >= 0.1) { edgeFlash(3, 300); shakeView(4, 150, 'x'); vib(40); }
    else if (frac > 0) { edgeFlash(3, 300); shakeView(2, 100, 'x'); vib(20); }
    if (freeze) scene.freezeUntil = performance.now() + freeze;
    return sleep(freeze);
  },
  // 完美防禦：金色火花、怪物被震退；格擋類：小火花
  guardFx(kind = 'block') {
    if (window.__fast) return Promise.resolve();
    const b = scene.monPx;
    if (kind === 'perfect') {
      if (b) spark(8, '#ffe9a0', {cy: b.oy + b.oh * 0.8, v: 2.8});
      scene.recoil = 1; shakeView(3, 150, 'x'); vib([20, 30, 20]);
      scene.freezeUntil = performance.now() + 90; return sleep(90);
    }
    if (b) spark(4, '#dfe8ff', {cy: b.oy + b.oh * 0.8});
    shakeView(2, 100, 'x'); vib(15);
    scene.freezeUntil = performance.now() + 40; return sleep(40);
  },
  // 閃避：畫面往左滑 8px 再回來
  dodgeFx() {
    AU.sfx('whoosh');
    if (window.__fast || !motionOk()) return;
    const v = $('#view'); if (v.animate) v.animate([{transform: 'translateX(0)'}, {transform: 'translateX(-8px)', offset: 0.33}, {transform: 'translateX(0)'}], {duration: 180, easing: 'ease-out'});
  },
  // 敵人倒下：碎成 4×4 的方塊（頭目慢慢落下、金色閃光）
  killFx(E) {
    const b = scene.monPx, boss = E && E.rank === '頭目', elite = E && E.rank === '精英';
    AU.sfx('enemyDie', {rank: E ? E.rank : '基本'});
    if (!b || !_snap || window.__fast) { scene.monDead = 1; return; }
    const snap = document.createElement('canvas'); snap.width = _snap.width; snap.height = _snap.height; snap.getContext('2d').drawImage(_snap, 0, 0);
    let px; try { px = snap.getContext('2d').getImageData(0, 0, snap.width, snap.height).data; } catch (e) { px = null; }
    const blocks = [], cx = b.ow / 2, cy = b.oh / 2;
    for (let yy = 0; yy < b.oh; yy += 4) for (let xx = 0; xx < b.ow; xx += 4) {
      if (px) { const i = ((Math.min(b.oh - 1, yy + 2)) * snap.width + Math.min(b.ow - 1, xx + 2)) * 4 + 3; if (px[i] < 40) continue; }
      const dx = xx - cx, dy = yy - cy;
      blocks.push({sx: xx, sy: yy, x: b.ox + xx, y: b.oy + yy, vx: dx * (boss ? 0.015 : 0.03) + (Math.random() - 0.5) * (boss ? 0.5 : 0.8), vy: (boss ? 0.2 : -0.6) + dy * 0.01 - Math.random() * (boss ? 0.2 : 0.8), g: boss ? 0.08 : 0.12});   // 頭目碎塊多數往下掉、留在怪物附近
    }
    scene.blocks = blocks; scene.dying = {t0: scene.clock, dur: boss ? 900 : 450, snap};
    scene.monDead = 1;
    if (boss) { spark(16, '#ffcc33', {v: 3}); edgeFlash(4, 400, '#ffcc33'); scene.flashCol = '#ffcc33'; }
    else if (elite) spark(10, '#ff4a4a', {v: 2.8});
  },
  dyingWait() { if (window.__fast || !scene.dying) return Promise.resolve(); const left = scene.dying.dur - (scene.clock - scene.dying.t0); return sleep(Math.max(0, left) + 40); },
  weakHit() { hintOnce('weak', '打中弱點：傷害提高，還會削減破防值'); },
  comboBreak() { hintOnce('combobreak', '被攻擊打中就會中斷連擊，閃開或先打倒敵人才能保住'); },
  breakFx() { scene.breakFx = 1; },
  heatFx,
  enemySpecial() { scene.special = 1; },
  skillBanner(name) { AU.sfx('skill'); const b = $('#skill-banner'); b.textContent = name; b.hidden = false; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); setTimeout(() => b.hidden = true, 900); },
  chooseStat,
};

function act(a) { hintActed = true; if (actResolve) actResolve(a); }

// ============ 輸入 ============
function swipe(el, cb) {
  let sx = 0, sy = 0, t0 = 0;
  el.addEventListener('touchstart', e => { const t = e.changedTouches[0]; sx = t.clientX; sy = t.clientY; t0 = Date.now(); }, {passive: true});
  el.addEventListener('touchend', e => {
    if (e.target.closest('[data-tip]')) return;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
    const m = Math.max(Math.abs(dx), Math.abs(dy));
    if (m < 14) { if (Date.now() - t0 <= 500) cb('tap'); return; }   // 點擊：移動 14px 內且 0.5 秒內放開；長按不算
    if (m < 28) return;
    if (Math.abs(dy) > Math.abs(dx)) cb(dy < 0 ? 'u' : 'd'); else cb(dx < 0 ? 'l' : 'r');
  });
}
function initInput() {
  $('#btn-l').onclick = () => go('l'); $('#btn-f').onclick = () => go('f'); $('#btn-r').onclick = () => go('r');
  swipe($('#view-wrap'), d => {
    const mode = $('#scr-game').dataset.mode;
    if (mode === 'explore') { if (d === 'u') go('f'); if (d === 'l') go('l'); if (d === 'r') go('r'); if (d === 'd' && !busy) toast('無法後退'); }
    else if (d === 'tap') act({type: 'attack'});
    else if (d === 'd') act({type: 'guard'});
  });
  $('#view-wrap').addEventListener('click', e => { if (e.target.closest('[data-tip]')) return; if ($('#scr-game').dataset.mode === 'battle' && !('ontouchstart' in window)) act({type: 'attack'}); });
  $('#bt-attack').onclick = () => act({type: 'attack'});
  $('#bt-guard').onclick = () => act({type: 'guard'});
  $$('.sk-btn').forEach((b, i) => b.onclick = () => { if (!b.classList.contains('off')) act({type: 'skill', idx: i}); });
  $('#bt-item').onclick = async () => { if (!actResolve) return; const idx = await openInventory(true); if (idx != null) act({type: 'item', idx}); };
  $('#btn-equip').onclick = () => openEquip();
  $('#btn-set').onclick = () => openSettings();
  $('#btn-inv').onclick = () => { if ($('#scr-game').dataset.mode === 'battle') $('#bt-item').click(); else openInventory(false); };
  document.addEventListener('keydown', e => {
    if ($('#scr-game').hidden || e.target.tagName === 'INPUT') return;
    if (!$('#modal').hidden) { if (e.key === 'Enter' || e.key === ' ') { const b = $('#modal-btns .primary') || $('#modal-btns button'); if (b && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); b.click(); } } if (e.key === 'Escape') { const b = $('#modal-btns .primary'); if (b) b.click(); } return; }
    const mode = $('#scr-game').dataset.mode, k = e.key.toLowerCase();
    if (mode === 'explore') {
      if (k === 'w' || k === 'arrowup') go('f'); else if (k === 'a' || k === 'arrowleft') go('l'); else if (k === 'd' || k === 'arrowright') go('r');
      else if (k === 'e') openEquip(); else if (k === 'i') openInventory(false);
      else if (k === 's' || k === 'arrowdown') { if (!busy) toast('無法後退'); } else return;
    } else {
      if (k === ' ' || k === 'enter' || k === 'w' || k === 'arrowup') act({type: 'attack'});
      else if (k === 's' || k === 'arrowdown') act({type: 'guard'});
      else if (['1', '2', '3'].includes(k)) { const b = $$('.sk-btn')[+k - 1]; if (!b.classList.contains('off')) b.click(); }
      else if (k === 'i') $('#bt-item').click(); else return;
    }
    e.preventDefault();
  });
}

// ============ 啟動 ============
function boot() {
  let started = false;
  const start = () => {
    if (started) return; started = true;
    if (ATLAS.naturalWidth) { AW = ATLAS.naturalWidth; AH = ATLAS.naturalHeight; }
    document.documentElement.style.setProperty('--atlas', `url("${ATLAS.src}")`);
    view = $('#view'); vctx = view.getContext('2d'); fitView();
    addEventListener('resize', fitView);
    initTitle(); initInput(); initTips(); show('scr-title'); loop();
  };
  ATLAS = new Image();
  ATLAS.onload = start;
  // 內嵌圖集若失敗就改讀圖片檔；兩者都失敗仍啟動遊戲（以純色顯示），不讓畫面卡在全黑
  ATLAS.onerror = () => { if (ATLAS.src.startsWith('data:')) ATLAS.src = 'assets/atlas.png'; else start(); };
  ATLAS.src = typeof ATLAS_SRC === 'string' ? ATLAS_SRC : 'assets/atlas.png';
}
boot();
