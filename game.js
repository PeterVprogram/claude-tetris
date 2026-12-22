'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#9e9e9e', // N - tuerca (gris metálico)
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // N (tuerca)
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 8) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  recordClear(cleared);
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  SKINS[currentSkin].drawBlock(context, x, y, colorIndex, size, alpha);
}

function drawGrid() {
  ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--grid-line').trim();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'FIN DEL JUEGO';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  showGameOverRecords();
}

// ==== PAUSA ====
const pauseMenu = document.getElementById('pause-menu');
const resumeBtn = document.getElementById('pause-resume');
const pauseRestartBtn = document.getElementById('pause-restart');
const controlsBtn = document.getElementById('pause-controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelSel = document.getElementById('start-level');
const START_LEVEL_KEY = 'tetris-start-level';
const RESUME_GUARD_MS = 150;
let ignoreKeysUntil = 0;

function loadStartLevel() {
  const n = parseInt(localStorage.getItem(START_LEVEL_KEY), 10);
  return n >= 1 && n <= 10 ? n : 1;
}
let startLevel = loadStartLevel();

for (let i = 1; i <= 10; i++) {
  const opt = document.createElement('option');
  opt.value = i;
  opt.textContent = i;
  startLevelSel.appendChild(opt);
}
startLevelSel.value = startLevel;

function showPauseMenu() {
  pauseControls.classList.add('hidden');
  controlsBtn.textContent = 'Ver controles';
  pauseMenu.classList.remove('hidden');
  resumeBtn.focus();
}

function hidePauseMenu() {
  if (pauseMenu.classList.contains('hidden')) return;
  pauseMenu.classList.add('hidden');
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  ignoreKeysUntil = performance.now() + RESUME_GUARD_MS;
}

resumeBtn.addEventListener('click', () => { if (paused) togglePause(); });
pauseRestartBtn.addEventListener('click', init);
controlsBtn.addEventListener('click', () => {
  const show = pauseControls.classList.toggle('hidden') === false;
  controlsBtn.textContent = show ? 'Ocultar controles' : 'Ver controles';
});
startLevelSel.addEventListener('change', () => {
  startLevel = parseInt(startLevelSel.value, 10);
  localStorage.setItem(START_LEVEL_KEY, String(startLevel));
});
// ==== FIN PAUSA ====

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    dropAccum = 0;
    hidePauseMenu();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    showPauseMenu();
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  if (gameOver) return;
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  resetRunRecords();
  started = true;
  board = createBoard();
  score = 0;
  lines = 0;
  level = startLevel;
  paused = false;
  gameOver = false;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  hidePauseMenu();
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (!started || isTypingName(e)) return;
  if (e.code === 'KeyP' || e.code === 'Escape') { if (!e.repeat) togglePause(); return; }
  if (paused || gameOver || performance.now() < ignoreKeysUntil) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

// ==== RECORDS ====
const RECORDS_KEY = 'tetris-records';
const MAX_RECORDS = 5;
const NAME_MAX = 12;

const startScreen = document.getElementById('start-screen');
const playBtn = document.getElementById('play-btn');
const startRecordsEl = document.getElementById('start-records');
const startStatsEl = document.getElementById('start-stats');
const startResetBtn = document.getElementById('start-reset-btn');
const gameoverRecords = document.getElementById('gameover-records');
const newRecordEl = document.getElementById('new-record');
const nameForm = document.getElementById('name-form');
const nameInput = document.getElementById('name-input');
const overlayRecordsEl = document.getElementById('overlay-records');
const overlayStatsEl = document.getElementById('overlay-stats');
const overlayResetBtn = document.getElementById('overlay-reset-btn');

let started = false;
let combo = 0;
let maxComboRun = 0;
let currentEntry = null;

function loadRecords() {
  const empty = { top: [], bestCombo: 0, maxLines: 0 };
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!data || typeof data !== 'object' || !Array.isArray(data.top)) return empty;
    const top = data.top
      .filter(e => e && typeof e === 'object' && Number.isFinite(e.score))
      .map(e => ({
        name: String(e.name || 'Anónimo').slice(0, NAME_MAX),
        score: e.score,
        lines: Number.isFinite(e.lines) ? e.lines : 0,
        combo: Number.isFinite(e.combo) ? e.combo : 0,
        date: String(e.date || ''),
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_RECORDS);
    return {
      top,
      bestCombo: Number.isFinite(data.bestCombo) ? data.bestCombo : 0,
      maxLines: Number.isFinite(data.maxLines) ? data.maxLines : 0,
    };
  } catch (err) {
    return empty;
  }
}

function saveRecords(rec) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(rec)); } catch (err) { /* sin almacenamiento */ }
}

function isTypingName(e) {
  return e.target === nameInput || (e.target && e.target.tagName === 'INPUT');
}

// Llamado desde clearLines() en cada bloqueo de pieza.
function recordClear(cleared) {
  combo = cleared ? combo + 1 : 0;
  if (combo > maxComboRun) maxComboRun = combo;
}

function resetRunRecords() {
  combo = 0;
  maxComboRun = 0;
  currentEntry = null;
  gameoverRecords.classList.add('hidden');
  newRecordEl.classList.add('hidden');
  nameForm.classList.add('hidden');
  startScreen.classList.add('hidden');
}

function qualifies(rec, sc) {
  return sc > 0 && (rec.top.length < MAX_RECORDS || sc > rec.top[rec.top.length - 1].score);
}

function renderRecords(listEl, rec, highlight) {
  listEl.textContent = '';
  if (!rec.top.length) {
    const li = document.createElement('li');
    li.className = 'rec-empty';
    li.textContent = 'Sin récords todavía';
    listEl.appendChild(li);
    return;
  }
  rec.top.forEach((e, i) => {
    const li = document.createElement('li');
    if (highlight && e === highlight) li.className = 'rec-current';
    const parts = [`${i + 1}.`, e.name, e.score.toLocaleString(), `${e.lines} lín.`, `x${e.combo}`];
    parts.forEach((txt, k) => {
      const span = document.createElement('span');
      span.className = 'rec-col rec-col-' + k;
      span.textContent = txt;
      li.appendChild(span);
    });
    li.title = e.date ? new Date(e.date).toLocaleString() : '';
    listEl.appendChild(li);
  });
}

function renderStats(el, rec) {
  el.textContent = `Mejor combo: ${rec.bestCombo} · Máx. líneas: ${rec.maxLines}`;
}

function refreshRecordsViews(highlight) {
  const rec = loadRecords();
  renderRecords(startRecordsEl, rec, null);
  renderStats(startStatsEl, rec);
  renderRecords(overlayRecordsEl, rec, highlight);
  renderStats(overlayStatsEl, rec);
  return rec;
}

function showStartScreen() {
  started = false;
  refreshRecordsViews(null);
  startScreen.classList.remove('hidden');
}

function showGameOverRecords() {
  const rec = loadRecords();
  // estadísticas globales (se guardan siempre, aunque no entre al top 5)
  rec.bestCombo = Math.max(rec.bestCombo, maxComboRun);
  rec.maxLines = Math.max(rec.maxLines, lines);
  saveRecords(rec);
  gameoverRecords.classList.remove('hidden');
  if (qualifies(rec, score)) {
    newRecordEl.classList.remove('hidden');
    nameForm.classList.remove('hidden');
    nameInput.value = '';
    refreshRecordsViews(null);
    nameInput.focus();
  } else {
    refreshRecordsViews(null);
  }
}

nameForm.addEventListener('submit', e => {
  e.preventDefault();
  const rec = loadRecords();
  if (!qualifies(rec, score) || currentEntry) return;
  const entry = {
    name: nameInput.value.trim().slice(0, NAME_MAX) || 'Anónimo',
    score,
    lines,
    combo: maxComboRun,
    date: new Date().toISOString(),
  };
  rec.top.push(entry);
  rec.top.sort((a, b) => b.score - a.score);
  rec.top = rec.top.slice(0, MAX_RECORDS);
  saveRecords(rec);
  currentEntry = entry;
  nameForm.classList.add('hidden');
  // recargar y localizar la entrada guardada para resaltarla
  const saved = loadRecords();
  const match = saved.top.find(x => x.date === entry.date && x.score === entry.score && x.name === entry.name);
  renderRecords(overlayRecordsEl, saved, match);
  renderRecords(startRecordsEl, saved, null);
  renderStats(overlayStatsEl, saved);
  renderStats(startStatsEl, saved);
  restartBtn.focus();
});

function resetRecordsConfirm() {
  if (!confirm('¿Borrar todos los récords?')) return;
  try { localStorage.removeItem(RECORDS_KEY); } catch (err) { /* nada */ }
  refreshRecordsViews(null);
  if (currentEntry) { nameForm.classList.add('hidden'); newRecordEl.classList.add('hidden'); }
}

startResetBtn.addEventListener('click', resetRecordsConfirm);
overlayResetBtn.addEventListener('click', resetRecordsConfirm);
playBtn.addEventListener('click', init);
// ==== FIN RECORDS ====

const themeToggle = document.getElementById('theme-toggle');
const toggleIcon = themeToggle.querySelector('.toggle-icon');
const toggleLabel = themeToggle.querySelector('.toggle-label');

function applyTheme(isLight) {
  if (isLight) {
    document.body.classList.add('light-mode');
    toggleIcon.textContent = '☀';
    toggleLabel.textContent = 'OSCURO';
  } else {
    document.body.classList.remove('light-mode');
    toggleIcon.textContent = '☾';
    toggleLabel.textContent = 'CLARO';
  }
}

const savedTheme = localStorage.getItem('tetris-theme');
applyTheme(savedTheme === 'light');

themeToggle.addEventListener('click', () => {
  const isLight = !document.body.classList.contains('light-mode');
  applyTheme(isLight);
  localStorage.setItem('tetris-theme', isLight ? 'light' : 'dark');
});

// ==== SKINS ====
const RETRO_COLORS = COLORS;

function roundRectPath(context, px, py, w, h, r) {
  context.beginPath();
  context.moveTo(px + r, py);
  context.arcTo(px + w, py, px + w, py + h, r);
  context.arcTo(px + w, py + h, px, py + h, r);
  context.arcTo(px, py + h, px, py, r);
  context.arcTo(px, py, px + w, py, r);
  context.closePath();
}

const SKINS = {
  retro: {
    name: 'Retro',
    colors: RETRO_COLORS,
    background: null, // usa el fondo del tema claro/oscuro
    gridLine: null,
    drawBlock(context, x, y, colorIndex, size, alpha) {
      context.globalAlpha = alpha ?? 1;
      context.fillStyle = this.colors[colorIndex];
      context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
      context.globalAlpha = 1;
    }
  },
  neon: {
    name: 'Neón',
    colors: [null, '#00f5ff', '#fff700', '#d400ff', '#39ff14', '#ff073a', '#4d7cff', '#ff9500', '#c0c0c0'],
    background: '#000000',
    gridLine: '#1a1a2a',
    drawBlock(context, x, y, colorIndex, size, alpha) {
      const color = this.colors[colorIndex];
      context.save();
      context.globalAlpha = alpha ?? 1;
      context.shadowColor = color;
      context.shadowBlur = 12;
      context.fillStyle = '#000000';
      context.fillRect(x * size + 3, y * size + 3, size - 6, size - 6);
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(x * size + 3, y * size + 3, size - 6, size - 6);
      context.shadowBlur = 0;
      context.shadowColor = 'transparent';
      context.fillStyle = color;
      context.globalAlpha = (alpha ?? 1) * 0.35;
      context.fillRect(x * size + 5, y * size + 5, size - 10, size - 10);
      context.restore();
    }
  },
  pastel: {
    name: 'Pastel',
    colors: [null, '#a8e6ef', '#fff1b8', '#d9b8f0', '#b8e8c0', '#f5b8b8', '#b8d4f5', '#f9d3a8', '#cfcfd6'],
    background: null,
    gridLine: null,
    drawBlock(context, x, y, colorIndex, size, alpha) {
      const px = x * size + 1.5, py = y * size + 1.5, w = size - 3;
      context.save();
      context.globalAlpha = alpha ?? 1;
      roundRectPath(context, px, py, w, w, size * 0.25);
      context.fillStyle = this.colors[colorIndex];
      context.fill();
      context.fillStyle = 'rgba(255,255,255,0.35)';
      roundRectPath(context, px + 3, py + 3, w - 6, w * 0.3, size * 0.12);
      context.fill();
      context.restore();
    }
  },
  pixel: {
    name: 'Pixel art',
    colors: [null, '#29b6f6', '#fdd835', '#ab47bc', '#66bb6a', '#ef5350', '#5c6bc0', '#ff9800', '#78909c'],
    background: null,
    gridLine: null,
    drawBlock(context, x, y, colorIndex, size, alpha) {
      const px = x * size, py = y * size, u = Math.max(2, Math.floor(size / 8));
      context.save();
      context.globalAlpha = alpha ?? 1;
      context.fillStyle = this.colors[colorIndex];
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      // bisel claro (arriba/izquierda) y oscuro (abajo/derecha)
      context.fillStyle = 'rgba(255,255,255,0.45)';
      context.fillRect(px + 1, py + 1, size - 2, u);
      context.fillRect(px + 1, py + 1, u, size - 2);
      context.fillStyle = 'rgba(0,0,0,0.4)';
      context.fillRect(px + 1, py + size - 1 - u, size - 2, u);
      context.fillRect(px + size - 1 - u, py + 1, u, size - 2);
      // textura de cuadritos claros y oscuros
      for (let i = u * 2; i < size - u * 2 - 1; i += u * 2) {
        for (let j = u * 2; j < size - u * 2 - 1; j += u * 2) {
          context.fillStyle = ((i + j) / (u * 2)) % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)';
          context.fillRect(px + i, py + j, u, u);
        }
      }
      context.restore();
    }
  }
};

let currentSkin = 'retro';
const skinSelect = document.getElementById('skin-select');

function applySkin(name) {
  if (!Object.prototype.hasOwnProperty.call(SKINS, name)) name = 'retro';
  currentSkin = name;
  const skin = SKINS[name];
  for (const key in SKINS) document.body.classList.toggle('skin-' + key, key === name);
  // fondo de los canvas y rejilla: si la skin los define, sobrescribe el tema
  const style = document.body.style;
  if (skin.background) style.setProperty('--canvas-bg', skin.background);
  else style.removeProperty('--canvas-bg');
  if (skin.gridLine) style.setProperty('--grid-line', skin.gridLine);
  else style.removeProperty('--grid-line');
  skinSelect.value = name;
  if (board && current && next) { draw(); drawNext(); }
}

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
  localStorage.setItem('tetris-skin', currentSkin);
  skinSelect.blur(); // evita que las teclas del juego cambien el selector
});
// ==== FIN SKINS ====

applySkin(localStorage.getItem('tetris-skin') || 'retro');
showStartScreen();
