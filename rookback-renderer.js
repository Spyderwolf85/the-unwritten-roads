// WebGL 1 adapter for the studio's skinned Rookback GLB.
const assetURL = new URL('./assets/rookback.glb', import.meta.url);
const types = {5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array};
const components = {SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16};
const paths = ['translation', 'rotation', 'scale'];
const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const defaults = [[0, 0, 0], [0, 0, 0, 1], [1, 1, 1]];

function multiply(a, b) {
  return Array.from({length: 16}, (_, i) => {
    const r = i % 4, c = i - r;
    return a[r]*b[c] + a[r+4]*b[c+1] + a[r+8]*b[c+2] + a[r+12]*b[c+3];
  });
}

function matrix([t, [x, y, z, w], [a, b, c]]) {
  return [
    a*(1-2*(y*y+z*z)), a*2*(x*y+w*z), a*2*(x*z-w*y), 0,
    b*2*(x*y-w*z), b*(1-2*(x*x+z*z)), b*2*(y*z+w*x), 0,
    c*2*(x*z+w*y), c*2*(y*z-w*x), c*(1-2*(x*x+y*y)), 0,
    ...t, 1
  ];
}

function sample(track, time) {
  const {times, values, size, step} = track;
  let lo = 0, hi = times.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (time < times[mid]) hi = mid;
    else lo = mid;
  }
  if (time >= times[hi]) lo = hi;
  const next = Math.min(lo+1, times.length-1);
  const f = step || next === lo ? 0 : Math.max(0, (time-times[lo])/(times[next]-times[lo]));
  const start = values.subarray(lo*size, (lo+1)*size);
  const end = values.subarray(next*size, (next+1)*size);
  const sign = size === 4 && start.reduce((sum, value, i) => sum+value*end[i], 0) < 0 ? -1 : 1;
  const result = start.map((value, i) => value*(1-f)+end[i]*f*sign);
  return size === 4 ? result.map(value => value/Math.hypot(...result)) : result;
}

async function loadAsset() {
  const response = await fetch(assetURL);
  if (!response.ok) throw new Error('Rookback asset unavailable');
  const bytes = await response.arrayBuffer();
  const header = new DataView(bytes);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
    throw new Error('Invalid Rookback GLB');
  }
  const jsonLength = header.getUint32(12, true);
  const data = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)));
  const bin = 28 + jsonLength;
  function read(id) {
    const acc = data.accessors[id], view = data.bufferViews[acc.bufferView];
    const size = components[acc.type], Type = types[acc.componentType];
    if (!Type || acc.sparse || (view.byteStride && view.byteStride !== size*Type.BYTES_PER_ELEMENT)) {
      throw new Error('Unsupported Rookback accessor');
    }
    if (acc.normalized) throw new Error('Unsupported normalized Rookback accessor');
    return new Type(bytes, bin+(view.byteOffset || 0)+(acc.byteOffset || 0), acc.count*size);
  }
  const skin = data.skins[0], binds = read(skin.inverseBindMatrices);
  if (skin.joints.length !== 18) throw new Error('Unexpected Rookback skeleton');
  const parents = new Map();
  data.nodes.forEach((node, id) => (node.children || []).forEach(child => parents.set(child, id)));
  const animations = new Map(data.animations.map(action => {
    const tracks = action.channels.map(({target, sampler}) => {
      const {input, output, interpolation} = action.samplers[sampler];
      return {node: target.node, path: paths.indexOf(target.path), times: read(input), values: read(output),
        size: components[data.accessors[output].type], step: interpolation === 'STEP'};
    });
    return [action.name, {tracks, duration: Math.max(...tracks.map(track => track.times.at(-1)))}];
  }));
  const bitmap = async texture => {
    const image = data.images[data.textures[texture].source], view = data.bufferViews[image.bufferView];
    const blob = new Blob([new Uint8Array(bytes, bin+(view.byteOffset || 0), view.byteLength)], {type: image.mimeType});
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  const parts = await Promise.all(data.meshes.flatMap(mesh => mesh.primitives).map(async part => ({
    attributes: ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map(name => read(part.attributes[name])),
    indices: read(part.indices),
    image: await bitmap(data.materials[part.material].pbrMetallicRoughness.baseColorTexture.index)
  })));
  return {nodes: data.nodes, parents, joints: skin.joints, binds, animations, parts};
}

const vertex = `
attribute vec3 aPosition, aNormal;
attribute vec2 aUV;
attribute vec4 aJoints, aWeights;
uniform mat4 uCamera, uModel, uBones[18];
uniform bool uShadow;
varying vec2 vUV;
varying float vLight, vFog;
void main() {
  if (uShadow) {
    vUV = aPosition.xz / vec2(0.28, 0.36);
    gl_Position = uCamera*uModel*vec4(aPosition, 1.0);
    return;
  }
  mat4 skin = uBones[int(aJoints.x)]*aWeights.x + uBones[int(aJoints.y)]*aWeights.y +
    uBones[int(aJoints.z)]*aWeights.z + uBones[int(aJoints.w)]*aWeights.w;
  vec3 n = normalize(mat3(uModel)*mat3(skin)*aNormal);
  vLight = 0.54 + 0.46*max(0.0, dot(n, normalize(vec3(-0.65, 1.0, 0.42))));
  vUV = aUV;
  gl_Position = uCamera*uModel*skin*vec4(aPosition, 1.0);
  vFog = smoothstep(6.0, 25.0, gl_Position.w)*0.65;
}`;
const fragment = `
precision mediump float;
uniform sampler2D uColor;
uniform bool uShadow;
uniform vec3 uSky;
varying vec2 vUV;
varying float vLight, vFog;
void main() {
  if(uShadow){
    float alpha = 0.29*(1.0-smoothstep(0.17,1.0,length(vUV)));
    gl_FragColor = vec4(0.09,0.10,0.08,alpha);
    return;
  }
  gl_FragColor = vec4(mix(texture2D(uColor, vUV).rgb*vLight, uSky, vFog), 1.0);
}`;

export function createRookbackRenderer(gl, compile, invalidate) {
  let draw;
  loadAsset().then(asset => {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const attributes = ['aPosition', 'aNormal', 'aUV', 'aJoints', 'aWeights'].map(name => gl.getAttribLocation(program, name));
    const [camera, model, bones, sky, color, shadow] = ['uCamera', 'uModel', 'uBones[0]', 'uSky', 'uColor', 'uShadow'].map(name => gl.getUniformLocation(program, name));
    function buffer(target, data) {
      const result = gl.createBuffer();
      gl.bindBuffer(target, result);
      gl.bufferData(target, data, gl.STATIC_DRAW);
      return result;
    }
    const shadowVertices = buffer(gl.ARRAY_BUFFER,new Float32Array([
      -.28,.002,-.36, -.28,.002,.36, .28,.002,-.36,
      .28,.002,-.36, -.28,.002,.36, .28,.002,.36
    ]));
    const parts = asset.parts.map(({attributes, indices, image}) => {
      const arrays = attributes.map(data => buffer(gl.ARRAY_BUFFER, new Float32Array(data)));
      const elements = buffer(gl.ELEMENT_ARRAY_BUFFER, indices);
      if (!(indices instanceof Uint16Array)) throw new Error('Unexpected Rookback index type');
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      return {arrays, elements, texture, count: indices.length};
    });
    draw = (actors, view, fogColor, time) => {
      gl.useProgram(program);
      gl.uniformMatrix4fv(camera, false, view);
      gl.uniform3fv(sky, fogColor);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(color, 0);
      for (const {transform: [x, y, z, yaw], clip, progress} of actors) {
        const {tracks, duration} = asset.animations.get(clip);
        const local = asset.nodes.map(node => paths.map((path, i) => node[path] || defaults[i]));
        const poseTime = progress == null ? time%duration : progress*duration;
        tracks.forEach(track => { local[track.node][track.path] = sample(track, poseTime); });
        const global = [];
        function resolve(id) {
          if (id === undefined) return identity;
          return global[id] ??= multiply(resolve(asset.parents.get(id)), matrix(local[id]));
        }
        const transforms = asset.joints.flatMap((id, i) => multiply(resolve(id), asset.binds.subarray(i*16, (i+1)*16)));
        gl.uniformMatrix4fv(bones, false, new Float32Array(transforms));
        const angle = yaw+Math.PI/2, s = Math.sin(angle)*1.52, c = Math.cos(angle)*1.52;
        gl.uniformMatrix4fv(model, false, new Float32Array([c,0,-s,0, 0,1.52,0,0, s,0,c,0, x,y,z,1]));
        attributes.forEach(id=>gl.disableVertexAttribArray(id));
        gl.enableVertexAttribArray(attributes[0]);
        gl.bindBuffer(gl.ARRAY_BUFFER,shadowVertices);
        gl.vertexAttribPointer(attributes[0],3,gl.FLOAT,false,0,0);
        gl.uniform1i(shadow,1);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES,0,6);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        gl.uniform1i(shadow,0);
        for (const part of parts) {
          attributes.forEach((id, i) => {
            gl.bindBuffer(gl.ARRAY_BUFFER, part.arrays[i]);
            gl.enableVertexAttribArray(id);
            gl.vertexAttribPointer(id, [3,3,2,4,4][i], gl.FLOAT, false, 0, 0);
          });
          gl.bindTexture(gl.TEXTURE_2D, part.texture);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.elements);
          gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0);
        }
        attributes.forEach(id=>gl.disableVertexAttribArray(id));
      }
    };
    invalidate();
  }).catch(error => console.warn('Rookback model unavailable; using the original renderer', error));
  return {
    get ready() { return Boolean(draw); },
    draw(actors, view, fogColor, time) { if (actors.length) draw?.(actors, view, fogColor, time); }
  };
}
