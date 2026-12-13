'use strict';
/* 점수는 부동소수 오차를 피하려고 "1/100 단위 정수"로 저장한다. 총점 = 1000 + bonus */
const BASE = 1000;
const STEPS = [-50, -10, -5, -1, 1, 5, 10, 50];
const DEFAULT_TIERS = [
  { label: 'S', min: 1050, color: '#ff6b81' },
  { label: 'A', min: 1020, color: '#ffb347' },
  { label: 'B', min: 1000, color: '#f7e463' },
  { label: 'C', min: 980, color: '#3ddc97' },
  { label: 'D', min: -99999, color: '#6cb6ff' },
];
const KEY = 'rd-tei-v1';
const $ = (s) => document.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

let state = load();
let undo = null, toastTimer = 0;

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.items)) return { title: s.title || '나만의 리듬게임 서열표', items: s.items, tiers: s.tiers || DEFAULT_TIERS };
  } catch (e) {}
  return { title: '나만의 리듬게임 서열표', items: [], tiers: JSON.parse(JSON.stringify(DEFAULT_TIERS)) };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch (e) { toast('저장 공간이 부족해요 (이미지가 너무 많음)'); }
}
const score = (it) => BASE + it.bonus;
const fmt = (n) => (n / 100).toFixed(2);
const fmtB = (n) => (n >= 0 ? '+' : '−') + (Math.abs(n) / 100).toFixed(2);
const sortedTiers = () => [...state.tiers].sort((a, b) => b.min - a.min);
function tierOf(n) {
  const ts = sortedTiers();
  return ts.find((t) => n >= t.min) || ts[ts.length - 1];
}
function ranked() {
  // 점수 내림차순, 동점은 추가 순서 유지(Array.sort는 안정 정렬)
  return [...state.items].sort((a, b) => score(b) - score(a));
}
function tieSet() {
  const c = new Map();
  state.items.forEach((i) => c.set(i.bonus, (c.get(i.bonus) || 0) + 1));
  return new Set([...c].filter(([, n]) => n > 1).map(([b]) => b));
}

/* ---------- 렌더 ---------- */
function render() {
  const list = $('#list');
  const ties = tieSet();
  const items = ranked();
  $('#empty').hidden = items.length > 0;
  const groups = [...ties].length;
  const tiedCount = state.items.filter((i) => ties.has(i.bonus)).length;
  const st = $('#status');
  if (groups) { st.className = 'status bad'; st.textContent = `⚠ 동점 ${groups}그룹 (${tiedCount}곡) — 점수 조정 필요`; }
  else { st.className = 'status'; st.textContent = items.length ? `총 ${items.length}곡 · 동점 없음 ✔` : ''; }

  // 동점 그룹 내 순번 표기용 (같은 점수 → 같은 등수)
  let lastScore = null, lastRank = 0;
  list.textContent = '';
  items.forEach((it, idx) => {
    const sc = score(it);
    const rank = sc === lastScore ? lastRank : idx + 1;
    lastScore = sc; lastRank = rank;
    const tier = tierOf(sc);
    const tie = ties.has(it.bonus);
    const li = document.createElement('li');
    li.className = 'item' + (tie ? ' tie' : '');
    li.style.borderLeftColor = tie ? '' : tier.color;
    li.dataset.id = it.id;
    li.innerHTML = `
      <div class="rank">${rank}</div>
      <button class="thumb ${it.img ? 'has' : ''}" title="이미지 추가/변경" data-act="img" ${it.img ? `style="background-image:url('${it.img}')"` : ''}>${it.img ? '' : '🖼'}</button>
      <div class="main">
        <div class="line1">
          <input class="name" value="" maxlength="60" aria-label="이름">
          <span class="tierchip" style="background:${tier.color}">${esc(tier.label)}</span>
          ${tie ? '<span class="warnchip">⚠ 점수 조정 필요</span>' : ''}
          <span><input class="score" type="number" step="0.01" inputmode="decimal" value="${fmt(sc)}" title="점수 직접 입력 (Enter)" aria-label="점수"><span class="bonus ${it.bonus > 0 ? 'pos' : it.bonus < 0 ? 'neg' : ''}">10.0 ${fmtB(it.bonus)}</span></span>
        </div>
        <div class="btns">
          ${STEPS.map((s) => `<button data-act="step" data-v="${s}" class="${s < 0 ? 'dn' : 'up'}">${s > 0 ? '+' : '−'}${(Math.abs(s) / 100).toString().replace(/^0(?=\.)/, '0')}</button>`).join('')}
          <span class="sp"></span>
          <button class="mini" data-act="reset" title="10.00으로 되돌리기">↺</button>
          <button class="mini" data-act="del" title="삭제">🗑</button>
        </div>
      </div>`;
    li.querySelector('.name').value = it.name;
    list.appendChild(li);
  });
}
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 이벤트 ---------- */
let pendingImgId = null;
$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-act]');
  if (!b) return;
  const id = b.closest('.item').dataset.id;
  const it = state.items.find((x) => x.id === id);
  if (!it) return;
  const act = b.dataset.act;
  if (act === 'step') { it.bonus += Number(b.dataset.v); save(); render(); }
  else if (act === 'reset') { it.bonus = 0; save(); render(); }
  else if (act === 'img') { pendingImgId = id; $('#imgFile').value = ''; $('#imgFile').click(); }
  else if (act === 'del') {
    const idx = state.items.indexOf(it);
    state.items.splice(idx, 1); save(); render();
    undo = () => { state.items.splice(idx, 0, it); save(); render(); };
    toast(`"${it.name}" 삭제됨`, '되돌리기');
  }
});
$('#list').addEventListener('change', (e) => {
  if (e.target.classList.contains('score')) {
    const it = state.items.find((x) => x.id === e.target.closest('.item').dataset.id);
    const v = parseFloat(e.target.value);
    if (it && isFinite(v)) it.bonus = Math.round(v * 100) - BASE;
    save(); render(); return;
  }
  if (!e.target.classList.contains('name')) return;
  const it = state.items.find((x) => x.id === e.target.closest('.item').dataset.id);
  if (it) { it.name = e.target.value.trim() || it.name; save(); render(); }
});
$('#addForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('#newName').value.trim();
  if (!name) return;
  state.items.push({ id: uid(), name, bonus: 0, img: '' });
  $('#newName').value = ''; save(); render();
  $('#newName').focus();
});
$('#title').value = state.title;
$('#title').addEventListener('input', (e) => { state.title = e.target.value; save(); });
$('#imgFile').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f || !pendingImgId) return;
  const it = state.items.find((x) => x.id === pendingImgId);
  if (!it) return;
  try { it.img = await shrink(f, 160); save(); render(); } catch (err) { toast('이미지를 불러올 수 없어요'); }
});
function shrink(file, size) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const g = c.getContext('2d'), m = Math.min(img.width, img.height);
      g.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, size, size);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(); };
    img.src = url;
  });
}

function toast(msg, action) {
  const t = $('#toast');
  t.textContent = msg;
  if (action) { const b = document.createElement('button'); b.textContent = action; b.onclick = () => { undo && undo(); undo = null; t.hidden = true; }; t.append(b); }
  t.hidden = false; clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; undo = null; }, 5000);
}

/* ---------- 티어 설정 ---------- */
function tierRow(t) {
  const d = document.createElement('div'); d.className = 'trow';
  d.innerHTML = `<input type="text" maxlength="3" value="${esc(t.label)}" aria-label="티어 이름"><input type="number" step="0.01" value="${(t.min / 100).toFixed(2)}" aria-label="최소 점수"><input type="color" value="${t.color}" aria-label="색"><button type="button" class="ghost" title="삭제">✕</button>`;
  d.querySelector('button').onclick = () => d.remove();
  return d;
}
function openTiers() {
  const box = $('#tierRows'); box.textContent = '';
  sortedTiers().forEach((t) => box.append(tierRow(t)));
  $('#dlgTiers').showModal();
}
$('#btnTiers').onclick = openTiers;
$('#tierAdd').onclick = () => $('#tierRows').append(tierRow({ label: '?', min: 1000, color: '#c792ea' }));
$('#tierReset').onclick = () => { state.tiers = JSON.parse(JSON.stringify(DEFAULT_TIERS)); openTiers(); };
$('#tiersForm').addEventListener('submit', (e) => {
  if (e.submitter && e.submitter.value === 'ok') {
    const rows = [...document.querySelectorAll('#tierRows .trow')].map((r) => {
      const [l, m, c] = r.querySelectorAll('input');
      return { label: l.value.trim() || '?', min: Math.round(parseFloat(m.value) * 100), color: c.value };
    }).filter((t) => !isNaN(t.min));
    if (rows.length) { rows.sort((a, b) => b.min - a.min); rows[rows.length - 1].min = -99999; state.tiers = rows; save(); render(); }
  }
});

/* ---------- 백업 ---------- */
$('#btnBackup').onclick = () => $('#dlgBackup').showModal();
$('#bkExport').onclick = () => saveBlob(new Blob([JSON.stringify(state)], { type: 'application/json' }), 'rd-tei-backup.json');
$('#bkImport').onclick = () => $('#bkFile').click();
$('#bkFile').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const s = JSON.parse(await f.text());
    if (!Array.isArray(s.items)) throw 0;
    state = { title: s.title || state.title, items: s.items.map((i) => ({ id: i.id || uid(), name: String(i.name || '?'), bonus: Math.round(Number(i.bonus) || 0), img: i.img || '' })), tiers: s.tiers || state.tiers };
    $('#title').value = state.title; save(); render(); $('#dlgBackup').close(); toast('불러오기 완료');
  } catch (err) { toast('올바른 백업 파일이 아니에요'); }
};

/* ---------- 티어 이미지 내보내기 ---------- */
const imgCache = new Map();
function loadImg(src) {
  if (!src) return Promise.resolve(null);
  if (imgCache.has(src)) return imgCache.get(src);
  const p = new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
  imgCache.set(src, p); return p;
}
function wrap(g, text, maxW, maxLines) {
  const out = []; let cur = '';
  for (const ch of text) {
    if (g.measureText(cur + ch).width > maxW && cur) { out.push(cur); cur = ch; if (out.length === maxLines) break; } else cur += ch;
  }
  if (out.length < maxLines && cur) out.push(cur);
  else if (out.length === maxLines) out[maxLines - 1] = out[maxLines - 1].slice(0, -1) + '…';
  return out;
}
async function renderTierCanvas() {
  const W = 1280, LABEL = 150, CELL = 140, GAP = 10, PAD = 24, perRow = Math.floor((W - LABEL - PAD * 2 - GAP) / (CELL + GAP));
  const items = ranked(), ties = tieSet();
  const tiers = sortedTiers();
  const rows = tiers.map((t, ti) => ({ t, its: items.filter((i) => tierOf(score(i)) === t) }));
  const rowH = (n) => Math.max(1, Math.ceil(n / perRow)) * (CELL + GAP) + GAP;
  const HEAD = 90;
  const H = HEAD + rows.reduce((s, r) => s + rowH(r.its.length), 0) + 40;
  const dpr = 1, c = document.createElement('canvas'); c.width = W * dpr; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#14111f'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#f1eefc'; g.font = '800 40px system-ui,"Noto Sans KR","Malgun Gothic",sans-serif'; g.textBaseline = 'middle';
  g.fillText(state.title || '리듬게임 서열표', PAD, HEAD / 2 + 4);
  const ranks = new Map(); let ls = null, lr = 0; items.forEach((it, i) => { const s = score(it); const r = s === ls ? lr : i + 1; ls = s; lr = r; ranks.set(it.id, r); });
  let y = HEAD;
  for (const { t, its } of rows) {
    const h = rowH(its.length);
    g.fillStyle = '#1e1a30'; g.fillRect(PAD, y, W - PAD * 2, h);
    g.fillStyle = t.color; g.fillRect(PAD, y, LABEL, h);
    g.fillStyle = '#111'; g.textAlign = 'center'; g.font = '900 56px system-ui,sans-serif';
    g.fillText(t.label, PAD + LABEL / 2, y + h / 2 - 8);
    g.font = '600 18px system-ui,sans-serif'; g.fillStyle = 'rgba(0,0,0,.65)';
    g.fillText(t.min <= -9999 ? '그 외' : `≥ ${(t.min / 100).toFixed(2)}`, PAD + LABEL / 2, y + h / 2 + 34);
    g.textAlign = 'left';
    for (let k = 0; k < its.length; k++) {
      const it = its[k], x = PAD + LABEL + GAP + (k % perRow) * (CELL + GAP), yy = y + GAP + Math.floor(k / perRow) * (CELL + GAP);
      const img = await loadImg(it.img);
      if (img) { g.drawImage(img, x, yy, CELL, CELL); } else { g.fillStyle = '#272240'; g.fillRect(x, yy, CELL, CELL); }
      const grad = g.createLinearGradient(0, yy + CELL * 0.35, 0, yy + CELL);
      grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(1, 'rgba(0,0,0,.85)');
      g.fillStyle = grad; g.fillRect(x, yy, CELL, CELL);
      g.fillStyle = '#fff'; g.font = '700 15px system-ui,"Noto Sans KR","Malgun Gothic",sans-serif'; g.textBaseline = 'alphabetic';
      const lines = wrap(g, it.name, CELL - 12, 2);
      lines.forEach((ln, i) => g.fillText(ln, x + 6, yy + CELL - 26 - (lines.length - 1 - i) * 17));
      g.font = '800 16px system-ui,sans-serif'; g.fillStyle = t.color; g.fillText(fmt(score(it)), x + 6, yy + CELL - 6);
      g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(x, yy, 34, 24); g.fillStyle = '#fff'; g.font = '800 15px system-ui,sans-serif'; g.fillText('#' + ranks.get(it.id), x + 4, yy + 17);
      if (ties.has(it.bonus)) { g.strokeStyle = '#ff3b5c'; g.lineWidth = 4; g.strokeRect(x + 2, yy + 2, CELL - 4, CELL - 4); }
      g.textBaseline = 'middle';
    }
    y += h;
  }
  g.fillStyle = '#9b95b8'; g.font = '14px system-ui,sans-serif'; g.textAlign = 'right';
  g.fillText(new Date().toLocaleDateString('ko-KR') + ' · 10.0 + 보너스', W - PAD, H - 18);
  return c;
}
let lastBlob = null;
$('#btnExport').onclick = async () => {
  if (!state.items.length) return toast('먼저 곡을 추가하세요');
  const c = await renderTierCanvas();
  lastBlob = await new Promise((r) => c.toBlob(r, 'image/png'));
  $('#previewImg').src = URL.createObjectURL(lastBlob);
  $('#dlgPreview').showModal();
};
$('#previewSave').onclick = () => lastBlob && saveBlob(lastBlob, 'tier-list.png');

function blobToB64(b) { return new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(b); }); }
async function saveBlob(blob, filename) {
  const cap = window.Capacitor;
  if (cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.Filesystem) {
    try {
      const { Filesystem, Share } = cap.Plugins;
      const r = await Filesystem.writeFile({ path: filename, data: await blobToB64(blob), directory: 'CACHE' });
      await Share.share({ title: filename, url: r.uri, dialogTitle: '저장 / 공유' });
      return;
    } catch (e) { if (e && /cancel/i.test(String(e.message || e))) return; }
  }
  const file = new File([blob], filename, { type: blob.type });
  if (!window.electronAPI && navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('저장했어요: ' + filename);
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
render();
