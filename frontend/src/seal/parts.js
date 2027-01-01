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

/**
 * The back of a seal: a dark plate with an inlay that shines by itself. Light letters on dark metal can be read from every
 * side, while engraved ones vanish wherever the metal mirrors the dark part of the room.
 */
export function backWithInlay(canvas, renderer, { light }) {
  const material = metalWithLetters(canvas, renderer, { color: '#2a3538', roughness: 0.5, bumpScale: 0.6, envMapIntensity: 0.7 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.light = light;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 light;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += (1.0 - texture2D(map, vMapUv).r) * mix(light, vec3(1.0), 0.6) * 0.95;
        // The plate takes a little of the light of its rim, or it would be a black hole.
        totalEmissiveRadiance += light * 0.035 * smoothstep(0.0, 0.5, distance(vMapUv, vec2(0.5)));`);
  };
  material.customProgramCacheKey = () => 'inlay';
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

export const backLetters = ({ title, lines }, width = 1024) => drawn(width, width, (context) => {
  const size = 1024; // all numbers below are for this size
  context.scale(width / size, width / size);
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  if (!title) return;
  context.fillStyle = '#000000';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fontStretch = 'expanded';
  fitted(context, title, 800, 130, size * 0.76);
  context.fillText(title, size / 2, size * 0.42);
  context.fontStretch = 'normal';
  // An address is too long for one line that can be read.
  lines.flatMap((line) => (/^0x/.test(line) ? [line.slice(0, 22), line.slice(22)] : [line])).forEach((line, i) => {
    context.font = `600 46px ${/^[0-9a-fx]{20,}$/i.test(line) ? MONO : WIDE}`;
    context.fillText(line, size / 2, size * (0.54 + i * 0.062), size * 0.8);
  });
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

const rounded = (r, z, radius, from, to) => Array.from({ length: 7 }, (_, i) => {
  const angle = from + ((to - from) * i) / 6;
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
  return new LatheGeometry([...outline, outline[0]], 128).rotateX(Math.PI / 2);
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
