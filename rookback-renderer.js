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

function rotate(base, axis, radians) {
  const h=radians/2;
  const [a,b,c,d]=base;
  const [x,y,z]=axis.map(value=>value*Math.sin(h));
  const w=Math.cos(h);
  return [d*x+a*w+b*z-c*y,d*y-a*z+b*w+c*x,d*z+a*y-b*x+c*w,d*w-a*x-b*y-c*z];
}

function additiveLook(pose, ids, look, time) {
  const cycle=time%7.4;
  const turn=.52*Math.sin(cycle*Math.PI*2/7.4);
  const blend=look.active??1;
  const yaw=(turn*(1-(look.focus||0))+(look.yaw||0)*(look.focus||0))*blend;
  const pitch=(.10*Math.sin(time*1.42)+.055*Math.sin(time*.60))*blend;
  for (const [name,share] of [['Neck',.36],['Head',.64]]) {
    const id=ids[name];
    if(id<0)continue;
    const base=rotate(pose[id][1],[0,1,0],yaw*share);
    pose[id][1]=rotate(base,[1,0,0],pitch*share);
  }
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
    image: await bitmap(data.materials[part.material].pbrMetallicRoughness.baseColorTexture.index),
    normal: data.materials[part.material].normalTexture?
      await bitmap(data.materials[part.material].normalTexture.index):null,
    roughness: data.materials[part.material].pbrMetallicRoughness.roughnessFactor??.8
  })));
  const lookJoints=Object.fromEntries(['Neck','Head'].map(name=>[name,data.nodes.findIndex(node=>node.name===name)]));
  return {nodes: data.nodes, parents, joints: skin.joints, binds, animations, parts, lookJoints};
}

const vertex = `
attribute vec3 aPosition, aNormal;
attribute vec2 aUV;
attribute vec4 aJoints, aWeights;
uniform mat4 uCamera, uModel, uBones[18];
uniform bool uShadow;
uniform float uFogScale;
varying vec2 vUV;
varying float vFog;
varying vec3 vNormal, vWorld;
void main() {
  if (uShadow) {
    vUV = aPosition.xz / vec2(0.28, 0.36);
    gl_Position = uCamera*uModel*vec4(aPosition, 1.0);
    return;
  }
  mat4 skin = uBones[int(aJoints.x)]*aWeights.x + uBones[int(aJoints.y)]*aWeights.y +
    uBones[int(aJoints.z)]*aWeights.z + uBones[int(aJoints.w)]*aWeights.w;
  vNormal = normalize(mat3(uModel)*mat3(skin)*aNormal);
  vUV = aUV;
  vec4 vertex = uModel*skin*vec4(aPosition, 1.0);
  vWorld = vertex.xyz;
  gl_Position = uCamera*vertex;
  vFog = smoothstep(6.0, 25.0, gl_Position.w)*0.65*uFogScale;
}`;
function fragment(normalMaps){
  return `${normalMaps?'#extension GL_OES_standard_derivatives : enable':''}
precision mediump float;
uniform sampler2D uColor, uNormalMap;
uniform vec3 uSky;
uniform bool uShadow, uHasNormal;
uniform float uRoughness;
varying vec2 vUV;
varying float vFog;
varying vec3 vNormal, vWorld;
void main() {
  if(uShadow){
    float alpha = 0.29*(1.0-smoothstep(0.17,1.0,length(vUV)));
    gl_FragColor = vec4(0.09,0.10,0.08,alpha);
    return;
  }
  vec3 n = normalize(vNormal);
  ${normalMaps?`
  if(uHasNormal){
    vec3 dx=dFdx(vWorld), dy=dFdy(vWorld);
    vec2 uvx=dFdx(vUV), uvy=dFdy(vUV);
    vec3 tangent=cross(dy,n)*uvx.x+cross(n,dx)*uvy.x;
    vec3 bitangent=cross(dy,n)*uvx.y+cross(n,dx)*uvy.y;
    float norm=max(dot(tangent,tangent),dot(bitangent,bitangent));
    vec3 tex=texture2D(uNormalMap,vUV).xyz*2.0-1.0;
    if(norm>0.000001){
      float scale=inversesqrt(norm);
      n=normalize(tangent*tex.x*scale*.73+bitangent*tex.y*scale*.73+n*max(.35,tex.z));
    }
  }`:''}
  vec3 light=normalize(vec3(-0.65,1.0,0.42));
  float diffuse=0.49+0.51*max(0.0,dot(n,light));
  float sheen=pow(max(0.0,dot(n,normalize(light+vec3(.19,.45,.87)))),10.0)*.115*(1.15-uRoughness);
  vec3 base=texture2D(uColor,vUV).rgb;
  gl_FragColor=vec4(mix(base*diffuse+sheen,uSky,vFog),1.0);
}`;
}

export function createRookbackRenderer(gl, compile, invalidate) {
  let draw;
  loadAsset().then(asset => {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
    const normalMaps=Boolean(gl.getExtension('OES_standard_derivatives'));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, fragment(normalMaps)));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const attributes = ['aPosition', 'aNormal', 'aUV', 'aJoints', 'aWeights'].map(name => gl.getAttribLocation(program, name));
    const [camera, model, bones, sky, color, shadow, fog, normalMap, hasNormal, roughness] =
      ['uCamera','uModel','uBones[0]','uSky','uColor','uShadow','uFogScale','uNormalMap','uHasNormal','uRoughness']
        .map(name=>gl.getUniformLocation(program,name));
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
    function texture(image) {
      const result=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,result);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      return result;
    }
    const parts = asset.parts.map(part => {
      const arrays=part.attributes.map(data=>buffer(gl.ARRAY_BUFFER,new Float32Array(data)));
      const elements=buffer(gl.ELEMENT_ARRAY_BUFFER,part.indices);
      if(!(part.indices instanceof Uint16Array))throw new Error('Unexpected Rookback index type');
      return {arrays,elements,texture:texture(part.image),normal:normalMaps&&part.normal?texture(part.normal):null,
        roughness:part.roughness,count:part.indices.length};
    });
    draw = (actors, view, fogColor, time, interior) => {
      gl.useProgram(program);
      gl.uniformMatrix4fv(camera, false, view);
      gl.uniform3fv(sky, fogColor);
      gl.uniform1f(fog,interior?0:1);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(color, 0);
      gl.uniform1i(normalMap,1);
      for (const {transform: [x, y, z, yaw], clip, progress, look} of actors) {
        const {tracks, duration} = asset.animations.get(clip)??asset.animations.get('Idle');
        const local = asset.nodes.map(node => paths.map((path, i) => node[path] || defaults[i]));
        const poseTime = progress == null ? time%duration : progress*duration;
        tracks.forEach(track => { local[track.node][track.path] = sample(track, poseTime); });
        if(look)additiveLook(local,asset.lookJoints,look,time);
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
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D,part.texture);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D,part.normal);
          gl.uniform1i(hasNormal,part.normal?1:0);
          gl.uniform1f(roughness,part.roughness);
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
    draw(actors, view, fogColor, time, interior) { if (actors.length) draw?.(actors, view, fogColor, time, interior); }
  };
}
