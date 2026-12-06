// App shell: screens, calibration flow, game loop, and fan-out of each floor
// frame to the screen, the projector window and the LEDs.

import { makeFloorMapping } from './homography.js';
import { FootTracker } from './feet.js';
import { Game, makeChart, DIFFICULTIES, stepBeat, comboMultiplier } from './game.js';
import { cornerFrame, occupancyFrame, idleFrame, playFrame, approachSeconds, COLORS } from './frames.js';
import { drawFloor, padFromPoint } from './floor.js';
import { Music, TRACKS, TRACK_OFFSET, trackDuration } from './music.js';
import { detectTempo, toMono } from './tempo.js';
import { Camera, PoseTracker } from './tracker.js';
import { LedLink } from './led.js';

const $ = (id) => document.getElementById(id);

// ---------- persistent state ----------

const STORE = 'lepesfeny.';
function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(STORE + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(key, value) {
  try {
    localStorage.setItem(STORE + key, JSON.stringify(value));
  } catch {
    // storage unavailable (private mode): settings just won't persist
  }
}

const settings = {
  facing: 'environment',
  latencyMs: 120,
  textRotation: 0,
  showCamera: true,
  trackId: 'warmup',
  difficulty: 'easy',
  ...load('settings', {}),
};
const best = load('best', {});
let calibration = load('calibration', null);
let mapping = calibration ? makeFloorMapping(calibration.points) : null;

// ---------- devices ----------

const video = $('cam');
const camWrap = $('camWrap');
const camOverlay = $('camOverlay');
const music = new Music();
const camera = new Camera(video);
const pose = new PoseTracker();
const feet = new FootTracker();
const led = new LedLink();
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('lepesfeny') : null;

/** Pads pressed by touch / keyboard: pad -> performance.now() of the press. */
const manual = new Map();
const pointers = new Map();
let latestFeet = [null, null];
let lastPoseAt = 0;

let screen = 'home';
let play = null;
const calib = { phase: null, points: [], snapshot: null, shootAt: 0, pending: null };

// ---------- small helpers ----------

let toastTimer = 0;
function toast(message, ms = 4000) {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, ms);
}

function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function segmented(container, options, current, onPick) {
  container.replaceChildren(
    ...options.map(([value, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.classList.toggle('selected', value === current);
      button.addEventListener('click', () => onPick(value));
      return button;
    }),
  );
}

const formatTime = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on) wakeLock = await navigator.wakeLock?.request('screen');
    else {
      await wakeLock?.release();
      wakeLock = null;
    }
  } catch {
    // not critical
  }
}

// ---------- camera + tracking ----------

function mountCamera(slot) {
  if (slot) slot.appendChild(camWrap);
  else document.body.insertBefore(camWrap, document.body.children[1]);
  // Re-parenting a <video> may pause it.
  if (camera.active) video.play().catch(() => {});
}

async function startCamera() {
  if (!camera.active) await camera.start(settings.facing);
  camWrap.style.setProperty('--aspect', String(camera.aspect));
}

async function startTracking() {
  await startCamera();
  await pose.load();
  pose.run(video, onPose);
}

function stopTracking() {
  pose.stop();
  camera.stop();
  feet.reset();
  latestFeet = [null, null];
}

function activeMapping() {
  return screen === 'calib' && calib.pending ? calib.pending.mapping : mapping;
}

function onPose({ t, feet: points }) {
  latestFeet = points;
  if (points[0] || points[1]) lastPoseAt = t;
  const m = activeMapping();
  if (!m) return;
  points.forEach((p, i) => feet.update(i, p ? m.imageToFloor(p.x, p.y) : null, t));
}

/** Pads with a foot (or finger) on them right now: pad -> performance.now() of arrival. */
function liveOccupancy() {
  const out = pose.running ? feet.occupancy() : new Map();
  for (const [pad, since] of manual) {
    if (!out.has(pad) || since > out.get(pad)) out.set(pad, since);
  }
  return out;
}

// ---------- navigation ----------

function show(name) {
  screen = name;
  document.body.dataset.screen = name;
  document.querySelectorAll('.screen').forEach((el) => el.classList.toggle('active', el.id === `screen-${name}`));
}

function navigate(name) {
  if (screen === 'calib') {
    calib.phase = null;
    calib.pending = null;
    $('screen-calib').classList.remove('see-through');
  }
  if (screen === 'play') {
    music.stop();
    play = null;
    keepAwake(false);
  }
  manual.clear();
  pointers.clear();
  mountCamera(null);
  if (name === 'home') {
    stopTracking();
    renderHome();
  }
  if (name === 'select') renderSelect();
  if (name === 'settings') renderSettings();
  show(name);
}

document.querySelectorAll('[data-nav]').forEach((el) => {
  el.addEventListener('click', () => navigate(el.dataset.nav));
});

// ---------- home ----------

function renderHome() {
  $('calibStatus').textContent = mapping ? 'Kész ✓ (koppints a teszthez)' : 'Nincs kalibrálva';
  $('btnCalib').classList.toggle('ok', !!mapping);
  $('ledStatus').textContent = !led.supported
    ? 'Ebben a böngészőben nem elérhető'
    : led.connected
      ? `Csatlakoztatva: ${led.name} ✓`
      : 'Nincs csatlakoztatva';
  $('btnLed').classList.toggle('ok', led.connected);
}

$('btnPlay').addEventListener('click', () => {
  music.context(); // unlock audio inside the tap
  navigate('select');
});

$('btnLed').addEventListener('click', async () => {
  if (!led.supported) {
    toast('Ez a böngésző nem tud Bluetooth-eszközhöz csatlakozni. Androidon vagy számítógépen Chrome kell hozzá.');
    return;
  }
  if (led.connected) {
    led.disconnect();
    return;
  }
  try {
    await led.connect();
  } catch (err) {
    if (err.name !== 'NotFoundError') toast(`Nem sikerült csatlakozni: ${err.message}`);
  }
});
led.onchange = renderHome;

$('btnDisplay').addEventListener('click', () => {
  if (!channel) {
    toast('Ez a böngésző nem támogatja a külön kivetítő ablakot.');
    return;
  }
  window.open('display.html', 'lepesfeny-display', 'popup,width=900,height=900');
});

$('btnFullscreen').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
});

$('btnSettings').addEventListener('click', () => navigate('settings'));

// ---------- settings ----------

function renderSettings() {
  const update = (patch) => {
    Object.assign(settings, patch);
    save('settings', settings);
    renderSettings();
  };
  segmented($('setFacing'), [['environment', 'Hátsó kamera'], ['user', 'Elülső (szelfi)']], settings.facing, (facing) => update({ facing }));
  segmented($('setRotation'), [[0, '0°'], [90, '90°'], [180, '180°'], [270, '270°']], settings.textRotation, (textRotation) => update({ textRotation }));
  $('setLatency').value = settings.latencyMs;
  $('setLatencyOut').textContent = settings.latencyMs;
  $('setShowCamera').checked = settings.showCamera;
}

$('setLatency').addEventListener('input', (e) => {
  settings.latencyMs = Number(e.target.value);
  $('setLatencyOut').textContent = settings.latencyMs;
  save('settings', settings);
});

$('setShowCamera').addEventListener('change', (e) => {
  settings.showCamera = e.target.checked;
  save('settings', settings);
});

// ---------- calibration ----------

const CALIB_TEXT = {
  aim: 'Állítsd be a telefont úgy, hogy a kamera a teljes táncterületet és téged is tetőtől talpig lásson. Utána lépj ki a képből, és indítsd a fotót: a kivetítő / a LED-ek közben megmutatják a pálya négy sarkát.',
  tap: 'Koppints a fotón sorban a pálya négy sarkára: 1 → 2 → 3 → 4.',
  verify: 'Lépkedj a mezőkön! A pöttyök a felismert lábaid (B = bal, J = jobb); a kiemelt mező az, amelyiken a játék érzékel.',
};

function setCalibPhase(phase) {
  calib.phase = phase;
  $('screen-calib').classList.toggle('see-through', phase === 'markers');
  $('calibText').textContent = CALIB_TEXT[phase] ?? '';
  $('btnCalibShoot').hidden = phase !== 'aim';
  $('btnCalibUndo').hidden = phase !== 'tap';
  $('btnCalibSave').hidden = !(phase === 'verify' && calib.pending);
  $('btnCalibRedo').hidden = phase !== 'verify' && phase !== 'tap';
  updateCalibNote();
}

function updateCalibNote() {
  let note = '';
  if (calib.phase === 'aim') {
    note = 'Nincs kivetítőd vagy LED-ed? Jelölj ki a padlón egy négyzetet (pl. ragasztószalaggal), és a fotón így koppints a sarkaira: bal felső → jobb felső → jobb alsó → bal alsó.';
  } else if (calib.phase === 'tap') {
    note = `${calib.points.length} / 4 sarok megjelölve.`;
  } else if (calib.phase === 'verify') {
    if (!pose.ready) note = 'Mozgásfelismerő betöltése…';
    else if (performance.now() - lastPoseAt > 1500) note = 'Nem látom a lábad – állj a kamera elé úgy, hogy tetőtől talpig látsszál.';
    else if (calib.pending) note = 'Ha a kiemelt mező követi a lépéseidet, mentsd el. Ha nem, kalibrálj újra.';
  }
  if ($('calibNote').textContent !== note) $('calibNote').textContent = note;
}

async function openCalibration() {
  navigate('calib');
  mountCamera($('calibSlot'));
  calib.points = [];
  calib.pending = null;
  setCalibPhase(mapping ? 'verify' : 'aim');
  try {
    await startCamera();
    if (calibration && Math.abs(camera.aspect - calibration.aspect) > 0.02) {
      toast('A kamerakép formátuma megváltozott (elfordult a telefon?) – kalibrálj újra.');
    }
    await startTracking();
  } catch (err) {
    toast(cameraErrorText(err), 7000);
  }
}

function cameraErrorText(err) {
  if (err?.name === 'NotAllowedError') return 'Nincs engedély a kamerához. Engedélyezd a böngészőben, majd próbáld újra.';
  if (err?.name === 'NotFoundError') return 'Nem találok kamerát ezen az eszközön.';
  if (!camera.active) return `A kamera nem indult el: ${err?.message ?? err}`;
  return `A mozgásfelismerő nem töltődött be (kell hozzá internet): ${err?.message ?? err}`;
}

function takeSnapshot() {
  const scale = Math.min(1, 1280 / (video.videoWidth || 1280));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  calib.snapshot = canvas;
}

$('btnCalib').addEventListener('click', openCalibration);

$('btnCalibShoot').addEventListener('click', () => {
  if (!camera.active) {
    toast('A kamera még nem indult el.');
    return;
  }
  calib.shootAt = performance.now() + 3000;
  setCalibPhase('markers');
});

$('btnCalibUndo').addEventListener('click', () => {
  calib.points.pop();
  updateCalibNote();
});

$('btnCalibRedo').addEventListener('click', () => {
  calib.points = [];
  calib.pending = null;
  setCalibPhase('aim');
});

$('btnCalibSave').addEventListener('click', () => {
  calibration = { points: calib.pending.points, aspect: camera.aspect };
  mapping = calib.pending.mapping;
  calib.pending = null;
  save('calibration', calibration);
  toast('Kalibráció elmentve.');
  setCalibPhase('verify');
});

camOverlay.addEventListener('pointerdown', (e) => {
  if (screen !== 'calib' || calib.phase !== 'tap') return;
  const rect = camOverlay.getBoundingClientRect();
  calib.points.push([(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height]);
  if (calib.points.length === 4) {
    const m = makeFloorMapping(calib.points);
    if (!m) {
      toast('Ez a négy pont nem ad ki négyszöget. Körbe haladva jelöld meg a sarkokat: 1 → 2 → 3 → 4.');
      calib.points = [];
    } else {
      calib.pending = { points: calib.points.slice(), mapping: m };
      feet.reset();
      setCalibPhase('verify');
    }
  }
  updateCalibNote();
});

function calibFrame(now) {
  if (calib.phase === 'markers') {
    const left = calib.shootAt - now;
    if (left > 0) return cornerFrame({ text: String(Math.ceil(left / 1000)), sub: '' });
    takeSnapshot();
    setCalibPhase('tap');
  }
  if (calib.phase === 'verify') {
    updateCalibNote();
    return occupancyFrame(liveOccupancy());
  }
  return cornerFrame();
}

// ---------- camera overlay (grid, feet, calibration taps) ----------

function drawCamOverlay() {
  const w = camOverlay.clientWidth;
  const h = camOverlay.clientHeight;
  if (w < 8 || h < 8) return;
  const dpr = window.devicePixelRatio || 1;
  if (camOverlay.width !== Math.round(w * dpr) || camOverlay.height !== Math.round(h * dpr)) {
    camOverlay.width = Math.round(w * dpr);
    camOverlay.height = Math.round(h * dpr);
  }
  const ctx = camOverlay.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const tapping = screen === 'calib' && calib.phase === 'tap';

  if (tapping && calib.snapshot) ctx.drawImage(calib.snapshot, 0, 0, w, h);

  const m = activeMapping();
  if (m && !tapping && (screen === 'play' || calib.phase === 'verify')) {
    // Pads the game currently senses a foot on.
    ctx.fillStyle = 'rgba(255, 60, 170, 0.5)';
    for (const pad of liveOccupancy().keys()) {
      const u = (pad % 3) / 3;
      const v = Math.floor(pad / 3) / 3;
      ctx.beginPath();
      [[u, v], [u + 1 / 3, v], [u + 1 / 3, v + 1 / 3], [u, v + 1 / 3]].forEach(([a, b], i) => {
        const [x, y] = m.floorToImage(a, b);
        if (i) ctx.lineTo(x * w, y * h);
        else ctx.moveTo(x * w, y * h);
      });
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i <= 3; i++) {
      for (const [a, b] of [[[i / 3, 0], [i / 3, 1]], [[0, i / 3], [1, i / 3]]]) {
        const [x1, y1] = m.floorToImage(...a);
        const [x2, y2] = m.floorToImage(...b);
        ctx.moveTo(x1 * w, y1 * h);
        ctx.lineTo(x2 * w, y2 * h);
      }
    }
    ctx.stroke();
  }

  const dot = (x, y, color, label) => {
    ctx.beginPath();
    ctx.arc(x * w, y * h, 9, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#000';
    ctx.stroke();
    if (label) {
      ctx.fillStyle = '#000';
      ctx.font = '700 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x * w, y * h + 0.5);
    }
  };

  if (tapping) {
    if (calib.points.length > 1) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      calib.points.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
      ctx.stroke();
    }
    calib.points.forEach(([x, y], i) => dot(x, y, `rgb(${COLORS.corner[i].join(',')})`, String(i + 1)));
  } else {
    latestFeet.forEach((p, i) => p && dot(p.x, p.y, i === 0 ? '#ff3caa' : '#2896ff', i === 0 ? 'B' : 'J'));
  }
}

// ---------- song selection ----------

let userSong = null;

function renderSelect() {
  const pick = (patch) => {
    Object.assign(settings, patch);
    save('settings', settings);
    renderSelect();
  };
  const usingFile = settings.trackId === 'file' && userSong;
  if (!usingFile && !TRACKS.some((t) => t.id === settings.trackId)) settings.trackId = TRACKS[0].id;

  $('trackList').replaceChildren(
    ...TRACKS.map((track) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card';
      card.classList.toggle('selected', !usingFile && track.id === settings.trackId);
      const title = document.createElement('strong');
      title.textContent = track.name;
      const info = document.createElement('small');
      const record = best[`${track.id}:${settings.difficulty}`];
      info.textContent = `${track.bpm} BPM · ${formatTime(trackDuration(track))}${record ? ` · Legjobb: ${record}` : ''}`;
      card.append(title, info);
      card.addEventListener('click', () => pick({ trackId: track.id }));
      return card;
    }),
  );

  document.querySelector('.card.file').classList.toggle('selected', !!usingFile);
  $('fileTempo').hidden = !usingFile;
  if (userSong) {
    $('fileStatus').textContent = `${userSong.name} · ${formatTime(userSong.buffer.duration)}${userSong.detected ? '' : ' · a tempót nem sikerült felismerni, add meg kézzel'}`;
    $('fileBpm').value = userSong.bpm;
    $('fileOffset').value = userSong.offset.toFixed(2);
  }

  segmented($('difficulty'), Object.entries(DIFFICULTIES).map(([id, d]) => [id, d.label]), settings.difficulty, (difficulty) => pick({ difficulty }));

  $('inputInfo').textContent = mapping
    ? 'A kamera követi a lépéseidet. (Érintéssel és billentyűzettel is játszható.)'
    : 'A kamera nincs kalibrálva: most érintéssel vagy billentyűzettel játszhatsz. A kamerás játékhoz a főmenüben kalibrálj.';
}

$('fileInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  $('fileStatus').textContent = 'Betöltés és tempóelemzés…';
  try {
    const buffer = await music.decodeFile(file);
    await new Promise((resolve) => setTimeout(resolve, 30)); // let the status text paint
    const tempo = detectTempo(toMono(buffer), buffer.sampleRate);
    userSong = {
      id: `file:${file.name}:${file.size}`,
      name: file.name.replace(/\.[^.]+$/, ''),
      buffer,
      bpm: tempo?.bpm ?? 120,
      offset: tempo?.offset ?? 0,
      detected: !!tempo,
    };
    settings.trackId = 'file';
    renderSelect();
  } catch {
    $('fileStatus').textContent = 'Ezt a fájlt nem sikerült megnyitni.';
  }
});

$('fileBpm').addEventListener('change', (e) => {
  const bpm = Number(e.target.value);
  if (userSong && bpm >= 50 && bpm <= 220) userSong.bpm = bpm;
});

$('fileOffset').addEventListener('change', (e) => {
  const offset = Number(e.target.value);
  if (userSong && offset >= 0) userSong.offset = offset;
});

// ---------- game ----------

async function startGame() {
  music.context(); // unlock audio inside the tap
  const button = $('btnStart');
  button.disabled = true;
  button.textContent = 'Betöltés…';
  try {
    let song;
    if (settings.trackId === 'file' && userSong) {
      song = userSong;
    } else {
      const track = TRACKS.find((t) => t.id === settings.trackId) ?? TRACKS[0];
      song = { id: track.id, name: track.name, bpm: track.bpm, offset: TRACK_OFFSET, buffer: await music.renderTrack(track) };
    }
    const chart = makeChart({
      bpm: song.bpm,
      offset: song.offset,
      duration: song.buffer.duration,
      difficulty: settings.difficulty,
      seed: hash(song.id + settings.difficulty),
    });
    if (!chart.length) {
      toast('Ez a zene túl rövid a játékhoz.');
      return;
    }

    let useCamera = false;
    if (mapping) {
      try {
        await startTracking();
        useCamera = true;
      } catch (err) {
        toast(`Kamera nélkül indul a játék. ${cameraErrorText(err)}`, 6000);
      }
    }
    if (screen !== 'select') return; // the player left while loading

    const game = new Game(chart);
    feet.reset();
    manual.clear();
    show('play');
    play = {
      song,
      game,
      useCamera,
      approach: approachSeconds(stepBeat(song.bpm)),
      firstNote: chart[0].t,
      endAt: Math.min(song.buffer.duration, game.lastNoteTime + 3),
      paused: false,
      key: `${song.id}:${settings.difficulty}`,
    };
    mountCamera(useCamera ? $('playSlot') : null);
    $('playSlot').classList.toggle('off', !(useCamera && settings.showCamera));
    $('pauseMenu').hidden = true;
    music.play(song.buffer, 0.6);
    keepAwake(true);
  } catch (err) {
    toast(`Nem sikerült elindítani: ${err?.message ?? err}`);
  } finally {
    button.disabled = false;
    button.textContent = 'Indítás';
  }
}

function gameFrame() {
  const t = music.time();
  const { game } = play;
  const occupancy = liveOccupancy();

  if (!play.paused) {
    // Convert arrival times to song time; camera detections are older than they look.
    const now = performance.now();
    const cameraLag = play.useCamera ? settings.latencyMs / 1000 : 0;
    const inSongTime = new Map();
    for (const [pad, since] of occupancy) {
      const lag = manual.get(pad) === since ? 0 : cameraLag;
      inSongTime.set(pad, t - (now - since) / 1000 - lag);
    }
    game.update(t, inSongTime, cameraLag);

    $('hudScore').textContent = game.score;
    const multiplier = comboMultiplier(game.combo);
    $('hudCombo').textContent = multiplier > 1 ? `szorzó ×${multiplier}` : '';
    $('hudProgress').style.width = `${Math.min(100, Math.max(0, (t / play.endAt) * 100))}%`;
  }

  const frame = playFrame(game, t, play.approach);
  if (t < play.firstNote - play.approach - 0.2) {
    frame.center = { text: 'Készülj!', sub: play.song.name, color: COLORS.foot };
  }
  for (const pad of occupancy.keys()) frame.pads[pad].foot = true;

  if (!play.paused && t > play.endAt) finishGame();
  return frame;
}

function finishGame() {
  const result = play.game.results();
  const previous = best[play.key] ?? 0;
  const record = result.score > previous;
  if (record) {
    best[play.key] = result.score;
    save('best', best);
  }
  $('resTitle').textContent = play.song.name;
  $('resStars').replaceChildren(
    ...Array.from({ length: 5 }, (_, i) => {
      const star = document.createElement('span');
      star.textContent = '★';
      star.classList.toggle('off', i >= result.stars);
      return star;
    }),
  );
  $('resScore').textContent = result.score;
  $('resBest').textContent = record ? 'Új rekord!' : `Eddigi legjobb: ${previous}`;
  $('resPerfect').textContent = result.perfect;
  $('resGood').textContent = result.good;
  $('resMiss').textContent = result.miss;
  $('resCombo').textContent = result.maxCombo;
  navigate('results');
}

$('btnStart').addEventListener('click', startGame);

$('btnAgain').addEventListener('click', () => {
  navigate('select');
  startGame();
});

function setPaused(paused) {
  if (!play || play.paused === paused) return;
  play.paused = paused;
  $('pauseMenu').hidden = !paused;
  if (paused) music.pause();
  else music.resume();
}

$('btnPause').addEventListener('click', () => setPaused(true));
$('btnResume').addEventListener('click', () => setPaused(false));
$('btnQuit').addEventListener('click', () => navigate('select'));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) setPaused(true);
});

// ---------- touch + keyboard input ----------

const playScreen = $('screen-play');

playScreen.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, .overlay')) return;
  const pad = padFromPoint(window.innerWidth, window.innerHeight, e.clientX, e.clientY);
  if (pad < 0) return;
  pointers.set(e.pointerId, pad);
  manual.set(pad, performance.now());
});

function releasePointer(e) {
  const pad = pointers.get(e.pointerId);
  if (pad === undefined) return;
  pointers.delete(e.pointerId);
  if (![...pointers.values()].includes(pad)) manual.delete(pad);
}
playScreen.addEventListener('pointerup', releasePointer);
playScreen.addEventListener('pointercancel', releasePointer);

const KEYS = {
  KeyQ: 0, KeyW: 1, KeyE: 2, KeyA: 3, KeyS: 4, KeyD: 5, KeyZ: 6, KeyY: 6, KeyX: 7, KeyC: 8,
  Numpad7: 0, Numpad8: 1, Numpad9: 2, Numpad4: 3, Numpad5: 4, Numpad6: 5, Numpad1: 6, Numpad2: 7, Numpad3: 8,
  ArrowUp: 1, ArrowLeft: 3, ArrowRight: 5, ArrowDown: 7,
};

window.addEventListener('keydown', (e) => {
  if (screen !== 'play' && !(screen === 'calib' && calib.phase === 'verify')) return;
  if (e.code === 'Escape' || e.code === 'Space') {
    if (play) setPaused(!play.paused);
    e.preventDefault();
    return;
  }
  const pad = KEYS[e.code];
  if (pad === undefined) return;
  e.preventDefault();
  if (!e.repeat) manual.set(pad, performance.now());
});

window.addEventListener('keyup', (e) => {
  const pad = KEYS[e.code];
  if (pad !== undefined) manual.delete(pad);
});

// ---------- render loop ----------

const floor = $('floor');
const floorCtx = floor.getContext('2d');

function resizeFloor() {
  const dpr = window.devicePixelRatio || 1;
  floor.width = Math.round(window.innerWidth * dpr);
  floor.height = Math.round(window.innerHeight * dpr);
  floorCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeFloor);
resizeFloor();

function tick() {
  requestAnimationFrame(tick);
  const now = performance.now();
  let frame;
  if (screen === 'play' && play) frame = gameFrame();
  else if (screen === 'calib' && calib.phase) frame = calibFrame(now);
  else frame = idleFrame(now / 1000);
  frame.textRotation = settings.textRotation;

  drawFloor(floorCtx, window.innerWidth, window.innerHeight, frame);
  channel?.postMessage(frame);
  led.send(frame);
  if (camWrap.parentElement !== document.body) drawCamOverlay();
}

renderHome();
requestAnimationFrame(tick);

// For debugging from the browser console and for the automated browser test.
window.lepesfeny = {
  get screen() {
    return screen;
  },
  get play() {
    return play;
  },
  get calib() {
    return calib;
  },
  music,
  feet,
  pose,
  manual,
};
