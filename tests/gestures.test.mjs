import test from 'node:test';
import assert from 'node:assert/strict';
import { GestureTracker, readHand, readSmile } from '../js/gestures.js';

const frame = (pose, x = .5, smile = null) => ({
  hand: pose ? { pose, x, tip: { x, y: .4 } } : null,
  smile
});

test('the gift needs a sustained V and never reopens from a held pose', () => {
  const t = new GestureTracker();
  const act = (pose, time, album = false) => t.update(frame(pose), time, album).actions;
  assert.deepEqual(act('peace', 0), []);
  assert.deepEqual(act('peace', 180), []);
  act('', 200);
  assert.deepEqual(act('peace', 305), []);
  assert.deepEqual(act('peace', 670), ['peace']);
  assert.deepEqual(act('peace', 1000, true), []);
  assert.deepEqual(act('peace', 1460), []);
  act('', 1500);
  act('', 1750);
  act('peace', 1900);
  assert.deepEqual(act('peace', 2300), ['peace']);
});

test('a single high-confidence frame followed by a stalled stream is ignored', () => {
  const t = new GestureTracker();
  t.update(frame('peace', .5, .91), 15, false);
  assert.deepEqual(t.update(frame('peace', .5, .91), 1000, false).actions, []);
});

test('swipes use screen direction, time window, travel and a return cooldown', () => {
  const t = new GestureTracker();
  const swipe = (x, ms) => t.update(frame('palm', x), ms, true).actions;
  swipe(.76, 0);
  assert.deepEqual(swipe(.7, 120), []);
  assert.deepEqual(swipe(.37, 300), ['next']);
  assert.deepEqual(swipe(.78, 540), []);
  swipe(.25, 1150);
  assert.deepEqual(swipe(.5, 1450), ['prev']);
  swipe(.65, 2300);
  swipe(.56, 2770);
  assert.deepEqual(swipe(.42, 3100), []);
});

test('a fist only closes the open album and a smile never flips a card', () => {
  const t = new GestureTracker();
  t.update(frame('fist', .5, .9), 0, true);
  assert.deepEqual(t.update(frame('fist', .5, .86), 290, true).actions, []);
  assert.deepEqual(t.update(frame('fist'), 550, true).actions, ['close']);
  assert.deepEqual(t.update(frame('fist'), 1100, false).actions, []);
});

test('point and palm coordinates remain continuous after the one-shot effect', () => {
  const t = new GestureTracker();
  t.update(frame('point'), 0, false);
  assert.deepEqual(t.update(frame('point', .4), 110, false).actions, ['point']);
  assert.deepEqual(t.update(frame('point', .6), 186, false).tip, { x: .6, y: .4 });
  t.update(frame('palm'), 270, false);
  assert.deepEqual(t.update(frame('palm'), 510, false).actions, ['palm']);
  assert.equal(t.update(frame('palm', .22), 609, false).palmX, .22);
  assert.equal(t.update(frame('palm', .22), 715, true).palmX, null);
  assert.equal(t.update(frame(''), 780, false).tip, null);
});

test('both smile blendshapes are averaged, with hold, release and cooldown', () => {
  assert.equal(readSmile(), null);
  assert.equal(readSmile([
    { categoryName: 'mouthSmileRight', score: .75 },
    { categoryName: 'mouthSmileLeft', score: .5 },
    { categoryName: 'eyeBlinkLeft', score: 1 }
  ]), .625);
  const t = new GestureTracker();
  const smile = (score, time) => t.update(frame('', .5, score), time, false).actions;
  smile(.67, 0);
  assert.deepEqual(smile(.62, 250), ['smile']);
  for (let ms = 500; ms <= 3000; ms += 500) assert.deepEqual(smile(.77, ms), []);
  smile(.2, 3200);
  smile(.17, 3500);
  smile(.79, 3810);
  assert.deepEqual(smile(.88, 4020), ['smile']);
  smile(.1, 4200);
  smile(.1, 4500);
  smile(.9, 4800);
  assert.deepEqual(smile(.9, 5100), []);
});

test('a sideways hand still points correctly and the front camera mirrors x only', () => {
  const hand = Array.from({ length: 21 }, () => ({ x: .4, y: .5 }));
  hand[0] = { x: .25, y: .5 };
  hand[5] = { x: .4, y: .43 };
  hand[6] = { x: .52, y: .43 };
  hand[8] = { x: .71, y: .43 };
  hand[17] = { x: .4, y: .57 };
  const front = readHand(hand, 4 / 3, true);
  const rear = readHand(hand, 4 / 3, false);
  assert.equal(front.pose, 'point');
  assert.equal(rear.pose, 'point');
  assert.ok(Math.abs(front.tip.x + rear.tip.x - 1) < 1e-6);
  assert.equal(front.tip.y, rear.tip.y);
  assert.equal(readHand([], 1, false), null);
  assert.equal(readHand(Array(21).fill({ x: .5, y: .5 }), 1, true), null);
});
