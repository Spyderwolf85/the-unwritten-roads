import test from 'node:test';
import assert from 'node:assert/strict';
import {newBattle, queue, unqueue, blocked, resolve, intent, focusLeft, MAX} from '../src/rules.js';

const play = (state, ...ids) => resolve(ids.reduce((s, id) => {
  assert.equal(blocked(s, id), null, `${id} should be playable`);
  return queue(s, id);
}, state));

test('opening values', () => {
  const s = newBattle();
  assert.deepEqual(s.hp, {player: 18, rook: 24, husk: 30});
  assert.equal(s.focus, 2);
  assert.deepEqual(MAX, s.hp);
});

test('spec sequence wins in four rounds', () => {
  let s = play(newBattle(), 'harness').state;
  assert.equal(s.hp.husk, 30);
  assert.equal(s.focus, 3);
  s = play(s, 'strike', 'bash').state;
  assert.equal(s.hp.husk, 20);
  s = play(s, 'ember').state;
  assert.equal(s.hp.husk, 10);
  s = play(s, 'ember').state;
  assert.equal(s.outcome, 'victory');
  assert.equal(s.round, 4);
});

test('Focus and action slots are enforced, and unused Focus expires', () => {
  let s = queue(newBattle(), 'ember');
  assert.equal(focusLeft(s), 0);
  for (const id of ['strike', 'bash', 'guard', 'harness']) assert.ok(blocked(s, id), id);
  s = unqueue(s, 'ember');
  assert.equal(focusLeft(s), 2);
  s = queue(s, 'bash');
  assert.equal(blocked(s, 'guard'), 'Rookback’s action is taken');
  assert.equal(resolve(s).state.focus, 3);
});

test('Harness does not boost the round it is equipped, and is once per battle', () => {
  let s = play(newBattle(), 'harness').state;
  assert.equal(blocked(s, 'harness'), 'Already equipped');
  const {events} = play(s, 'bash');
  assert.equal(events[0].damage, 7);
});

test('enemy alternates, Mossguard only protects Rookback', () => {
  let s = newBattle();
  assert.equal(intent(s).name, 'Rake');
  s = play(s, 'guard').state;
  assert.equal(s.hp.rook, 24);
  assert.equal(intent(s).name, 'Briar Lash');
  s = play(s, 'guard').state;
  assert.equal(s.hp.player, 13);
});

test('passing leads to defeat; a finished battle does not change', () => {
  let s = newBattle();
  while (!s.outcome) s = resolve(s).state;
  assert.equal(s.outcome, 'defeat');
  assert.equal(s.hp.player, 0);
  assert.equal(s.round, 8);
  assert.equal(resolve(s).state, s);
});

test('a defeated Husk does not attack', () => {
  const s = {...newBattle(), hp: {player: 5, rook: 24, husk: 3}, round: 2};
  const {state, events} = play(s, 'strike');
  assert.equal(state.outcome, 'victory');
  assert.equal(events.some(e => e.type === 'enemy'), false);
});
