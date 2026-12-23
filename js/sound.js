// A music box arrangement of the traditional carol We Wish You a Merry
// Christmas. The notes are synthesized locally, only after a deliberate tap.
const tune = [
  [67, 1], [72, 1], [72, .5], [74, .5], [72, .5], [71, .5],
  [69, 1], [69, 1], [69, 1], [74, 1], [74, .5], [76, .5], [74, .5], [72, .5],
  [71, 1], [67, 1], [67, 1], [76, 1], [76, .5], [77, .5], [76, .5], [74, .5],
  [72, 1], [69, 1], [67, .5], [67, .5], [69, 1], [74, 1], [71, 1], [72, 2],
  [67, 1], [72, 1], [72, 1], [72, 1], [71, 2], [71, 1],
  [72, 1], [71, 1], [69, 1], [67, 2], [74, 1],
  [76, 1], [74, 1], [72, .5], [72, .5], [79, 1], [67, 1], [67, .5], [67, .5],
  [69, 1], [74, 1], [71, 1], [72, 5]
];
const chords = [
  [48, 55, 64], [41, 48, 57], [50, 57, 66], [43, 50, 59],
  [52, 59, 67], [45, 52, 60], [50, 57, 59], [48, 55, 64],
  [48, 55, 64], [43, 50, 59], [41, 48, 57], [43, 50, 59],
  [48, 55, 64], [45, 52, 60], [50, 57, 59], [48, 55, 64]
];
const events = [];
let beats = 0;
for (const [key, duration] of tune) {
  events.push([beats, key, .066, 1.9]);
  beats += duration;
}
chords.forEach((chord, i) => chord.forEach((key, j) => events.push([i * 3 + j + 1, key, .027, 2.3])));
events.sort((a, b) => a[0] - b[0]);

export class MusicBox {
  async enable() {
    const Context = window.AudioContext || window.webkitAudioContext;
    const ctx = this.context = new Context();
    await ctx.resume();
    if (this.context !== ctx) return;
    const beat = .53;
    let start = ctx.currentTime + .08;
    let index = 0;
    const schedule = () => {
      if (ctx.state !== 'running') return;
      while (start + events[index][0] * beat < ctx.currentTime + .45) {
        const [when, key, volume, duration] = events[index];
        const time = start + when * beat;
        if (time >= ctx.currentTime - .02) this.bell(key, time, volume, duration);
        if (++index === events.length) {
          index = 0;
          start += (beats + 2) * beat;
        }
      }
    };
    schedule();
    this.timer = setInterval(schedule, 160);
  }

  bell(key, time, volume, duration) {
    const ctx = this.context;
    const freq = 440 * 2 ** ((key - 69) / 12);
    for (const [ratio, strength, sustain] of [[1, 1, 1], [2.003, .25, .46], [3.98, .09, .24]]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq * ratio;
      gain.gain.setValueAtTime(0, time);
      gain.gain.linearRampToValueAtTime(volume * strength, time + .011);
      gain.gain.exponentialRampToValueAtTime(.00001, time + duration * sustain);
      osc.connect(gain).connect(ctx.destination);
      osc.start(time);
      osc.stop(time + duration * sustain + .03);
    }
  }

  chime(action) {
    if (!this.context || this.context.state !== 'running') return;
    const notes = {
      peace: [72, 76, 79, 84, 88], smile: [79, 84, 88, 91],
      palm: [88, 86, 84, 79], point: [84, 88, 91], page: [84]
    }[action];
    notes?.forEach((key, i) => this.bell(key, this.context.currentTime + i * .105, .036, 1.4));
  }

  disable() {
    clearInterval(this.timer);
    this.context?.close();
    this.context = null;
  }

  pause(hidden) {
    if (!this.context) return;
    if (hidden) this.context.suspend();
    else this.context.resume().catch(() => {});
  }
}
