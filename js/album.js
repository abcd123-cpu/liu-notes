const stories = [
  ['这封信，拜托第一场雪送给你。', '戴着耳机，捧着一封盖有星星火漆印的信'],
  ['你一招手，流星就拐了个弯。', '在雪山前挥手，流星从指尖掠过'],
  ['把它挂上树，刚好点亮平安夜。', '用红手套把星星挂在松枝上'],
  ['再把小镇的冬天，装进水晶球。', '壁炉旁，手中的水晶球里飘起雪'],
  ['可可趁热喝，愿望慢慢想。', '捧着一杯冒热气的棉花糖可可'],
  ['悄悄许个愿，让雪花替你保密。', '一片发光的雪花落向掌心'],
  ['圣诞快乐，愿你一直这样笑。', '和雪人依偎在一起，树梢上空绽放着烟花']
];
const asset = index => new URL('../assets/photos/0' + (index + 1) + '.webp', import.meta.url).href;

export class Album {
  constructor(dialog, onTurn) {
    this.dialog = dialog;
    this.onTurn = onTurn;
    this.index = 0;
    this.photo = dialog.querySelector('#photo');
    this.frame = dialog.querySelector('.photo-frame');
    this.print = dialog.querySelector('#print');
    this.error = dialog.querySelector('#photo-error');
    this.caption = dialog.querySelector('#caption');
    this.count = dialog.querySelector('#count');
    this.hint = dialog.querySelector('#album-hint');
    this.stop = dialog.querySelector('#album-stop');
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)');
    dialog.querySelector('#prev').addEventListener('click', () => this.turn(-1));
    dialog.querySelector('#next').addEventListener('click', () => this.turn(1));
    dialog.querySelector('#retry-photo').addEventListener('click', () => this.show());
    dialog.addEventListener('keydown', event => {
      if (event.key === 'ArrowLeft') this.turn(-1);
      if (event.key === 'ArrowRight') this.turn(1);
    });
    this.photo.addEventListener('error', () => {
      this.frame.classList.remove('pending');
      this.photo.hidden = true;
      this.error.hidden = false;
    });
    this.photo.addEventListener('load', () => {
      this.frame.classList.remove('pending');
      if (!dialog.open) return;
      const next = new Image();
      next.src = asset((this.index + 1) % stories.length);
    });
    let start;
    this.print.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.target.closest('button')) return;
      start = event.clientX;
      this.print.setPointerCapture(event.pointerId);
    });
    this.print.addEventListener('pointerup', event => {
      if (!event.isPrimary || start == null) return;
      const dx = event.clientX - start;
      start = null;
      if (Math.abs(dx) > 36) this.turn(dx < 0 ? 1 : -1);
    });
    this.print.addEventListener('pointercancel', () => { start = null; });
    this.setCamera(false, false);
  }

  get open() { return this.dialog.open; }

  setCamera(active, hands) {
    this.stop.hidden = !active;
    this.hint.textContent = hands ? '张开手左右挥动翻页 · 握拳收起' : '左右滑动或点击箭头翻页';
  }

  reveal() {
    if (this.open) return;
    this.index = 0;
    this.dialog.showModal();
    this.show();
  }

  show() {
    const [caption, description] = stories[this.index];
    this.error.hidden = true;
    this.photo.hidden = false;
    this.photo.alt = description;
    this.photo.src = asset(this.index);
    this.frame.classList.toggle('pending', !this.photo.complete);
    this.caption.textContent = caption;
    this.count.textContent = '0' + (this.index + 1) + ' / 0' + stories.length;
  }

  turn(direction) {
    if (!this.open) return;
    this.index = (this.index + direction + stories.length) % stories.length;
    this.show();
    this.onTurn();
    if (!this.reduce.matches) {
      this.print.animate([
        { transform: 'translateX(' + (direction * 42) + 'px) rotate(' + (direction * 3) + 'deg)', opacity: .36 },
        { transform: 'none', opacity: 1 }
      ], { duration: 345, easing: 'cubic-bezier(.22, .9, .3, 1)' });
    }
  }
}
