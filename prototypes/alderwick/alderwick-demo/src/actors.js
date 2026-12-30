// Rookback (supplied GLB), and placeholder figures for the player and Briar Husk.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const material = (color, extra) => new THREE.MeshStandardMaterial({color, roughness: .9, ...extra});
function part(parent, geometry, mat, position, rotation, scale) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  if (rotation) mesh.rotation.set(...rotation);
  if (scale) mesh.scale.set(...scale);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export async function loadRookback(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  const root = new THREE.Group();
  const model = gltf.scene;
  root.add(model);
  model.traverse(o => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  });
  const bones = {};
  model.traverse(o => { if (o.isBone) bones[o.name] = o; });

  const mixer = new THREE.AnimationMixer(model);
  const actions = Object.fromEntries(gltf.animations.map(clip => [clip.name, mixer.clipAction(clip)]));
  let current;
  function play(name, {once = false, hold = false, fade = .2} = {}) {
    const next = actions[name];
    if (!next || (next === current && !once)) return next?.getClip().duration || 0;
    next.reset();
    next.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
    next.clampWhenFinished = hold;
    next.fadeIn(fade).play();
    current?.fadeOut(fade);
    current = next;
    return next.getClip().duration;
  }
  play('Idle');
  mixer.update(0);
  model.updateMatrixWorld(true);

  // Turn the model so the body points along +Z, whatever way it was exported.
  const at = name => bones[name].getWorldPosition(new THREE.Vector3());
  // Body axis: front feet minus hind feet (the head is turned in Idle).
  const forward = at('LeftFrontFoot').add(at('RightFrontFoot')).sub(at('LeftHindFoot')).sub(at('RightHindFoot'));
  model.rotation.y = -Math.atan2(forward.x, forward.z);
  const height = new THREE.Box3().setFromObject(model, true);
  const scale = 1.15 / (height.max.y - height.min.y);
  model.scale.setScalar(scale);
  model.position.y = -height.min.y * scale;

  // Rune Harness is separate equipment, strapped to a spine bone.
  root.updateMatrixWorld(true);
  const harness = new THREE.Group();
  const leather = material('#6b3f24');
  const brass = material('#e1b85a', {metalness: .6, roughness: .35});
  const rune = material('#7ff0ff', {emissive: '#39d5ff', emissiveIntensity: 1.6});
  for (const z of [-.16, .2]) {
    part(harness, new THREE.TorusGeometry(.43, .035, 8, 40), leather, [0, 0, z], null, [1, .92, 1]);
    part(harness, new THREE.OctahedronGeometry(.075), rune, [0, .42, z]);
    for (const side of [-1, 1]) part(harness, new THREE.SphereGeometry(.055, 10, 8), brass, [side * .43, 0, z]);
  }
  part(harness, new THREE.BoxGeometry(.09, .06, .44), brass, [0, .41, .02]);
  root.add(harness);
  harness.position.set(0, .66, -.06);
  harness.updateMatrixWorld(true);
  (bones.Spine2 || bones.Spine).attach(harness);
  harness.visible = false;

  // A slow independent look: added on top of the Idle animation each frame.
  const look = new THREE.Quaternion();
  const axis = new THREE.Vector3(), turn = new THREE.Quaternion();
  let looked = false, headRest;
  function update(dt, time, looking) {
    // Undo last frame's offset so it never accumulates if a clip skips the head.
    if (looked) bones.Head.quaternion.copy(headRest);
    mixer.update(dt);
    headRest = bones.Head.quaternion.clone();
    looked = looking;
    const target = looking ? Math.sin(time * .55) * .5 * Math.max(0, Math.sin(time * .23)) : 0;
    bones.Head.parent.getWorldQuaternion(turn);
    axis.set(0, 1, 0).applyQuaternion(turn.invert());
    look.setFromAxisAngle(axis, target);
    if (looking) bones.Head.quaternion.premultiply(look);
  }
  return {root, play, update, harness, clips: Object.keys(actions)};
}

export function makePlayer() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const cloak = material('#2f5d62'), trim = material('#d6b25e'), skin = material('#c8956f'), dark = material('#33302c');
  const legs = [-1, 1].map(side => {
    const leg = new THREE.Group();
    leg.position.set(side * .13, .62, 0);
    part(leg, new THREE.CapsuleGeometry(.085, .42, 4, 8), dark, [0, -.3, 0]);
    part(leg, new THREE.BoxGeometry(.17, .1, .28), material('#5a3b28'), [0, -.57, .05]);
    body.add(leg);
    return leg;
  });
  part(body, new THREE.CylinderGeometry(.2, .36, .78, 14), cloak, [0, .96, 0]);
  part(body, new THREE.TorusGeometry(.34, .025, 6, 24), trim, [0, .62, 0], [Math.PI / 2, 0, 0]);
  part(body, new THREE.CylinderGeometry(.245, .265, .09, 14), trim, [0, .9, 0]);
  part(body, new THREE.SphereGeometry(.2, 18, 14), skin, [0, 1.55, .02]);
  for (const side of [-1, 1]) part(body, new THREE.SphereGeometry(.025, 8, 6), dark, [side * .075, 1.57, .2]);
  part(body, new THREE.ConeGeometry(.33, .5, 14), cloak, [0, 1.88, -.03], [-.18, 0, 0]);
  part(body, new THREE.CylinderGeometry(.34, .34, .04, 20), trim, [0, 1.66, -.01], [-.1, 0, 0]);
  const arms = [-1, 1].map(side => {
    const arm = new THREE.Group();
    arm.position.set(side * .27, 1.24, 0);
    part(arm, new THREE.CapsuleGeometry(.07, .42, 4, 8), cloak, [side * .03, -.24, 0]);
    part(arm, new THREE.SphereGeometry(.07, 10, 8), skin, [side * .04, -.52, 0]);
    body.add(arm);
    return arm;
  });
  // A wayfarer's staff with a lantern stone.
  part(arms[1], new THREE.CylinderGeometry(.028, .035, 1.5, 7), material('#7a5434'), [.1, -.4, .1]);
  part(arms[1], new THREE.OctahedronGeometry(.1), material('#ffd27a', {emissive: '#ffab2e', emissiveIntensity: 1.5}), [.1, .43, .1]);

  let stride = 0;
  function update(dt, speed, cast) {
    stride += dt * speed * 4.2;
    const swing = speed > .1 ? Math.sin(stride) * .6 : 0;
    legs[0].rotation.x = swing;
    legs[1].rotation.x = -swing;
    arms[0].rotation.x = -swing * .6 - cast * 2.2;
    arms[1].rotation.x = swing * .35 - cast * 1.5;
    body.position.y = speed > .1 ? Math.abs(Math.cos(stride)) * .04 : Math.sin(performance.now() / 600) * .008;
  }
  return {root, update};
}

export function makeHusk() {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const bark = material('#4a3527', {flatShading: true}), thorn = material('#2f241c'), leaf = material('#6d7a32', {flatShading: true});
  const glow = material('#ffcb45', {emissive: '#ff9a1f', emissiveIntensity: 2});
  const limb = (parent, from, to, r1, r2, mat = bark) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), d = b.clone().sub(a);
    const mesh = part(parent, new THREE.CylinderGeometry(r2, r1, d.length(), 6), mat, a.clone().add(b).multiplyScalar(.5).toArray());
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  };
  for (const side of [-1, 1]) {
    limb(body, [side * .16, .95, 0], [side * .42, .5, .08], .16, .12);
    limb(body, [side * .42, .5, .08], [side * .38, 0, -.04], .12, .17);
    limb(body, [side * .38, .06, -.04], [side * .62, 0, .28], .09, .02);
  }
  limb(body, [0, .9, 0], [0, 1.85, -.05], .25, .42);
  part(body, new THREE.DodecahedronGeometry(.34), bark, [0, 2.12, .08], [.2, .4, 0], [1, .9, .9]);
  for (const side of [-1, 1]) {
    part(body, new THREE.SphereGeometry(.055, 8, 6), glow, [side * .12, 2.14, .37]);
    limb(body, [side * .2, 2.3, 0], [side * .55, 2.75, -.1], .07, .03);
    limb(body, [side * .4, 2.55, -.05], [side * .36, 2.9, 0], .045, .01);
  }
  part(body, new THREE.OctahedronGeometry(.13), glow, [0, 1.5, .37]);
  for (let i = 0; i < 22; i++) {
    const a = i * 2.4, y = 1.05 + (i % 7) * .13;
    const r = .25 + (y - .9) * .17;
    limb(body, [Math.cos(a) * r, y, Math.sin(a) * r - .03], [Math.cos(a) * (r + .24), y + .1, Math.sin(a) * (r + .24) - .03], .035, 0, thorn);
  }
  for (let i = 0; i < 14; i++) {
    part(body, new THREE.IcosahedronGeometry(.14), leaf, [Math.sin(i * 1.7) * .42, 1.75 + Math.cos(i * 2.3) * .2, -.18 - (i % 3) * .08], [i, i, 0]);
  }
  const arms = [-1, 1].map(side => {
    const arm = new THREE.Group();
    arm.position.set(side * .42, 1.72, 0);
    limb(arm, [0, 0, 0], [side * .45, -.45, .1], .14, .09);
    limb(arm, [side * .45, -.45, .1], [side * .5, -1.05, .35], .09, .11);
    for (const k of [-1, 0, 1]) limb(arm, [side * .5, -1.05, .35], [side * .5 + k * .13, -1.38, .5], .05, 0, thorn);
    body.add(arm);
    return arm;
  });

  let dead = 0;
  function update(dt, time, hurt, attack) {
    body.position.set(Math.sin(hurt * 40) * hurt * .09, Math.sin(time * 1.7) * .025, -hurt * .3 + attack * .75);
    body.rotation.x = -hurt * .25 + attack * .2;
    arms.forEach((arm, i) => {
      arm.rotation.x = -attack * 2 + Math.sin(time * 1.4 + i * 2) * .08;
    });
    dead = Math.max(0, Math.min(1, dead + (root.userData.felled ? dt : -dead)));
    root.scale.setScalar(1 - dead * .97);
    root.visible = dead < 1;
  }
  return {root, update};
}
