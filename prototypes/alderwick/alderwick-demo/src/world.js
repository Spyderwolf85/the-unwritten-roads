// Alderwick Lane: one short street with a bend and an open encounter space.
// Everything here is generated in code (original, no downloaded art).
import * as THREE from 'three';

export const START = new THREE.Vector3(0, 0, 12.5);
export const ARENA = new THREE.Vector3(5, 0, -12);
// Walkable areas as rectangles [minX, maxX, minZ, maxZ]; they overlap at the bend.
const AREAS = [[-2.6, 2.6, -1, 16], [-2.6, 7.6, -5, 1], [2.4, 7.6, -8, -1], [-.5, 10.5, -18, -7]];

const inside = (x, z) => AREAS.some(([a, b, c, d]) => x >= a && x <= b && z >= c && z <= d);
// Move and slide along walls.
export function walk(position, dx, dz) {
  if (inside(position.x + dx, position.z)) position.x += dx;
  if (inside(position.x, position.z + dz)) position.z += dz;
}
export function clampToStreet(v, fallback) {
  return inside(v.x, v.z) ? v : v.copy(fallback);
}

const random = (() => { let n = 7; return () => (n = (n * 16807) % 2147483647) / 2147483647; })();
const material = (color, extra) => new THREE.MeshStandardMaterial({color, roughness: .95, ...extra});

function scatter(scene, geometry, mat, items, shadows = true) {
  const mesh = new THREE.InstancedMesh(geometry, mat, items.length);
  const dummy = new THREE.Object3D();
  items.forEach((item, i) => {
    dummy.position.set(...item.position);
    dummy.rotation.set(0, item.turn || 0, 0);
    dummy.scale.set(...(item.scale || [1, 1, 1]));
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (item.color) mesh.setColorAt(i, new THREE.Color(item.color));
  });
  mesh.castShadow = mesh.receiveShadow = shadows;
  scene.add(mesh);
  return mesh;
}

export function buildStreet(scene) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), material('#4d6a3e'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -.06;
  ground.receiveShadow = true;
  scene.add(ground);

  const beds = new THREE.BoxGeometry(1, .04, 1);
  scatter(scene, beds, material('#5b5146'), AREAS.map(([a, b, c, d], i) => ({
    position: [(a + b) / 2, -.045 + i * .001, (c + d) / 2], scale: [b - a + .6, 1, d - c + .6]})));

  // Flagstones.
  const stones = [];
  for (let x = -3; x <= 11; x += .72) {
    for (let z = -18.4; z <= 16.4; z += .62) {
      const sx = x + (Math.round(z / .62) % 2) * .36 + (random() - .5) * .08;
      if (!inside(sx, z)) continue;
      stones.push({position: [sx, -.015 + random() * .012, z], scale: [.66, 1, .55], turn: (random() - .5) * .08,
        color: ['#8b8576', '#97907f', '#7d796e', '#8f8a7c'][Math.floor(random() * 4)]});
    }
  }
  scatter(scene, new THREE.BoxGeometry(1, .04, 1), material('#ffffff'), stones);

  // Low walls and hedges along every outer edge.
  const walls = [], caps = [], hedges = [], grass = [];
  for (let x = -3.6; x <= 11.6; x += .6) {
    for (let z = -19; z <= 17; z += .6) {
      if (inside(x, z)) continue;
      const near = [[.6, 0], [-.6, 0], [0, .6], [0, -.6]].some(([dx, dz]) => inside(x + dx, z + dz));
      if (!near) continue;
      // Stone wall beside the first stretch, hedges after the bend.
      if (z > -1) {
        walls.push({position: [x, .28, z], scale: [.62, .56 + random() * .08, .62], color: random() > .5 ? '#a49b86' : '#948c79'});
        caps.push({position: [x, .63, z], scale: [.72, .1, .72]});
      } else {
        hedges.push({position: [x, .42, z], scale: [.5 + random() * .15, .55 + random() * .2, .5 + random() * .15],
          turn: random() * 6, color: random() > .5 ? '#39552f' : '#456436'});
      }
    }
  }
  scatter(scene, new THREE.BoxGeometry(1, 1, 1), material('#ffffff'), walls);
  scatter(scene, new THREE.BoxGeometry(1, 1, 1), material('#6f6a5d'), caps);
  scatter(scene, new THREE.IcosahedronGeometry(1, 1), material('#ffffff', {flatShading: true}), hedges);
  while (grass.length < 420) {
    const x = -12 + random() * 30, z = -28 + random() * 50;
    if (!inside(x, z) && !inside(x + .8, z) && !inside(x - .8, z)) {
      grass.push({position: [x, .06, z], scale: [1, .6 + random(), 1], turn: random() * 6});
    }
  }
  scatter(scene, new THREE.ConeGeometry(.09, .35, 4), material('#6b8a47'), grass, false);

  // Lane lamps and trees beyond the walls.
  const posts = [[-3.4, 9], [3.4, 3], [8.6, -5], [-1.6, -15], [11.4, -15]];
  scatter(scene, new THREE.CylinderGeometry(.06, .09, 2.4, 8), material('#2d332f'), posts.map(([x, z]) => ({position: [x, 1.2, z]})));
  scatter(scene, new THREE.OctahedronGeometry(.18), material('#ffd98a', {emissive: '#ffb347', emissiveIntensity: 1.4}),
    posts.map(([x, z]) => ({position: [x, 2.55, z]})), false);
  const trees = [[-6, 12], [6, 11], [-7, 3], [7, 5], [12, -2], [-5, -8], [14, -11], [-4, -18], [5, -22], [13, -20], [-7, -14]];
  scatter(scene, new THREE.CylinderGeometry(.18, .28, 2.2, 7), material('#5a4232'), trees.map(([x, z]) => ({position: [x, 1.1, z]})));
  const crowns = trees.flatMap(([x, z]) => [0, 1, 2].map(i => ({
    position: [x + (random() - .5) * 1.2, 2.4 + i * .55, z + (random() - .5) * 1.2],
    scale: [1.4 - i * .28, 1.05 - i * .15, 1.4 - i * .28], color: random() > .5 ? '#46663a' : '#567545'})));
  scatter(scene, new THREE.IcosahedronGeometry(1, 1), material('#ffffff', {flatShading: true}), crowns);
}

// Three etched waystones: two allied, one across. The motif is a road fork.
export function buildWaystones(scene, spots) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  g.strokeStyle = '#fff';
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke();
  g.lineWidth = 6;
  g.beginPath(); g.arc(128, 128, 90, 0, 7); g.stroke();
  g.lineWidth = 11;
  g.beginPath(); g.moveTo(128, 206); g.quadraticCurveTo(108, 160, 128, 130);
  g.quadraticCurveTo(100, 100, 82, 66); g.moveTo(128, 130); g.quadraticCurveTo(156, 100, 174, 66); g.stroke();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    g.beginPath(); g.arc(128 + Math.cos(a) * 101, 128 + Math.sin(a) * 101, 4, 0, 7); g.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  return spots.map(({position, color, radius}) => {
    const group = new THREE.Group();
    const stone = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius + .08, .09, 24), material('#4c4b45'));
    stone.receiveShadow = true;
    const etch = new THREE.Mesh(new THREE.PlaneGeometry(radius * 1.85, radius * 1.85),
      new THREE.MeshBasicMaterial({map: texture, color, transparent: true, depthWrite: false}));
    etch.rotation.x = -Math.PI / 2;
    etch.position.y = .052;
    group.add(stone, etch);
    group.position.copy(position);
    scene.add(group);
    return {light: on => { etch.material.opacity = on ? 1 : .18; }};
  });
}
