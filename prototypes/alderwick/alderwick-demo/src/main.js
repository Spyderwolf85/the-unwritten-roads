import * as THREE from 'three';
import {START, walk, clampToStreet, buildStreet, buildWaystones} from './world.js';
import {loadRookback, makePlayer, makeHusk} from './actors.js';
import {ACTIONS, MAX, newBattle, intent, focusLeft, blocked, queue, unqueue, resolve, harnessActive} from './rules.js';

const $ = id => document.getElementById(id);
// ?speed=3 speeds up animations for testing.
const SPEED = Math.min(8, Number(new URLSearchParams(location.search).get('speed')) || 1);

const renderer = new THREE.WebGLRenderer({canvas: $('view'), antialias: true, powerPreference: 'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#9fbfc4');
scene.fog = new THREE.Fog('#9fbfc4', 22, 48);
scene.add(new THREE.HemisphereLight('#e8f3ff', '#55452f', 1.7));
const sun = new THREE.DirectionalLight('#ffe2b0', 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, {left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 40});
sun.shadow.bias = -.0006;
sun.shadow.normalBias = .02;
scene.add(sun, sun.target);
const camera = new THREE.PerspectiveCamera(42, 1, .1, 90);

buildStreet(scene);
const SPOTS = {player: new THREE.Vector3(3.6, 0, -10.8), rook: new THREE.Vector3(6.4, 0, -10.8), husk: new THREE.Vector3(5, 0, -15)};
// Rookback faces the Husk, turned a little so his side shows to the camera.
const READY = Math.atan2(SPOTS.husk.x - SPOTS.rook.x, SPOTS.husk.z - SPOTS.rook.z) - .55;
const stones = buildWaystones(scene, [
  {position: SPOTS.player, color: '#8fe9ff', radius: .78},
  {position: SPOTS.rook, color: '#a9ff8a', radius: .92},
  {position: SPOTS.husk, color: '#ffab5c', radius: 1.05},
]);
stones.forEach(s => s.light(false));

const player = makePlayer(), husk = makeHusk();
player.root.position.copy(START);
player.root.rotation.y = Math.PI;
husk.root.position.copy(SPOTS.husk);
scene.add(player.root, husk.root);
let rook;

// ---------- small animation helpers ----------
const tweens = new Set();
function tween(seconds, step) {
  return new Promise(done => tweens.add({t: 0, seconds, step, done}));
}
const wait = seconds => tween(seconds, () => {});
const effects = {hurt: 0, attack: 0, cast: 0};
const pulse = (key, seconds) => tween(seconds, k => { effects[key] = Math.sin(k * Math.PI); });

function glowMesh(geometry, color, opacity = 1) {
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({color, transparent: true, opacity, depthWrite: false}));
}
const dome = glowMesh(new THREE.SphereGeometry(1.15, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), '#8dff9a', .28);
dome.visible = false;
scene.add(dome);
function burst(at, color, size = 1) {
  const bits = Array.from({length: 14}, (_, i) => {
    const bit = glowMesh(new THREE.OctahedronGeometry(.09 * size), color);
    bit.userData.dir = new THREE.Vector3(Math.cos(i * 2.4), (i % 5) / 3, Math.sin(i * 2.4)).normalize();
    scene.add(bit);
    return bit;
  });
  tween(.55, k => bits.forEach(bit => {
    bit.position.copy(at).addScaledVector(bit.userData.dir, k * 1.3 * size);
    bit.material.opacity = 1 - k;
  })).then(() => bits.forEach(bit => { scene.remove(bit); bit.geometry.dispose(); bit.material.dispose(); }));
}
async function bolt(from, to, color) {
  const orb = glowMesh(new THREE.SphereGeometry(.16, 12, 8), color);
  scene.add(orb);
  await tween(.45, k => { orb.position.lerpVectors(from, to, k); orb.position.y += Math.sin(k * Math.PI) * .7; });
  scene.remove(orb);
  orb.geometry.dispose();
  orb.material.dispose();
}
const above = (object, height) => object.position.clone().setY(object.position.y + height);
function screenPoint(v) {
  const p = v.clone().project(camera);
  return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight];
}
function floating(text, at) {
  const el = document.createElement('div');
  el.textContent = text;
  const [x, y] = screenPoint(at);
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  $('numbers').append(el);
  setTimeout(() => el.remove(), 1200);
}

// ---------- exploration ----------
let mode = 'loading', yaw = 0, idleTime = 0, rookMoving = false, playerSpeed = 0;
const keys = new Set();
const stick = {id: null, x: 0, y: 0};
addEventListener('keydown', e => keys.add(e.code));
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

function moveStick(e) {
  const box = $('stick').getBoundingClientRect();
  let x = (e.clientX - box.left - box.width / 2) / 42, y = (e.clientY - box.top - box.height / 2) / 42;
  const length = Math.hypot(x, y);
  if (length > 1) { x /= length; y /= length; }
  Object.assign(stick, {x, y});
  $('stick').firstElementChild.style.transform = `translate(${x * 34}px,${y * 34}px)`;
}
function releaseStick() {
  Object.assign(stick, {id: null, x: 0, y: 0});
  $('stick').firstElementChild.style.transform = '';
}
$('stick').addEventListener('pointerdown', e => { stick.id = e.pointerId; $('stick').setPointerCapture(e.pointerId); moveStick(e); });
$('stick').addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); });
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('stick').addEventListener(type, releaseStick);

let drag = null;
$('view').addEventListener('pointerdown', e => { drag = {id: e.pointerId, x: e.clientX, moved: 0}; $('view').setPointerCapture(e.pointerId); });
$('view').addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  drag.x = e.clientX;
  drag.moved += Math.abs(dx);
  if (mode === 'explore') yaw -= dx * .008;
});
$('view').addEventListener('pointerup', e => {
  if (drag && drag.moved < 8 && mode === 'select' && selected) {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), camera);
    const target = ACTIONS[selected].target;
    const center = target === 'husk' ? above(husk.root, 1.4) : above(rook.root, .65);
    if (ray.ray.distanceToPoint(center) < 1.2) confirmTarget();
  }
  drag = null;
});
$('view').addEventListener('pointercancel', () => { drag = null; });

function turnTowards(object, angle, amount) {
  const difference = Math.atan2(Math.sin(angle - object.rotation.y), Math.cos(angle - object.rotation.y));
  object.rotation.y += difference * Math.min(1, amount);
}
function explore(dt, time) {
  const key = (a, b) => (keys.has(a) || keys.has(b) ? 1 : 0);
  let x = stick.x + key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft');
  let y = stick.y + key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp');
  yaw += (key('KeyQ', 'KeyQ') - key('KeyE', 'KeyE')) * dt * 1.8;
  const length = Math.hypot(x, y);
  if (length > 1) { x /= length; y /= length; }
  const speed = length > .15 ? 3 : 0;
  const before = player.root.position.clone();
  if (speed) {
    const dx = (x * Math.cos(yaw) + y * Math.sin(yaw)) * speed * dt;
    const dz = (-x * Math.sin(yaw) + y * Math.cos(yaw)) * speed * dt;
    walk(player.root.position, dx, dz);
    turnTowards(player.root, Math.atan2(dx, dz), dt * 10);
  }
  playerSpeed = before.distanceTo(player.root.position) / Math.max(dt, .001);

  // Rookback keeps to the player's side.
  const heading = player.root.rotation.y;
  const goal = new THREE.Vector3(-Math.cos(heading) * 1.25 - Math.sin(heading) * .2, 0, Math.sin(heading) * 1.25 - Math.cos(heading) * .2)
    .add(player.root.position);
  clampToStreet(goal, player.root.position);
  const gap = goal.sub(rook.root.position);
  const distance = gap.length();
  rookMoving = distance > (rookMoving ? .08 : .35);
  if (rookMoving) {
    const run = distance > 1.8;
    const step = Math.min(distance, (run ? 4.2 : 2.9) * dt);
    rook.root.position.addScaledVector(gap.normalize(), step);
    turnTowards(rook.root, Math.atan2(gap.x, gap.z), dt * 9);
    rook.play(run ? 'Trot' : 'Walk');
    idleTime = 0;
  } else {
    if (!speed) turnTowards(rook.root, heading, dt * 1.5);
    idleTime += dt;
    if (idleTime > 11) {
      idleTime = -rook.play('Head shake', {once: true});
    } else if (idleTime >= 0) rook.play('Idle');
  }
  const far = Math.hypot(player.root.position.x - SPOTS.husk.x, player.root.position.z - SPOTS.husk.z);
  if (!won && far < 6.2) enterBattle();
}

// ---------- camera ----------
const look = new THREE.Vector3(), wantPosition = new THREE.Vector3(), wantLook = new THREE.Vector3();
let lift = 0;
function placeCamera(dt) {
  const fit = Math.max(1, 1.8 / camera.aspect);
  if (mode === 'explore' || mode === 'loading') {
    wantLook.copy(player.root.position).add(new THREE.Vector3(0, 1.1, 0));
    wantPosition.set(Math.sin(yaw) * 5.8, 2.5, Math.cos(yaw) * 5.8).multiplyScalar(fit).add(wantLook);
  } else {
    const close = mode === 'resolve';
    wantLook.set(5.05, close ? .9 : .75, -12.8);
    wantPosition.set(close ? 7.2 : 9.3, close ? 3.3 : 5.8, close ? 3.2 : 5.5).multiplyScalar(fit * (close ? .9 : 1)).add(wantLook);
  }
  const amount = 1 - Math.exp(-dt * 4);
  camera.position.lerp(wantPosition, amount);
  look.lerp(wantLook, amount);
  camera.lookAt(look);
  // Shift the picture up while the hand covers the bottom of the screen.
  lift += ((mode === 'select' ? .085 : 0) - lift) * amount;
  camera.setViewOffset(innerWidth, innerHeight, 0, innerHeight * lift, innerWidth, innerHeight);
}

// ---------- battle ----------
let battle = newBattle(), selected = null, won = false;

const ART = {
  strike: '<path d="M14 44 44 12" stroke="#caa46a" stroke-width="5"/><path d="m46 4 3 8 9 2-8 5 1 9-7-7-8 4 4-8-6-7 9 1z" fill="#ffd873"/><path d="M8 20q14 2 20 12" stroke="#8fe9ff" stroke-width="3" fill="none"/>',
  bash: '<ellipse cx="32" cy="34" rx="13" ry="11" fill="#b98a58"/><g fill="#b98a58"><circle cx="17" cy="20" r="6"/><circle cx="28" cy="13" r="6"/><circle cx="40" cy="14" r="6"/><circle cx="49" cy="24" r="6"/></g><path d="M6 46h52" stroke="#a7a294" stroke-width="5" stroke-dasharray="9 4"/>',
  ember: '<circle cx="32" cy="26" r="22" fill="none" stroke="#ff9a3c" stroke-width="3"/><path d="M32 6c2 10 16 14 12 27-3 11-21 12-24 1-2-8 5-10 5-17 4 3 5 6 5 9 5-5 4-12 2-20z" fill="#ff7a28"/><path d="M32 26c5 5 8 8 5 13-3 4-10 3-10-3 0-4 4-5 5-10z" fill="#ffe08a"/>',
  guard: '<path d="M32 4 54 13v14c0 13-10 20-22 24C20 47 10 40 10 27V13z" fill="#4f7a3d" stroke="#b9d68a" stroke-width="3"/><path d="M20 30l10-8 5 9 10-12" stroke="#c9c4b4" stroke-width="5" fill="none"/>',
  harness: '<ellipse cx="32" cy="28" rx="23" ry="19" fill="none" stroke="#8a5030" stroke-width="7"/><path d="m32 2 8 9-8 9-8-9z" fill="#7ff0ff"/><g fill="#e1b85a"><circle cx="9" cy="28" r="5"/><circle cx="55" cy="28" r="5"/><rect x="27" y="42" width="10" height="9"/></g>',
};

const NAMES = {player: 'You', rook: 'Rookback', husk: 'Briar Husk'};
function setHealth(hp) {
  for (const id of Object.keys(MAX)) {
    $(`hp-${id}`).innerHTML = `<b>${NAMES[id]}<i>${hp[id]}/${MAX[id]}</i></b><span><i style="width:${hp[id] / MAX[id] * 100}%"></i></span>`;
  }
}
function forecast(state) {
  const move = intent(state);
  const guarded = state.queue.includes('guard') && move.target === 'rook';
  $('forecast').innerHTML = `<strong>Husk next: ${move.name}</strong>${move.damage} damage to ${move.target === 'rook' ? 'Rookback' : 'you'}${guarded ? ' · Mossguard blocks it' : ''}<br>Round ${state.round} · Focus ${focusLeft(state)}/${state.focus}${state.harness !== null ? ' · Harness on' : ''}`;
}
function render() {
  setHealth(battle.hp);
  forecast(battle);
  $('hand').replaceChildren(...Object.entries(ACTIONS).map(([id, action]) => {
    const queued = battle.queue.includes(id), reason = blocked(battle, id);
    const card = document.createElement('button');
    card.className = `card${queued ? ' queued' : reason ? ' dim' : ''}${selected === id ? ' selected' : ''}`;
    card.dataset.card = id;
    card.setAttribute('aria-label', `${action.name}, ${action.cost} Focus. ${action.text}`);
    const note = queued ? 'Queued · tap to clear' : id === 'harness' && battle.harness !== null ? 'Equipped' : action.performer;
    card.innerHTML = `<b class="cost">${action.cost}</b><svg viewBox="0 0 64 52">${ART[id]}</svg><em>${action.name}</em><small>${note}</small>`;
    card.onclick = () => {
      if (mode !== 'select') return;
      if (queued) { battle = unqueue(battle, id); selected = null; }
      else selected = selected === id ? null : id;
      render();
    };
    return card;
  }));
  const detail = $('detail');
  detail.hidden = !selected;
  const markers = $('markers');
  markers.replaceChildren();
  if (selected) {
    const action = ACTIONS[selected], reason = blocked(battle, selected);
    const bonus = harnessActive(battle) && (selected === 'bash' || selected === 'ember') ? ' Harness: +2 damage.' : '';
    detail.innerHTML = `<h3>${action.name}</h3><b>${action.cost} Focus · ${action.performer}</b><p>${action.text}${bonus}</p><p class="${reason ? 'why' : ''}">${reason || `Tap ${action.target === 'husk' ? 'the Briar Husk' : 'Rookback'} to queue it.`}</p>`;
    if (!reason) {
      const marker = document.createElement('button');
      marker.dataset.target = action.target;
      marker.textContent = `◎ ${NAMES[action.target]}`;
      marker.onclick = confirmTarget;
      markers.append(marker);
    }
  }
  for (const [slot, label] of [['player', 'Your action'], ['companion', 'Rookback’s action']]) {
    const id = battle.queue.find(q => ACTIONS[q].slots.includes(slot));
    $(`slot-${slot}`).className = `slot${id ? ' full' : ''}`;
    $(`slot-${slot}`).innerHTML = `${label}<br><b>${id ? ACTIONS[id].name : '—'}</b>`;
  }
  $('resolve').textContent = battle.queue.length ? 'Resolve turn' : 'Pass turn';
}
function confirmTarget() {
  if (mode !== 'select' || !selected || blocked(battle, selected)) return;
  battle = queue(battle, selected);
  selected = null;
  render();
}
function placeMarkers() {
  const marker = $('markers').firstElementChild;
  if (!marker) return;
  const [x, y] = screenPoint(marker.dataset.target === 'husk' ? above(husk.root, 1.5) : above(rook.root, .75));
  marker.style.left = `${x}px`;
  marker.style.top = `${y}px`;
}

function setStage() {
  player.root.position.copy(SPOTS.player);
  rook.root.position.copy(SPOTS.rook);
  player.root.rotation.y = Math.atan2(SPOTS.husk.x - SPOTS.player.x, SPOTS.husk.z - SPOTS.player.z);
  rook.root.rotation.y = READY;
  rook.play('Idle');
  playerSpeed = 0;
}
function enterBattle() {
  releaseStick();
  keys.clear();
  setStage();
  stones.forEach(s => s.light(true));
  battle = newBattle();
  selected = null;
  rook.harness.visible = false;
  husk.root.userData.felled = false;
  mode = 'select';
  $('stick').hidden = $('hint').hidden = true;
  $('battle').hidden = false;
  $('tray').classList.remove('tucked');
  $('log').textContent = 'The Briar Husk blocks the lane.';
  render();
}

async function dash(distance, seconds) {
  rook.root.rotation.y = Math.atan2(SPOTS.husk.x - SPOTS.rook.x, SPOTS.husk.z - SPOTS.rook.z) + (distance ? 0 : Math.PI);
  const from = rook.root.position.clone();
  const to = distance === 0 ? SPOTS.rook.clone() : SPOTS.husk.clone().lerp(SPOTS.rook, distance);
  rook.play('Trot', {fade: .1});
  await tween(seconds, k => rook.root.position.lerpVectors(from, to, k));
}
async function bash(event, fiery) {
  await dash(.38, .45);
  const length = rook.play('Bash', {once: true, fade: .1});
  await wait(length * .5);
  apply(event);
  burst(above(husk.root, 1.3), fiery ? '#ff8a30' : '#e8ddc0', fiery ? 1.5 : 1);
  pulse('hurt', .5);
  await wait(length * .5);
  await dash(0, .45);
  rook.root.rotation.y = READY;
  rook.play('Idle');
}
// Health and forecast follow each action as it lands.
function apply(event) {
  setHealth(event.after.hp);
  forecast(event.after);
  if (event.type !== 'enemy' && event.damage) floating(`−${event.damage}`, above(husk.root, 2.4));
}
async function play(event) {
  const say = text => { $('log').textContent = text; };
  if (event.type === 'harness') {
    say('You strap the Rune Harness onto Rookback.');
    pulse('cast', .8);
    await wait(.35);
    rook.harness.visible = true;
    burst(above(rook.root, .9), '#7ff0ff');
    floating('Harness: +2 next round', above(rook.root, 1.7));
    apply(event);
    await wait(.7);
  } else if (event.type === 'guard') {
    say('Rookback braces behind the Mossguard.');
    rook.play('Brace', {once: true, hold: true});
    dome.position.copy(rook.root.position);
    dome.visible = true;
    apply(event);
    await wait(.9);
  } else if (event.type === 'strike') {
    say('Wayfarer Strike!');
    pulse('cast', .8);
    await wait(.3);
    await bolt(above(player.root, 1.5), above(husk.root, 1.5), '#8fe9ff');
    apply(event);
    burst(above(husk.root, 1.5), '#8fe9ff', .8);
    await pulse('hurt', .5);
  } else if (event.type === 'bash') {
    say('Rookback Bash!');
    await bash(event, false);
  } else if (event.type === 'ember') {
    say('Ember Mark! Your spell drives Rookback’s charge.');
    pulse('cast', 1);
    await wait(.35);
    await bolt(above(player.root, 1.5), above(rook.root, .8), '#ff8a30');
    burst(above(rook.root, .8), '#ffb347');
    await bash(event, true);
  } else {
    const target = event.target === 'rook' ? rook.root : player.root;
    say(`The Briar Husk uses ${event.move}.`);
    husk.root.rotation.y = Math.atan2(target.position.x - SPOTS.husk.x, target.position.z - SPOTS.husk.z);
    pulse('attack', .9);
    if (event.target === 'player') await bolt(above(husk.root, 1.3), above(player.root, 1), '#7a5a2a');
    else await wait(.45);
    apply(event);
    if (event.damage) {
      burst(above(target, .9), '#ff5d4a', .8);
      floating(`−${event.damage}`, above(target, 1.8));
      if (target === rook.root) rook.play('Hit', {once: true});
    } else floating('Blocked!', above(target, 1.7));
    await wait(.8);
    husk.root.rotation.y = 0;
  }
}

$('resolve').onclick = async () => {
  if (mode !== 'select') return;
  const result = resolve(battle);
  mode = 'resolve';
  selected = null;
  render();
  $('tray').classList.add('tucked');
  await wait(.45);
  for (const event of result.events) await play(event);
  dome.visible = false;
  rook.play('Idle');
  battle = result.state;
  if (battle.outcome === 'victory') {
    husk.root.userData.felled = true;
    burst(above(husk.root, 1.5), '#c7e879', 2);
    await wait(1.2);
    showResult('The lane is clear', `You and Rookback won in ${battle.round} rounds.`, 'Keep walking', leaveBattle);
  } else if (battle.outcome === 'defeat') {
    await wait(.4);
    showResult('The briars hold the lane', `${battle.hp.rook ? 'You were' : 'Rookback was'} knocked down.`, 'Retry', enterBattle);
  } else {
    mode = 'select';
    $('tray').classList.remove('tucked');
    $('log').textContent = '';
    render();
  }
};
function showResult(title, text, label, action) {
  mode = 'result';
  $('log').textContent = '';
  $('result').querySelector('h2').textContent = title;
  $('result').querySelector('p').textContent = text;
  const button = $('result').querySelector('button');
  button.textContent = label;
  button.onclick = () => { $('result').hidden = true; action(); };
  $('result').hidden = false;
}
function leaveBattle() {
  won = true;
  mode = 'explore';
  idleTime = 0;
  stones.forEach(s => s.light(false));
  rook.harness.visible = false;
  $('battle').hidden = true;
  $('stick').hidden = false;
  $('hint').hidden = false;
  $('hint').textContent = 'Alderwick Lane is safe. Walk on.';
}

// ---------- loop ----------
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

let last = performance.now(), time = 0, frames = 0;
function frame(now) {
  const real = Math.min(.05, (now - last) / 1000);
  last = now;
  const dt = real * SPEED;
  time += dt;
  if (mode === 'explore') explore(dt, time);
  for (const item of [...tweens]) {
    item.t += dt;
    const k = Math.min(1, item.t / item.seconds);
    item.step(k);
    if (k === 1) { tweens.delete(item); item.done(); }
  }
  rook.update(dt, time, rookMoving === false && (mode === 'explore' || mode === 'select'));
  if (mode !== 'explore') rookMoving = false;
  player.update(dt, playerSpeed, effects.cast);
  husk.update(dt, time, effects.hurt, effects.attack);
  placeCamera(dt);
  // The shadow area follows the action.
  const focus = mode === 'explore' ? player.root.position : SPOTS.husk.clone().lerp(SPOTS.rook, .5);
  sun.position.copy(focus).add(new THREE.Vector3(6, 11, 5));
  sun.target.position.copy(focus);
  placeMarkers();
  renderer.render(scene, camera);
  frames++;
  requestAnimationFrame(frame);
}

loadRookback(window.ROOKBACK_URL || 'assets/rookback.glb').then(loaded => {
  rook = loaded;
  scene.add(rook.root);
  rook.root.position.set(START.x + 1.25, 0, START.z + .2);
  rook.root.rotation.y = Math.PI;
  mode = 'explore';
  look.copy(player.root.position).setY(1.1);
  camera.position.set(0, 3.6, START.z + 5.8);
  $('loading').hidden = true;
  $('stick').hidden = $('hint').hidden = false;
  $('hint').textContent = 'Walk down the lane with Rookback. Drag to look around.';
  // Read-only view for the browser tests.
  window.demo = {
    get mode() { return mode; },
    get battle() { return battle; },
    get positions() { return {player: player.root.position.toArray(), rook: rook.root.position.toArray()}; },
    get harness() { return rook.harness.visible; },
    get frames() { return frames; },
    get info() { return {...renderer.info.render, textures: renderer.info.memory.textures}; },
    clips: rook.clips,
    // Screen boxes [left, top, right, bottom] of the three fighters.
    get fighters() {
      return Object.fromEntries([['player', player.root, 2.1, .4], ['rook', rook.root, 1.15, .75], ['husk', husk.root, 2.9, .8]].map(([id, o, h, r]) => {
        const points = [[0, 0, 0], [0, h, 0], [-r, h / 2, 0], [r, h / 2, 0]].map(([x, y, z]) => screenPoint(o.position.clone().add(new THREE.Vector3(x, y, z))));
        const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
        return [id, [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]];
      }));
    },
  };
  requestAnimationFrame(frame);
}).catch(error => {
  console.error(error);
  $('loading').textContent = 'Rookback could not be loaded. Start the game with serve.py, or open play.html. See README.';
});
