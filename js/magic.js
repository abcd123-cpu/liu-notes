const random = (a, b) => a + Math.random() * (b - a);
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const tau = Math.PI * 2;

function glowSprite(color) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const ctx = sprite.getContext('2d');
  const light = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [stop, alpha] of [[0, 'ff'], [.08, 'e6'], [.23, '70'], [.54, '22'], [1, '00']]) {
    light.addColorStop(stop, color + alpha);
  }
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 64, 64);
  return sprite;
}

const glow = new Map();
function light(ctx, x, y, radius, color) {
  if (!glow.has(color)) glow.set(color, glowSprite(color));
  ctx.drawImage(glow.get(color), x - radius, y - radius, radius * 2, radius * 2);
}

function glint(ctx, x, y, r) {
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.34);
  ctx.quadraticCurveTo(x + r * .08, y - r * .1, x + r, y);
  ctx.quadraticCurveTo(x + r * .08, y + r * .1, x, y + r * 1.34);
  ctx.quadraticCurveTo(x - r * .08, y + r * .1, x - r, y);
  ctx.quadraticCurveTo(x - r * .08, y - r * .1, x, y - r * 1.34);
  ctx.fill();
}

// Pick warm highlights in the illustrated light strings. Keeping these as
// fractions of the artwork also keeps them attached when the viewport crops it.
function findLights(image, portrait) {
  if (!image.naturalWidth) return [];
  const grid = document.createElement('canvas');
  const w = grid.width = 480;
  const h = grid.height = Math.round(w * image.naturalHeight / image.naturalWidth);
  const ctx = grid.getContext('2d');
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const [left, top, right, bottom] = portrait ? [.17, .48, .83, .73] : [.48, .16, .87, .78];
  const lights = [];
  const radius = portrait ? 18 : 9;
  const taken = new Uint8Array(w * h);
  for (let y = Math.round(h * top); y < h * bottom; y++) {
    for (let x = Math.round(w * left); x < w * right; x++) {
      const i = 4 * (x + w * y);
      if (taken[x + w * y] || pixels[i] < 239 || pixels[i + 1] < 184 || pixels[i + 2] > 176) continue;
      for (let row = y - radius; row <= y + radius; row++) {
        taken.fill(1, x - radius + w * row, x + radius + w * row);
      }
      lights.push({ x: x / w, y: y / h, phase: random(0, tau), rate: random(1.15, 3.2) });
    }
  }
  return lights;
}

const gold = '#ffb03b';
const colors = [gold, '#ff4168', '#7be8ff', '#ff9279', '#bfa2ff'];

export class Magic {
  constructor(canvas, painting) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.painting = painting;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.paused = false;
    this.time = this.last = this.snowUntil = this.wind = this.windUntil = 0;
    this.flakes = [];
    this.lights = [];
    this.trail = [];
    this.sparks = [];
    this.rockets = [];
    this.tick = this.tick.bind(this);
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
    painting.addEventListener('load', () => this.resize());
    this.reduced.addEventListener('change', () => this.resize());
    requestAnimationFrame(this.tick);
  }

  resize() {
    const { width: w, height: h } = this.canvas.getBoundingClientRect();
    this.w = w;
    this.h = h;
    this.size = Math.min(w, h);
    this.art = this.painting.getBoundingClientRect();
    this.portrait = matchMedia('(max-aspect-ratio: 1/1)').matches;
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2500000 / (w * h)));
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.snowCount = Math.min(180, Math.round(w * h / 9500) + 30);
    this.flakes = Array.from({ length: this.snowCount }, () => this.flake(true));
    if (this.painting.naturalWidth && this.artSource !== this.painting.currentSrc) {
      this.lights = findLights(this.painting, this.portrait);
      this.artSource = this.painting.currentSrc;
    }
    this.trail.length = 0;
    this.needsPaint = true;
  }

  flake(initial) {
    const depth = Math.random() ** 1.7;
    return {
      x: random(-25, this.w + 25),
      y: initial ? random(0, this.h) : random(-this.h * .16, -6),
      phase: random(0, tau),
      r: .55 + depth * (this.portrait ? 1.65 : 2.05),
      speed: 13 + depth * 58,
      alpha: random(.33, .85), soft: depth > .86
    };
  }

  snow() {
    this.snowUntil = this.time + (this.reduced.matches ? 2 : 6);
    const max = this.snowCount * (this.reduced.matches ? 2 : 5);
    while (this.flakes.length < max) this.flakes.push(this.flake(Math.random() < .75));
  }

  blow(x) {
    this.wind = (x - .5) * Math.min(this.w, 720);
    this.windUntil = this.time + .36;
    if (this.snowUntil < this.time) this.snow();
    this.snowUntil = Math.max(this.snowUntil, this.time + 1.5);
  }

  drawSnow(dt) {
    const { ctx, time, flakes, snowCount, w, h } = this;
    const storm = clamp((this.snowUntil - time) / 1.5, 0, 1);
    if (time > this.windUntil) this.wind *= Math.exp(-dt * 3);
    if (!storm && flakes.length > snowCount) flakes.length = snowCount;
    ctx.fillStyle = '#f6fbff';
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      const gust = this.wind + storm * 65 * Math.sin(time * 1.6) + 5;
      const factor = this.reduced.matches ? .15 : 1;
      f.x += dt * factor * (Math.cos(time * .86 + f.phase) * 12 + gust * f.r * .6);
      f.y += dt * factor * f.speed * (1 + storm * 1.45);
      if (f.y > h + 12) { flakes[i] = this.flake(false); continue; }
      if (f.x < -25) f.x = w + 20;
      if (f.x > w + 25) f.x = -20;
      ctx.globalAlpha = f.alpha * (i < snowCount ? .85 : storm) * (.84 + .16 * Math.sin(time * 2 + f.phase));
      if (f.soft) light(ctx, f.x, f.y, f.r * 3.2, '#d6ebff');
      else {
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, tau);
        ctx.fill();
      }
    }
  }

  drawLights() {
    const { art, ctx, time } = this;
    const scale = clamp(this.size / 830, .62, 1.35);
    for (const lamp of this.lights) {
      const phase = .5 + .5 * Math.cos(time * lamp.rate + lamp.phase);
      const x = lamp.x * art.width + art.left;
      const y = lamp.y * art.height + art.top;
      ctx.globalAlpha = .12 + .7 * phase ** 4;
      light(ctx, x, y, scale * (11 + phase * 12), gold);
      if (phase > .84) {
        ctx.globalAlpha = (phase - .84) * 5;
        glint(ctx, x, y, scale * (phase - .84) * 38);
      }
    }
    ctx.globalAlpha = .6 + Math.sin(time * 2) * .25;
    const x = art.left + art.width * (this.portrait ? .51 : .711);
    const y = art.top + art.height * (this.portrait ? .452 : .121);
    glint(ctx, x, y, scale * 17);
  }

  // A live fingertip and a pointer share the same luminous ink.
  drawAt(x, y, smooth = false) {
    const prev = this.trail.at(-1);
    if (prev && this.time - prev.time < .22 && smooth) {
      x = prev.x + (x - prev.x) * .55;
      y = prev.y + (y - prev.y) * .55;
    }
    const gap = prev ? Math.hypot(prev.x - x, prev.y - y) : Infinity;
    const link = prev && this.time - prev.time < .24 && gap < this.size * .52;
    if (link && gap < 2 && this.time - prev.time < .03) return;
    this.trail.push({ x, y, time: this.time, link });
    const count = link ? clamp(Math.ceil(gap / 4), 1, 20) : 3;
    for (let i = 0; i < count; i++) {
      this.sparks.push({
        x: x + (link ? i / count * (prev.x - x) : 0),
        y: y + (link ? i / count * (prev.y - y) : 0),
        vx: random(-44, 44), vy: random(-46, 35), age: 0,
        life: random(.4, 1.32), color: gold, star: Math.random() < .25
      });
    }
  }

  traceHeart() { this.heart = this.time; }

  drawTrail() {
    const { ctx, time, trail } = this;
    if (this.heart != null) {
      const t = clamp((time - this.heart) / 1.85, 0, 1) * tau;
      const size = this.size * (this.portrait ? .021 : .015);
      const x = this.w * (this.portrait ? .5 : .694) + size * 16 * Math.sin(t) ** 3;
      const y = this.h * (this.portrait ? .585 : .394) - size *
        (13 * Math.cos(t) - 5 * Math.cos(t * 2) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      this.drawAt(x, y);
      if (t === tau) this.heart = null;
    }
    while (trail[0] && time - trail[0].time > 2.7) trail.shift();
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const p = trail[i];
      if (!p.link) continue;
      const fade = 1 - (time - p.time) / 2.7;
      ctx.globalAlpha = fade * .96;
      ctx.lineWidth = 1 + fade * 2;
      ctx.strokeStyle = '#ffe189';
      ctx.beginPath();
      ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
    const tip = trail.at(-1);
    if (tip && time - tip.time < .32) {
      ctx.globalAlpha = 1 - (time - tip.time) / .32;
      light(ctx, tip.x, tip.y, 44, gold);
      glint(ctx, tip.x, tip.y, 13);
    }
  }

  fireworks() {
    const marks = this.portrait
      ? [[.21,.42], [.79,.4], [.33,.47], [.82,.55], [.18,.56], [.55,.41]]
      : [[.52,.27], [.85,.24], [.67,.37], [.37,.16], [.91,.43], [.56,.21]];
    for (let i = 0; i < (this.reduced.matches ? 2 : marks.length); i++) {
      const [x, y] = marks[i];
      this.rockets.push({
        x: (x + random(-.035, .035)) * this.w,
        y: (y + random(-.04, .04)) * this.h,
        start: this.time - .16 + i * .46, color: colors[i % colors.length]
      });
    }
    if (this.rockets.length > 12) this.rockets.splice(0, this.rockets.length - 12);
  }

  burst(x, y, color = gold, scale = .42) {
    const count = Math.round((this.reduced.matches ? 34 : this.portrait ? 64 : 100) * scale);
    for (let i = 0; i < count; i++) {
      const angle = tau * i / count;
      const speed = scale * this.size * random(.34, .51) * Math.sqrt(1 - Math.random() ** 2);
      this.sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        age: 0, life: random(1.05, 2.08), color: i % 4 ? color : gold, comet: true
      });
    }
  }

  drawFire(dt) {
    const { ctx, sparks, time } = this;
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const rocket = this.rockets[i];
      const progress = (time - rocket.start) / .46;
      if (progress < 0) continue;
      if (progress >= 1) {
        this.burst(rocket.x, rocket.y, rocket.color, 1);
        this.rockets.splice(i, 1);
        continue;
      }
      if (this.reduced.matches) continue;
      const dist = (1 - progress) ** 1.65;
      const x = rocket.x + dist * 27;
      const y = rocket.y + this.h * .39 * dist;
      ctx.globalAlpha = Math.min(progress * 4, 1);
      light(ctx, x, y, 21, gold);
      sparks.push({ x, y, vx: random(-4, 4), vy: 23, age: 0, life: .32, color: gold });
    }
    if (sparks.length > 1200) sparks.splice(0, sparks.length - 1200);
    const drag = Math.exp(-dt * 1.63);
    const unit = clamp(this.size / 795, .5, 1.3);
    let n = 0;
    for (const p of sparks) {
      p.age += dt;
      if (p.age >= p.life) continue;
      sparks[n++] = p;
      p.vx *= drag;
      p.vy = p.vy * drag + dt * (p.comet ? this.size * .18 : 65);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const fade = 1 - p.age / p.life;
      const brightness = fade * (.8 + .2 * Math.cos(p.age * 24 + p.life));
      if (p.comet) {
        // A hot tip and a fainter, curved trail. Small screens need smaller
        // glows, particularly where the sparks first separate at the center.
        const alpha = brightness * clamp(p.age / .22, .045, 1);
        const tail = Math.min(.32, p.age * .7);
        const head = tail * .33;
        const g = this.size * .1;
        const mx = p.x - p.vx * head;
        const my = p.y - p.vy * head;
        ctx.globalAlpha = alpha * .36;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = unit * (1.12 * fade + .55);
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.quadraticCurveTo(p.x - p.vx * tail * .65, p.y - p.vy * tail * .65, p.x - p.vx * tail, p.y - p.vy * tail + g * tail ** 2);
        ctx.stroke();
        ctx.globalAlpha = alpha;
        ctx.lineWidth = unit * (1.85 * fade + .55);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(mx, my);
        ctx.stroke();
        light(ctx, p.x, p.y, unit * (8 * fade + 1.8), p.color);
      } else {
        ctx.globalAlpha = brightness;
        light(ctx, p.x, p.y, 8 * fade + 2, p.color);
        if (p.star) glint(ctx, p.x, p.y, 6 * fade);
      }
    }
  }

  tick(now) {
    requestAnimationFrame(this.tick);
    const elapsed = now - this.last;
    if (elapsed < 1000 / 60 - .6 || this.paused || document.hidden) return;
    if (this.reduced.matches && !this.needsPaint && this.snowUntil <= this.time &&
        !this.rockets.length && !this.sparks.length && !this.trail.length && this.heart == null) return;
    this.last = now;
    this.needsPaint = false;
    const dt = Math.min(.055, elapsed / 1000);
    this.time += dt;
    const { ctx } = this;
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = 'source-over';
    this.drawSnow(dt);
    ctx.globalCompositeOperation = 'lighter';
    this.drawLights();
    this.drawTrail();
    this.drawFire(dt);
    ctx.globalAlpha = 1;
  }

  hit(x, y) {
    const u = (x - this.art.left) / this.art.width;
    const v = (y - this.art.top) / this.art.height;
    if (this.portrait) {
      if (u > .12 && u < .8 && v > .69 && v < .81) return 'peace';
      if (u > .78 && u < .96 && v > .63 && v < .8) return 'palm';
      if (Math.hypot(u - .51, 2 * (v - .452)) < .08) return 'smile';
    } else {
      if (u > .4 && u < .85 && v > .74 && v < .91) return 'peace';
      if (u > .84 && u < .98 && v > .59 && v < .91) return 'palm';
      if (Math.hypot(1.77 * (u - .711), v - .121) < .075) return 'smile';
    }
    return '';
  }
}
