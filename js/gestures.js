// MediaPipe coordinates use image width for x and z, and image height for y.
// All distance tests are relative to the palm, so they also work at a distance.
const clamp = n => Math.max(0, Math.min(1, n));
const delta = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const distance = (a, b) => Math.hypot(...delta(a, b));

export function readHand(landmarks, aspect, mirror) {
  if (!landmarks || landmarks.length !== 21) return null;
  const p = landmarks.map(({ x, y, z }) => [x, y / aspect, (z || 0) * .6]);
  const palm = (distance(p[0], p[9]) + distance(p[5], p[17])) / 2;
  if (palm < .037) return null;

  // Test how straight each finger is AND whether it extends past the knuckle.
  // Using only the y coordinates would fail when a hand is held sideways.
  const extended = [5, 9, 13, 17].map(base => {
    const a = delta(p[base + 1], p[base]);
    const b = delta(p[base + 3], p[base + 1]);
    const dot = a.reduce((n, v, i) => n + v * b[i], 0);
    const reach = distance(p[base + 3], p[0]) - distance(p[base + 1], p[0]);
    return dot > .35 * Math.hypot(...a) * Math.hypot(...b) && reach > .13 * palm;
  });
  const [index, middle, ring, pinky] = extended;
  const count = extended.filter(Boolean).length;
  let pose = '';
  if (count >= 3) pose = 'palm';
  else if (index && middle && !ring && !pinky && distance(p[8], p[12]) > .32 * palm) pose = 'peace';
  else if (index && count === 1) pose = 'point';
  else if (!count && distance(p[4], p[9]) < palm &&
           [8, 12, 16, 20].every(i => distance(p[i], p[9]) < palm)) pose = 'fist';

  const displayX = x => mirror ? 1 - x : x;
  return {
    pose,
    x: displayX((landmarks[5].x + landmarks[17].x) / 2),
    tip: {
      x: clamp((displayX(landmarks[8].x) - .12) / .76),
      y: clamp((landmarks[8].y - .07) / .75)
    }
  };
}

export function readSmile(categories) {
  if (!categories?.length) return null;
  const score = side => categories.find(c => c.categoryName === 'mouthSmile' + side)?.score || 0;
  return (score('Left') + score('Right')) / 2;
}

const hold = { point: 90, peace: 340, palm: 210, fist: 490, '': 200 };

// Timing uses video timestamps rather than a fixed frame count. Keep one-shot
// actions latched until the user really changes pose or relaxes the smile.
export class GestureTracker {
  constructor() {
    this.pose = this.candidate = '';
    this.since = this.last = 0;
    this.smiling = false;
    this.smileSince = this.relaxSince = null;
    this.swipe = null;
    this.swipeAfter = this.smileAfter = 0;
  }

  update({ hand, smile }, time, inAlbum) {
    const actions = [];
    const candidate = hand?.pose || '';
    const interrupted = time - this.last > 700;
    if (interrupted || candidate !== this.candidate) {
      this.candidate = candidate;
      this.since = time;
      this.swipe = null;
    }
    if (interrupted) this.smileSince = this.relaxSince = null;
    this.last = time;
    const ready = time - this.since >= hold[candidate];
    if (ready && this.pose !== candidate) {
      this.pose = candidate;
      if (inAlbum && candidate === 'fist') actions.push('close');
      if (!inAlbum && ['peace', 'palm', 'point'].includes(candidate)) actions.push(candidate);
    }

    if (inAlbum && candidate === 'palm' && time >= this.swipeAfter) {
      if (!this.swipe || time - this.swipe.time > 640) this.swipe = { x: hand.x, time };
      const dx = hand.x - this.swipe.x;
      if (Math.abs(dx) > .17 && time - this.swipe.time >= 65) {
        actions.push(dx < 0 ? 'next' : 'prev');
        this.swipe = null;
        this.swipeAfter = time + 720;
      }
    } else {
      this.swipe = null;
    }

    if (smile >= .5) {
      this.relaxSince = null;
      this.smileSince ??= time;
      if (!this.smiling && time - this.smileSince >= 180) {
        this.smiling = true;
        if (!inAlbum && time >= this.smileAfter && !actions.includes('peace')) {
          actions.push('smile');
          this.smileAfter = time + 2600;
        }
      }
    } else {
      this.smileSince = null;
      if (smile == null || smile < .29) {
        this.relaxSince ??= time;
        if (time - this.relaxSince >= 240) this.smiling = false;
      } else this.relaxSince = null;
    }
    const active = !inAlbum && ready && candidate;
    return {
      actions,
      tip: active === 'point' ? hand.tip : null,
      palmX: active === 'palm' ? hand.x : null
    };
  }
}
