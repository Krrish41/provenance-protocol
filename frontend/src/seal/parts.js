// What a seal in three.js is made of: light, lettering and shapes. This runs in a worker, so there is no document here.
import {
  BackSide, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Float32BufferAttribute,
  LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PlaneGeometry, PMREMGenerator, Scene, Shape,
  SphereGeometry, SRGBColorSpace, Vector2,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fingerprint, RING_INSIDE, RING_OUTSIDE, SEGMENTS, TEETH } from './shape';

export const HALF_THICKNESS = 0.15;
const TOOTH_DEPTH = 0.2;
const SLOPE = 0.34;
const MONO = "'Red Hat Mono', monospace";
const WIDE = 'Archivo, sans-serif';

/* ---------- Light: a dark room with a few soft lamps ---------- */

/** What the metal and the glass mirror. The room is nearly black, so the pieces are the brightest things in it. */
export function studio(renderer) {
  const room = new Scene();
  const add = (geometry, color, strength, [x, y, z], [width, height]) => {
    const lamp = new Mesh(geometry, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), side: DoubleSide }));
    lamp.position.set(x, y, z);
    lamp.scale.set(width, height, 1);
    lamp.lookAt(0, 0, 0);
    room.add(lamp);
  };
  room.add(new Mesh(new SphereGeometry(20, 32, 16), new MeshBasicMaterial({ color: '#131d20', side: BackSide })));
  const plane = new PlaneGeometry(1, 1);
  add(plane, '#ffffff', 9, [-6, 8, 6], [7, 2.2]);
  add(plane, '#ffffff', 7, [10, 2, 3], [1.2, 9]);
  add(plane, '#eaf4ff', 3.4, [-10, -1, 4], [1, 8]);
  add(plane, '#dff2f5', 2, [3, -9, 6], [9, 1.4]);
  add(plane, '#ffffff', 1.3, [4, 3.5, 11], [4, 0.9]);
  add(plane, '#ffffff', 1, [-4, -3, 12], [5, 0.9]);
  add(plane, '#ffffff', 5, [0, 5, -11], [10, 3]);
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02);
  generator.dispose();
  return texture;
}

/* ---------- Lettering, struck into the metal ---------- */

export function drawn(width, height, draw) {
  const canvas = new OffscreenCanvas(width, height);
  draw(canvas.getContext('2d'), width, height);
  return canvas;
}

/**
 * Lets the picture of a seal shine on its own metal, as if a small lamp stood in front of its middle, and lets the
 * characters of the hash glow. `own` holds the values of one seal: { light, glow, sweep }. The characters are lit as far
 * as `sweep` has come, from 0 to 1 around the ring, and the newest ones are the brightest.
 */
export function lightItself(material, own, hasLetters = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOwnPosition;\nvarying vec3 vOwnNormal;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vOwnPosition = (instanceMatrix * vec4(position, 1.0)).xyz;
          vOwnNormal = mat3(instanceMatrix) * normal;
        #else
          vOwnPosition = position;
          vOwnNormal = normal;
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${hasLetters ? 'if (vMapUv.x > sweep) diffuseColor.rgb = diffuse; // no enamel yet' : ''}`)
      .replace('#include <common>', '#include <common>\nvarying vec3 vOwnPosition;\nvarying vec3 vOwnNormal;\nuniform vec3 light;\nuniform float glow;\nuniform float sweep;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        vec3 toLamp = vec3(0.0, 0.0, 0.62) - vOwnPosition;
        float reached = max(dot(normalize(vOwnNormal), normalize(toLamp)), 0.0) / (0.5 + dot(toLamp, toLamp));
        totalEmissiveRadiance += light * glow * reached * 1.1;
        ${hasLetters ? `
        float letter = 1.0 - texture2D(map, vMapUv).r;
        float behind = sweep - vMapUv.x;
        totalEmissiveRadiance += letter * step(0.0, behind) * glow * (mix(light, vec3(1.0), 0.35) * 1.25 + vec3(3.5) * exp(-behind * 14.0) * step(sweep, 1.35));` : ''}`);
  };
  material.customProgramCacheKey = () => `own light ${hasLetters}`;
  return material;
}

/** Brushed metal. The letters are dark enamel in it, and a smaller copy of them gives soft edges to their depth. */
export function metalWithLetters(canvas, renderer, more = {}) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const depth = new CanvasTexture(drawn(Math.ceil(canvas.width / 3), Math.ceil(canvas.height / 3), (context, width, height) => context.drawImage(canvas, 0, 0, width, height)));
  depth.anisotropy = texture.anisotropy;
  return new MeshPhysicalMaterial({ color: '#aebbbd', metalness: 1, roughness: 0.36, map: texture, bumpMap: depth, bumpScale: 1.1, ...more });
}

/** Which way the fine grooves of a turned plate run at each point: around its middle. So it mirrors a lamp as a fan of light. */
export function turnedGrooves(size = 256) {
  const canvas = drawn(size, size, (context) => {
    const image = context.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const angle = Math.atan2(size / 2 - 0.5 - Math.floor(i / size), (i % size) - size / 2 + 0.5);
      image.data.set([127.5 - 127.5 * Math.sin(angle), 127.5 + 127.5 * Math.cos(angle), 255, 255], i * 4);
    }
    context.putImageData(image, 0, 0);
  });
  return new CanvasTexture(canvas);
}

/**
 * The back of a seal: a plate of dark titanium from the lathe, with letters of bright steel that stand out of it. Letters that
 * only mirror the room vanish wherever it is dark, so they also shine a little by themselves. The colour of the seal is only
 * in the thin line at the edge.
 */
export function engravedBack(text, width, renderer, { light }, grooves) {
  const letters = backLetters(text, width);
  const layer = (draw) => {
    const texture = new CanvasTexture(drawn(width, width, draw));
    texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return texture;
  };
  const rings = (context, [dark, bright]) => {
    context.fillStyle = bright;
    context.fillRect(0, 0, width, width);
    context.strokeStyle = dark;
    context.lineWidth = width / 1024;
    for (let r = 3; r < 512; r += 3 + ((r * 7) % 5) / 2) {
      context.globalAlpha = 0.35 + ((r * 13) % 10) / 16;
      context.beginPath();
      context.arc(width / 2, width / 2, (r * width) / 1024, 0, 2 * Math.PI);
      context.stroke();
    }
    context.globalAlpha = 1;
  };
  /** The sheen of a turned plate: soft fans of light around its middle. `tones` are the darkest and the brightest one. */
  const fans = (context, [low, high]) => {
    const gradient = context.createConicGradient(0.7, width / 2, width / 2);
    for (let i = 0; i <= 48; i++) {
      const turn = (i / 48) * 2 * Math.PI;
      const share = (0.5 + 0.5 * Math.cos(2 * turn)) ** 3 * 0.8 + (0.5 + 0.5 * Math.cos(3 * turn + 1.1)) ** 4 * 0.3;
      const value = Math.round(low + (high - low) * Math.min(1, share));
      gradient.addColorStop(i / 48, `rgb(${value * 0.9} ${value * 0.98} ${value})`);
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, width);
  };
  const face = layer((context) => {
    rings(context, ['#7d898e', '#98a5aa']);
    // The dark seam around a letter is the shadow at its foot.
    context.filter = `brightness(0) blur(${width / 340}px)`;
    for (let i = 0; i < 3; i++) context.drawImage(letters, 0, width / 400);
    context.filter = 'none';
    context.drawImage(letters, 0, 0);
  });
  face.colorSpace = SRGBColorSpace;
  const depth = layer((context) => {
    rings(context, ['#3a3a3a', '#444444']);
    context.filter = `blur(${width / 700}px)`;
    context.drawImage(letters, 0, 0);
  });
  const shine = layer((context) => {
    fans(context, [26, 78]);
    context.globalCompositeOperation = 'multiply';
    rings(context, ['#a8a8a8', '#ffffff']);
    context.globalCompositeOperation = 'source-over';
    context.filter = `brightness(0) blur(${width / 340}px)`;
    for (let i = 0; i < 3; i++) context.drawImage(letters, 0, width / 400);
    context.filter = 'none';
    context.drawImage(letters, 0, 0);
  });
  shine.colorSpace = SRGBColorSpace;
  const material = new MeshPhysicalMaterial({
    map: face, bumpMap: depth, bumpScale: 1.6, emissiveMap: shine, emissive: '#ffffff', emissiveIntensity: 0.62,
    metalness: 1, roughness: 0.46, anisotropy: 0.7, anisotropyMap: grooves, envMapIntensity: 1,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.light = light;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 light;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float fromEdge = abs(distance(vMapUv, vec2(0.5)) - 0.468);
        totalEmissiveRadiance += light * 0.55 * (1.0 - smoothstep(0.0015, 0.0045, fromEdge));`);
  };
  material.customProgramCacheKey = () => 'back';
  return material;
}

export const hashLetters = (hash, widest) => drawn(widest, widest / 32, (context, width, height) => {
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  if (!hash) return;
  context.fillStyle = '#050b0c';
  context.font = `700 ${height * 0.62}px ${MONO}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  [...hash.slice(2)].forEach((digit, i) => context.fillText(digit, ((i + 0.5) / TEETH) * width, height * 0.53));
});

function fitted(context, text, weight, size, width) {
  context.font = `${weight} ${size}px ${WIDE}`;
  const share = Math.min(1, width / context.measureText(text).width);
  context.font = `${weight} ${size * share}px ${WIDE}`;
}

/** A name in one line, or in two if it would get too small. */
function nameLines(name) {
  const middle = name.length / 2;
  const gaps = [...name.matchAll(/ /g)].map(({ index }) => index).sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
  return name.length > 12 && gaps.length ? [name.slice(0, gaps[0]), name.slice(gaps[0] + 1)] : [name];
}

/** The letters of the back in light steel on nothing. With lines, the first of them is the name and the largest. */
const backLetters = ({ title, lines }, width) => drawn(width, width, (context) => {
  const size = 1024; // all numbers below are for this size
  context.scale(width / size, width / size);
  if (!title) return;
  context.fillStyle = '#eef4f4';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const [name, address, chain] = lines;
  if (!name) {
    context.fontStretch = 'expanded';
    fitted(context, title, 800, 150, size * 0.76);
    context.fillText(title, size / 2, size / 2);
    return;
  }
  fitted(context, title, 650, 62, size * 0.5);
  context.fillText(title, size / 2, size * 0.185);
  context.fontStretch = 'expanded';
  const parts = nameLines(name);
  const longest = parts.reduce((a, b) => (b.length > a.length ? b : a));
  fitted(context, longest, 800, 138, size * 0.82);
  parts.forEach((part, i) => context.fillText(part, size / 2, size * (0.375 + (i - (parts.length - 1) / 2) * 0.13), size * 0.84));
  context.fontStretch = 'normal';
  // An address is too long for one line that can be read.
  context.font = `650 64px ${MONO}`;
  if (address) [address.slice(0, 21), address.slice(21)].forEach((line, i) => context.fillText(line, size / 2, size * (0.585 + i * 0.075)));
  context.font = `650 62px ${WIDE}`;
  if (chain) context.fillText(chain, size / 2, size * 0.795, size * 0.6);
});

/** A soft round light on black, for everything that shines. */
export const softLight = () => drawn(256, 256, (context, size) => {
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  // It falls off like a real light in haze, without an edge.
  for (let i = 0; i <= 12; i++) {
    const r = i / 12;
    const value = Math.round(255 * ((1 - r) ** 2.4) * (1 - r * r * 0.5));
    gradient.addColorStop(r, `rgb(${value} ${value} ${value})`);
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
});

/** The middle of a picture as a square, not larger than needed. */
export function squareOf(picture, most = 1024) {
  const { width, height } = picture;
  const side = Math.min(width, height);
  const size = Math.min(most, side);
  return drawn(size, size, (context) => {
    context.fillStyle = '#0b1c1d';
    context.fillRect(0, 0, size, size);
    context.drawImage(picture, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
  });
}

/* ---------- Shapes ---------- */

const rounded = (r, z, radius, from, to) => Array.from({ length: 5 }, (_, i) => {
  const angle = from + ((to - from) * i) / 4;
  return new Vector2(r + Math.cos(angle) * radius, z + Math.sin(angle) * radius);
});

/** A ring with rounded edges around the z axis. */
export function ringGeometry() {
  const [inside, outside, half, soft] = [RING_INSIDE - 0.02, RING_OUTSIDE, HALF_THICKNESS, 0.035];
  const outline = [
    ...rounded(inside + soft, half - soft, soft, Math.PI, Math.PI / 2),
    ...rounded(outside - soft, half - soft, soft, Math.PI / 2, 0),
    ...rounded(outside - soft, -half + soft, soft, 0, -Math.PI / 2),
    ...rounded(inside + soft, -half + soft, soft, -Math.PI / 2, -Math.PI),
  ];
  // Against the clock, or all surfaces would point into the metal. With fewer steps, the fans of light on it show them.
  return new LatheGeometry([...outline, outline[0]].reverse(), 288).rotateX(Math.PI / 2);
}

/** A flat band. Its texture runs once around it, clockwise from the top, and the letters stand with their feet inside. */
export function bandGeometry(inside, outside, steps = 256) {
  const [positions, uvs, normals, index] = [[], [], [], []];
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps) * 2 * Math.PI;
    for (const [radius, v] of [[inside, 0], [outside, 1]]) {
      positions.push(Math.sin(angle) * radius, Math.cos(angle) * radius, 0);
      uvs.push(i / steps, v);
      normals.push(Math.sin(angle) * SLOPE, Math.cos(angle) * SLOPE, 1); // it falls off a little to the outside
    }
    if (i < steps) index.push(2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 1, 2 * i + 2, 2 * i + 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setIndex(index);
  return geometry;
}

export function toothGeometry() {
  const half = (Math.PI * RING_OUTSIDE / TEETH) * 0.6;
  const shape = new Shape([new Vector2(-half, -0.2), new Vector2(-half * 0.82, 1), new Vector2(half * 0.82, 1), new Vector2(half, -0.2)]);
  const geometry = new ExtrudeGeometry(shape, { depth: TOOTH_DEPTH - 0.03, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.008, bevelSegments: 2 }).translate(0, 0, -(TOOTH_DEPTH - 0.03) / 2);
  // Thinner towards its end, so that every tooth catches the light at its own angle.
  const { position } = geometry.attributes;
  for (let i = 0; i < position.count; i++) position.setZ(i, position.getZ(i) * (1 - 0.3 * Math.max(0, position.getY(i))));
  geometry.computeVertexNormals();
  return geometry;
}

/** A thick lens: flat behind, round in front. */
export function glassGeometry() {
  const [radius, height, edge] = [0.995, 0.15, 0.05];
  const ball = (radius ** 2 + height ** 2) / (2 * height);
  const profile = [new Vector2(radius, 0.01), new Vector2(radius, edge)];
  for (let i = 1; i <= 16; i++) {
    const r = radius * (1 - i / 16);
    profile.push(new Vector2(r, edge + Math.sqrt(ball ** 2 - r ** 2) - (ball - height)));
  }
  return new LatheGeometry(profile, 96).rotateX(Math.PI / 2);
}

/** The fingerprint of an address in enamel, one shape for each ring. Every segment that is on stands out of the ground. */
export function reliefGeometries(address) {
  const [dark, bright, empty] = [new Color('#2f8f88'), new Color('#66fcf1'), new Color('#16262a')];
  const painted = (geometry, { r, g, b }) => {
    const { count } = geometry.attributes.position;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    return geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  };
  const segmentOf = ({ inside, outside, from, to, brightness }, isOn) => {
    const shape = new Shape();
    // Three.js counts angles from the right and against the clock.
    shape.absarc(0, 0, outside, Math.PI / 2 - from, Math.PI / 2 - to, true);
    shape.absarc(0, 0, inside, Math.PI / 2 - to, Math.PI / 2 - from, false);
    // The steps of an arc are as long in every ring. Three.js doubles the number for arcs.
    const curveSegments = Math.ceil(2 + 6 * outside);
    const geometry = new ExtrudeGeometry(shape, { depth: isOn ? 0.03 : 0.004, curveSegments, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: isOn ? 2 : 1 });
    return painted(geometry, isOn ? dark.clone().lerp(bright, brightness) : empty);
  };
  const parts = fingerprint(address);
  const rings = Array.from({ length: parts.length / SEGMENTS }, (_, ring) => {
    // All segments of a ring that are on have the same shape, and so have those that are off. Only their place is another one.
    const segments = parts.slice(ring * SEGMENTS, (ring + 1) * SEGMENTS);
    const shapes = new Map();
    return mergeGeometries(segments.map(({ isOn }, i) => {
      if (!shapes.has(isOn)) shapes.set(isOn, segmentOf(segments[0], isOn));
      return shapes.get(isOn).clone().rotateZ((-2 * Math.PI * i) / SEGMENTS);
    }));
  });
  const middle = new CylinderGeometry(34 / 600, 34 / 600, 0.04, 48).rotateX(Math.PI / 2).translate(0, 0, 0.02).toNonIndexed();
  return [...rings, painted(middle, bright)];
}

/** How far a ring has turned: like a combination lock, one after the other from the inside, with a rest in between. */
export function searchAngle(ring, time) {
  const turns = Math.max(0, time - 900 - ring * 110) / 4200;
  const share = Math.min(1, (turns % 1) * 2.4);
  const eased = share * share * (3 - 2 * share);
  return (ring % 2 ? 1 : -1) * (Math.floor(turns) + eased) * (1 + ((ring * 3) % 5)) * (Math.PI / 4);
}
