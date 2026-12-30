// Battle rules from the Alderwick Lane spec. No rendering or engine code, so the
// same rules and tests can move to another engine.
export const ACTIONS = {
  strike: {name: 'Wayfarer Strike', cost: 1, slots: ['player'], target: 'husk', performer: 'You',
    text: 'You deal 3 damage.'},
  bash: {name: 'Rookback Bash', cost: 1, slots: ['companion'], target: 'husk', performer: 'Rookback',
    text: 'Rookback deals 5 damage.'},
  ember: {name: 'Ember Mark', cost: 2, slots: ['player', 'companion'], target: 'husk', performer: 'You + Rookback',
    text: 'Your spell drives Rookback’s Bash for 8 damage. Uses both actions.'},
  guard: {name: 'Mossguard', cost: 1, slots: ['companion'], target: 'rook', performer: 'Rookback',
    text: 'Rookback braces and absorbs up to 5 damage this round.'},
  harness: {name: 'Rune Harness', cost: 2, slots: ['player'], target: 'rook', performer: 'You equip Rookback',
    text: 'Rookback’s bashes deal +2 from next round. Once per battle.'},
};
export const MAX = {player: 18, rook: 24, husk: 30};
export const INTENTS = [
  {name: 'Rake', target: 'rook', damage: 5},
  {name: 'Briar Lash', target: 'player', damage: 5},
];

export function newBattle() {
  return {round: 1, focus: 2, hp: {...MAX}, queue: [], harness: null, outcome: null};
}
export const intent = state => INTENTS[(state.round - 1) % INTENTS.length];
export const focusLeft = state => state.focus - state.queue.reduce((n, id) => n + ACTIONS[id].cost, 0);
export const harnessActive = state => state.harness !== null && state.round > state.harness;

// Why a card cannot be queued right now, or null if it can.
export function blocked(state, id) {
  const action = ACTIONS[id];
  if (state.outcome) return 'The battle is over';
  if (state.queue.includes(id)) return 'Already queued';
  if (id === 'harness' && state.harness !== null) return 'Already equipped';
  const used = state.queue.flatMap(q => ACTIONS[q].slots);
  const taken = action.slots.find(slot => used.includes(slot));
  if (taken) return taken === 'player' ? 'Your action is taken' : 'Rookback’s action is taken';
  if (action.cost > focusLeft(state)) return 'Not enough Focus';
  return null;
}
export function queue(state, id) {
  return blocked(state, id) ? state : {...state, queue: [...state.queue, id]};
}
export function unqueue(state, id) {
  return {...state, queue: state.queue.filter(q => q !== id)};
}
export function damageOf(state, id) {
  const bonus = harnessActive(state) ? 2 : 0;
  return {strike: 3, bash: 5 + bonus, ember: 8 + bonus}[id] ?? 0;
}

// Resolves the queued actions. Returns the next state and one event per action,
// each with the state right after it, so the screen can update in step.
export function resolve(state) {
  if (state.outcome) return {state, events: []};
  const events = [];
  let now = {...state, hp: {...state.hp}};
  const push = event => events.push({...event, after: {...now, hp: {...now.hp}}});
  // Equipment and block first, then the player, then Rookback, then the enemy.
  const order = ['harness', 'guard', 'strike', 'bash', 'ember'];
  let shield = 0;
  for (const id of order.filter(id => state.queue.includes(id))) {
    if (now.hp.husk <= 0) break;
    if (id === 'harness') { now.harness = now.round; push({type: id}); }
    else if (id === 'guard') { shield = 5; push({type: id}); }
    else {
      const damage = damageOf(now, id);
      now.hp = {...now.hp, husk: Math.max(0, now.hp.husk - damage)};
      push({type: id, damage});
    }
  }
  if (now.hp.husk <= 0) now.outcome = 'victory';
  else {
    const move = intent(now);
    const absorbed = move.target === 'rook' ? Math.min(shield, move.damage) : 0;
    const damage = move.damage - absorbed;
    now.hp = {...now.hp, [move.target]: Math.max(0, now.hp[move.target] - damage)};
    if (now.hp.player <= 0 || now.hp.rook <= 0) now.outcome = 'defeat';
    push({type: 'enemy', move: move.name, target: move.target, damage, absorbed});
  }
  now = {...now, queue: [], ...(now.outcome ? {} : {round: now.round + 1, focus: 3})};
  return {state: now, events};
}
