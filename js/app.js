import { Album } from './album.js';
import { Camera } from './camera.js';
import { GestureTracker } from './gestures.js';
import { Magic } from './magic.js';
import { MusicBox } from './sound.js';

const byId = id => document.getElementById(id);
const scene = byId('scene');
const guide = byId('instructions');
const magic = new Magic(byId('magic'), byId('painting'));
const music = new MusicBox();
const album = new Album(byId('album'), () => music.chime('page'));
let tracker = new GestureTracker();
let features = {};
let noticeTimer;
let statusUntil = 0;

function notice(text) {
  const box = byId('notice');
  clearTimeout(noticeTimer);
  box.textContent = text;
  box.hidden = false;
  noticeTimer = setTimeout(() => { box.hidden = true; }, 5000);
}

function setStatus(text) {
  const label = byId('camera-status');
  if (text !== label.textContent) label.textContent = text;
}

function liveStatus() {
  return !features.hands ? '微笑识别已就绪' : !features.face ? '手势识别已就绪' : '试试比耶拆礼物';
}

function showCamera({ phase, percent, canSwitch, features: available }) {
  const active = phase !== 'off';
  const ready = phase === 'live';
  const busy = phase === 'opening' || phase === 'switching';
  byId('start-panel').hidden = active;
  byId('live').hidden = !active;
  byId('live').classList.toggle('loading', !ready);
  byId('switch').hidden = !canSwitch;
  byId('stop').textContent = ready ? '关闭摄像头' : '取消';
  features = available || {};
  album.setCamera(active, features.hands);
  if (!active || busy) {
    tracker = new GestureTracker();
    statusUntil = 0;
    byId('notice').hidden = true;
  }
  if (!active) return;
  if (phase === 'opening') setStatus('请允许访问摄像头');
  if (phase === 'switching') setStatus('切换镜头中…');
  if (phase === 'loading') setStatus('准备动作识别 ' + percent + '%');
  if (ready) {
    setStatus(liveStatus());
    if (!features.face) notice('手势可以使用。微笑识别暂不可用，可点下方按钮放烟花。');
    if (!features.hands) notice('微笑可以放烟花。手势识别暂不可用，可点下方按钮拆开礼物。');
  }
}

const feedback = { palm: '左右移动改变风向', point: '用指尖画出星光', smile: '笑容点亮了烟花' };
const timers = new Map();
function highlight(action, ms) {
  const button = document.querySelector('[data-action="' + action + '"]');
  clearTimeout(timers.get(action));
  button.classList.add('active');
  timers.set(action, setTimeout(() => button.classList.remove('active'), ms));
}

function play(action, fromCamera = false) {
  if (guide.open) return;
  if (album.open) {
    if (action === 'close') album.dialog.close();
    if (action === 'prev' || action === 'next') album.turn(action === 'next' ? 1 : -1);
    return;
  }
  if (action === 'peace') {
    magic.paused = true;
    album.reveal();
  } else if (action === 'palm') magic.snow();
  else if (action === 'smile') magic.fireworks();
  else if (action === 'point') {
    if (!fromCamera) magic.traceHeart();
  } else return;
  byId('notice').hidden = true;
  music.chime(action);
  highlight(action, { palm: 4800, point: 2000, smile: 3100, peace: 850 }[action]);
  if (fromCamera && feedback[action]) {
    setStatus(feedback[action]);
    statusUntil = performance.now() + 2000;
  }
}

function recognize(sample, time) {
  const { actions, tip, palmX } = tracker.update(sample, time, album.open);
  for (const action of actions) play(action, true);
  if (album.open) return;
  if (tip) {
    magic.drawAt(tip.x * magic.w, tip.y * magic.h, true);
    highlight('point', 370);
  }
  if (palmX != null) {
    magic.blow(palmX);
    highlight('palm', 1150);
  }
  if (performance.now() > statusUntil) {
    if (tip) setStatus(feedback.point);
    else if (palmX != null) setStatus(feedback.palm);
    else if (sample.hand?.pose === 'peace') setStatus('保持一下，准备拆礼物');
    else if (sample.hand) setStatus('已看到你的手');
    else if (sample.smile != null) setStatus('试试微笑放烟花');
    else setStatus(liveStatus());
  }
}

const camera = new Camera(byId('preview'), {
  onState: showCamera, onError: notice, onSample: recognize,
  paused: () => guide.open || document.hidden,
  albumOpen: () => album.open
});
byId('camera').addEventListener('click', () => camera.start());
byId('switch').addEventListener('click', () => camera.switchLens());
for (const id of ['stop', 'album-stop']) byId(id).addEventListener('click', () => camera.stop());

for (const button of document.querySelectorAll('[data-action]')) {
  button.addEventListener('click', () => play(button.dataset.action));
}
byId('guide').addEventListener('click', () => {
  guide.showModal();
  magic.paused = true;
});
for (const dialog of [guide, album.dialog]) {
  for (const button of dialog.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => dialog.close());
  }
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (dialog === album.dialog || event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    magic.paused = guide.open || album.open;
  });
}

// Click the painted objects, or drag anywhere in the snow to draw.
let stroke;
const overUI = target => target.closest('button, .live, .actions, .utilities');
scene.addEventListener('pointerdown', event => {
  if (overUI(event.target) || !event.isPrimary || event.button !== 0) return;
  scene.setPointerCapture(event.pointerId);
  stroke = { x: event.clientX, y: event.clientY, moving: false };
});
scene.addEventListener('pointermove', event => {
  if (!event.isPrimary) return;
  const x = event.clientX;
  const y = event.clientY;
  if (!stroke) {
    scene.style.cursor = magic.hit(x, y) ? 'pointer' : '';
    return;
  }
  if (!stroke.moving && Math.hypot(x - stroke.x, y - stroke.y) < 6) return;
  stroke.moving = true;
  magic.heart = null;
  magic.drawAt(x, y);
});
scene.addEventListener('pointerup', event => {
  if (!stroke || !event.isPrimary) return;
  const { x, y, moving } = stroke;
  stroke = null;
  if (moving) return;
  const action = magic.hit(x, y);
  if (action) play(action);
  else {
    magic.burst(x, y);
    music.chime('page');
  }
});
scene.addEventListener('pointercancel', () => { stroke = null; });

function label(button, value) {
  button.setAttribute('aria-label', value);
  button.title = value;
}
const musicButton = byId('music');
musicButton.addEventListener('click', async () => {
  try {
    if (music.context) music.disable();
    else await music.enable();
  } catch {
    music.disable();
    notice('当前浏览器无法播放音乐。');
  }
  musicButton.setAttribute('aria-pressed', String(!!music.context));
  label(musicButton, music.context ? '关闭音乐' : '开启音乐');
});

const fullscreen = byId('fullscreen');
if (document.fullscreenEnabled && document.documentElement.requestFullscreen) {
  fullscreen.hidden = false;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { notice('当前浏览器暂时无法切换全屏。'); }
  });
  document.addEventListener('fullscreenchange', () => {
    const full = !!document.fullscreenElement;
    fullscreen.querySelector('use').setAttribute('href', full ? '#ico-collapse' : '#ico-expand');
    label(fullscreen, full ? '退出全屏' : '全屏');
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) camera.stop();
  music.pause(document.hidden);
});
window.addEventListener('pagehide', () => {
  camera.stop();
  music.pause(true);
});
