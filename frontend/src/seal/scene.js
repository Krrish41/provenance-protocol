// The seal in three.js. This runs in a worker (worker.js), so there is no page here: no document, no window.
import {
  BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Group,
  InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, NeutralToneMapping,
  Object3D, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Scene, Shape, SphereGeometry, SRGBColorSpace,
  Texture, Vector2, WebGLRenderer, BackSide, DoubleSide,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fingerprint, RING_INSIDE, RING_OUTSIDE, TEETH, toothAngle, toothLengths } from './shape';

const [VIEW_ANGLE, DISTANCE] = [26, 7.6]; // at this distance the camera sees what VIEW in shape.js says
const HALF_THICKNESS = 0.15;
const TOOTH_DEPTH = 0.2;
const SLOPE = 0.34;
const CUT_TIME = 1500; // for all teeth together
const TOO_SLOW = 80; // ms for one picture
const MONO = "'Red Hat Mono', monospace";
const WIDE = "Archivo, sans-serif";

/* ---------- Light: a dark room with a few soft lamps, as in a photo studio ---------- */

function studio(renderer) {
  const room = new Scene();
  const add = (geometry, color, strength, [x, y, z], [width, height]) => {
    const lamp = new Mesh(geometry, new MeshBasicMaterial({ color: new Color(color).multiplyScalar(strength), side: DoubleSide }));
    lamp.position.set(x, y, z);
    lamp.scale.set(width, height, 1);
    lamp.lookAt(0, 0, 0);
    room.add(lamp);
  };
  room.add(new Mesh(new SphereGeometry(20, 32, 16), new MeshBasicMaterial({ color: '#2a4748', side: BackSide })));
  const plane = new PlaneGeometry(1, 1);
  add(plane, '#ffffff', 8, [-6, 7, 7], [7, 3]);
  add(plane, '#ffffff', 6, [9, 2, 4], [1.6, 9]);
  add(plane, '#f2fffd', 3, [-10, -2, 4], [1.4, 8]);
  add(plane, '#c8f5ef', 3.5, [3, -9, 6], [9, 2]);
  add(plane, '#ffffff', 1.1, [-4, -3, 12], [5, 1.2]);
  add(plane, '#ffffff', 1.4, [4, 3.5, 11], [4, 1]);
  add(plane, '#e6fbf8', 1.5, [1, -8, 9], [10, 3]);
  add(plane, '#ffffff', 1.5, [9, -2, 10], [2, 7]);
  add(plane, '#dff5f2', 4, [0, 4, -11], [9, 4]);
  const generator = new PMREMGenerator(renderer);
  const { texture } = generator.fromScene(room, 0.02);
  generator.dispose();
  return texture;
}

/* ---------- Lettering, struck into the metal ---------- */

function drawn(width, height, draw) {
  const canvas = new OffscreenCanvas(width, height);
  draw(canvas.getContext('2d'), width, height);
  return canvas;
}

/** Brushed metal. The letters are dark enamel in it, and a smaller copy of them gives soft edges to their depth. */
function metalWithLetters(canvas, renderer, brushed = {}) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const depth = new CanvasTexture(drawn(Math.ceil(canvas.width / 3), Math.ceil(canvas.height / 3), (context, width, height) => context.drawImage(canvas, 0, 0, width, height)));
  depth.anisotropy = texture.anisotropy;
  return new MeshPhysicalMaterial({ color: '#c9d4d2', metalness: 1, roughness: 0.36, map: texture, bumpMap: depth, bumpScale: 1.1, ...brushed });
}

const BRUSHED = { anisotropy: 0.75, anisotropyRotation: 0 };

const hashLetters = (hash, widest) => drawn(widest, widest / 32, (context, width, height) => {
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  if (!hash) return;
  context.fillStyle = '#07191a';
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

const backLetters = ({ title, lines }) => drawn(1024, 1024, (context, size) => {
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, size, size);
  context.fillStyle = '#07191a';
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

/* ---------- Shapes ---------- */

const rounded = (r, z, radius, from, to) => Array.from({ length: 7 }, (_, i) => {
  const angle = from + ((to - from) * i) / 6;
  return new Vector2(r + Math.cos(angle) * radius, z + Math.sin(angle) * radius);
});

/** A ring with rounded edges around the z axis. */
function ringGeometry() {
  const [inside, outside, half, soft] = [RING_INSIDE - 0.02, RING_OUTSIDE, HALF_THICKNESS, 0.035];
  const outline = [
    ...rounded(inside + soft, half - soft, soft, Math.PI, Math.PI / 2),
    ...rounded(outside - soft, half - soft, soft, Math.PI / 2, 0),
    ...rounded(outside - soft, -half + soft, soft, 0, -Math.PI / 2),
    ...rounded(inside + soft, -half + soft, soft, -Math.PI / 2, -Math.PI),
  ];
  return new LatheGeometry([...outline, outline[0]], 192).rotateX(Math.PI / 2);
}

/** A flat band. Its texture runs once around it, clockwise from the top, and the letters stand with their feet inside. */
function bandGeometry(inside, outside, steps = 512) {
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

function toothGeometry() {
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
function glassGeometry() {
  const [radius, height, edge] = [0.995, 0.15, 0.05];
  const ball = (radius ** 2 + height ** 2) / (2 * height);
  const profile = [new Vector2(0, 0), new Vector2(radius - 0.01, 0), new Vector2(radius, 0.01), new Vector2(radius, edge)];
  for (let i = 1; i <= 24; i++) {
    const r = radius * (1 - i / 24);
    profile.push(new Vector2(r, edge + Math.sqrt(ball ** 2 - r ** 2) - (ball - height)));
  }
  return new LatheGeometry(profile, 128).rotateX(Math.PI / 2);
}

/** The fingerprint of an address in enamel, one shape for each ring. Every segment that is on stands out of the ground. */
function reliefGeometries(address) {
  const [dark, bright, empty] = [new Color('#2f8f88'), new Color('#66fcf1'), new Color('#16262a')];
  const parts = fingerprint(address).map(({ inside, outside, from, to, isOn, brightness }) => {
    const shape = new Shape();
    // Three.js counts angles from the right and against the clock.
    shape.absarc(0, 0, outside, Math.PI / 2 - from, Math.PI / 2 - to, true);
    shape.absarc(0, 0, inside, Math.PI / 2 - to, Math.PI / 2 - from, false);
    const geometry = new ExtrudeGeometry(shape, { depth: isOn ? 0.03 : 0.004, curveSegments: 14, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.004, bevelOffset: -0.004, bevelSegments: 2 });
    const color = isOn ? dark.clone().lerp(bright, brightness) : empty;
    geometry.setAttribute('color', new Float32BufferAttribute(Array.from({ length: geometry.attributes.position.count }, () => color.toArray()).flat(), 3));
    return geometry;
  });
  const middle = new CylinderGeometry(34 / 600, 34 / 600, 0.04, 48).rotateX(Math.PI / 2).translate(0, 0, 0.02).toNonIndexed();
  middle.setAttribute('color', new Float32BufferAttribute(Array.from({ length: middle.attributes.position.count }, () => bright.toArray()).flat(), 3));
  const rings = Array.from({ length: parts.length / 8 }, (_, ring) => mergeGeometries(parts.slice(ring * 8, ring * 8 + 8)));
  return [...rings, middle];
}

/** How far a ring has turned: like a combination lock, one after the other from the inside, with a rest in between. */
function searchAngle(ring, time) {
  const turns = Math.max(0, time - 900 - ring * 110) / 4200;
  const share = Math.min(1, (turns % 1) * 2.4);
  const eased = share * share * (3 - 2 * share);
  return (ring % 2 ? 1 : -1) * (Math.floor(turns) + eased) * (1 + ((ring * 3) % 5)) * (Math.PI / 4);
}

/** The middle of a picture as a square, not larger than needed. */
function squareOf(picture) {
  const { width, height } = picture;
  const side = Math.min(width, height);
  const size = Math.min(1024, side);
  return drawn(size, size, (context) => {
    context.fillStyle = '#0b1c1d';
    context.fillRect(0, 0, size, size);
    context.drawImage(picture, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
  });
}

/* ---------- The scene ---------- */

/** Without a graphics processor some browsers let the main one do its work. That is far too slow for this. */
function isDrawnInSoftware(context) {
  let name = context.getParameter(context.RENDERER);
  if (name === 'WebKit WebGL') { // the browsers that hide the real name there
    const info = context.getExtension('WEBGL_debug_renderer_info');
    if (info) name = context.getParameter(info.UNMASKED_RENDERER_WEBGL);
  }
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** Draws the seal into a canvas. Returns null if this device has no graphics processor for it or a very slow one. */
export function createSeal(canvas, size) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  if (!context || isDrawnInSoftware(context)) return null;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new Scene();
  scene.environment = studio(renderer);
  const camera = new PerspectiveCamera(VIEW_ANGLE, 1, 0.1, 80);
  camera.position.z = 8;
  const shine = new PointLight('#ffffff', 14, 0, 2);
  scene.add(shine);

  const seal = new Group();
  scene.add(seal);
  const layers = { glass: new Group(), picture: new Group(), ring: new Group(), back: new Group() };
  seal.add(...Object.values(layers));

  // Ring, teeth and hash
  const metal = new MeshPhysicalMaterial({ color: '#bccac7', metalness: 1, roughness: 0.27, clearcoat: 0.3, clearcoatRoughness: 0.3 });
  layers.ring.add(new Mesh(ringGeometry(), metal));
  const teeth = new InstancedMesh(toothGeometry(), metal, TEETH);
  layers.ring.add(teeth);
  const widest = Math.min(8192, renderer.capabilities.maxTextureSize);
  const band = new Mesh(bandGeometry(RING_INSIDE + 0.01, RING_OUTSIDE - 0.03), metalWithLetters(hashLetters(null, 64), renderer, BRUSHED));
  band.position.z = HALF_THICKNESS + 0.0015;
  layers.ring.add(band);

  // Picture
  // It has a map of one colour from the start. A map that comes later would need a new shader, and the seal would stop for that time.
  const plain = new CanvasTexture(drawn(2, 2, (context2d) => { context2d.fillStyle = '#13282a'; context2d.fillRect(0, 0, 2, 2); }));
  plain.colorSpace = SRGBColorSpace;
  const enamel = new MeshPhysicalMaterial({ map: plain, emissiveMap: plain, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2 });
  const disc = new Mesh(new CircleGeometry(1.005, 128), enamel);
  disc.position.z = 0.02;
  const discBody = new Mesh(new CylinderGeometry(1.004, 1.004, 0.035, 128, 1, true).rotateX(Math.PI / 2), metal);
  layers.picture.add(disc, discBody);

  // Glass
  const glass = new Mesh(glassGeometry(), new MeshPhysicalMaterial({
    transmission: 1, roughness: 0.015, thickness: 0.22, ior: 1.38, clearcoat: 1, clearcoatRoughness: 0.02,
    attenuationColor: '#effffd', attenuationDistance: 5, envMapIntensity: 0.75, specularIntensity: 0.8,
  }));
  glass.position.z = 0.075;
  layers.glass.add(glass);

  // Three.js puts white behind glass if the canvas is transparent. This wall in the colour of the page is there for the glass only.
  const wall = new Mesh(new PlaneGeometry(60, 60), new MeshBasicMaterial({ color: '#1c4e4f', depthWrite: false, toneMapped: false }));
  wall.position.z = -8;
  wall.renderOrder = -1;
  wall.onBeforeRender = (_renderer, _scene, _camera, _geometry, material) => { material.colorWrite = !!renderer.getRenderTarget(); };
  scene.add(wall);

  // Back
  const back = new Mesh(new CircleGeometry(1.005, 128).rotateY(Math.PI), metalWithLetters(backLetters({ title: '', lines: [] }), renderer));
  back.position.z = -0.12;
  const plate = new Mesh(new CylinderGeometry(1.004, 1.004, 0.07, 128).rotateX(Math.PI / 2), metal);
  plate.position.z = -0.083;
  layers.back.add(back, plate);

  /* ---------- State ---------- */

  const now = { x: 0, y: 0, spin: 0, apart: 0, scale: 1, turn: 0, tilt: 0, left: 0, up: 0 };
  const goal = { ...now };
  let speed = 0; // of a spin by hand
  let isHeld = false;
  let isStill = false;
  let lengths = null;
  let cutSince = null;
  let searching = null; // { rings, since }
  let frame = 0;
  let lastTime = 0;
  let slowFrames = 0;
  let density = size.ratio;
  const helper = new Object3D();

  /** `share` goes from 0 (smooth) to 1 (all teeth cut), clockwise from the top. */
  function placeTeeth(share) {
    for (let i = 0; i < TEETH; i++) {
      const progress = Math.min(1, Math.max(0, share * (TEETH + 14) - i) / 14);
      const eased = 1 - (1 - progress) ** 3;
      const angle = toothAngle(i);
      helper.position.set(Math.sin(angle) * (RING_OUTSIDE - 0.02), Math.cos(angle) * (RING_OUTSIDE - 0.02), 0);
      helper.rotation.set(0, 0, -angle);
      helper.scale.set(1, lengths ? Math.max(0.0001, (lengths[i] + 0.02) * eased) : 0.0001, 1);
      helper.updateMatrix();
      teeth.setMatrixAt(i, helper.matrix);
    }
    teeth.instanceMatrix.needsUpdate = true;
    teeth.visible = !!lengths;
  }
  placeTeeth(0);

  function resize() {
    const { width, height } = size;
    if (!width || !height) return;
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The seal always fits into the shorter side.
    camera.position.z = DISTANCE * Math.max(1, 1 / camera.aspect);
    camera.updateProjectionMatrix();
  }

  function apply(time) {
    const breathe = isStill ? 0 : 1;
    seal.rotation.set(
      now.tilt + now.y * 0.42 + Math.sin(time / 2300) * 0.05 * breathe,
      now.turn + now.spin + now.x * 0.6 + Math.sin(time / 3100) * 0.16 * breathe,
      0,
    );
    seal.position.set(now.left, now.up + Math.sin(time / 1900) * 0.015 * breathe, 0);
    seal.scale.setScalar(now.scale);
    const { apart } = now;
    layers.glass.position.z = apart * 1.35;
    layers.picture.position.z = apart * 0.62;
    layers.ring.position.z = apart * -0.1;
    layers.back.position.z = apart * -0.85;
    if (searching && !isStill) searching.rings.forEach((ring, index) => { ring.rotation.z = searchAngle(index, time - searching.since); });

    let light = 14;
    if (cutSince !== null) {
      const share = Math.min(1, (time - cutSince) / CUT_TIME);
      placeTeeth(share);
      light = 14 + 60 * Math.sin(Math.PI * share);
      const angle = share * 2 * Math.PI;
      shine.position.set(Math.sin(angle) * 1.9, Math.cos(angle) * 1.9, 1.1);
      if (share === 1) cutSince = null;
    } else {
      shine.position.set(now.x * 3.2 - 1.3 + now.left, 1.7 - now.y * 2.6 + now.up, 2.6);
    }
    shine.intensity = light;
    renderer.render(scene, camera);
  }

  function step() {
    frame = 0;
    const time = performance.now();
    const passed = Math.min(50, time - lastTime);
    // A slow device gets fewer pixels. Long gaps say nothing about it: a covered window gets one frame per second.
    const gap = time - lastTime;
    if (gap < 250) slowFrames = gap > 26 ? slowFrames + 1 : Math.max(0, slowFrames - 0.25);
    if (slowFrames > 14 && density > 0.75) {
      slowFrames = 0;
      density = Math.max(0.75, density * 0.7);
      resize();
    }
    lastTime = time;

    if (!isHeld && Math.abs(speed) > 0.00001) {
      goal.spin += speed * passed;
      speed *= Math.exp(-passed / 700);
    } else if (!isHeld) {
      speed = 0;
      goal.spin = Math.round(goal.spin / Math.PI) * Math.PI; // it comes to rest on one of its sides
    }
    let moved = 0;
    for (const key of Object.keys(now)) {
      const share = isStill ? 1 : 1 - Math.exp(-passed / (key === 'spin' ? 220 : 160));
      const by = (goal[key] - now[key]) * share;
      now[key] += by;
      moved += Math.abs(by);
    }
    apply(time);
    if (!isStill || moved > 0.0002 || cutSince !== null || speed) frame = requestAnimationFrame(step);
  }
  const wake = () => { if (!frame && isRunning) { lastTime = performance.now(); frame = requestAnimationFrame(step); } };
  let isRunning = false;

  /** Reading one pixel back waits until the picture is finished. */
  function drawFully(time) {
    apply(time);
    context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** The first picture does not count, because it builds the shaders. */
  function drawingTime() {
    const times = Array.from({ length: 4 }, () => {
      const start = performance.now();
      drawFully(0);
      return performance.now() - start;
    });
    return Math.min(...times.slice(1));
  }

  const made = {
    /** Draws only while the seal is on the screen. */
    run(value) {
      isRunning = value;
      if (value) wake();
      else { cancelAnimationFrame(frame); frame = 0; }
    },
    resize(newSize) {
      size = newSize;
      density = Math.min(density, size.ratio);
      resize();
      wake();
    },
    /** Without movement for visitors who asked for it. */
    setStill(value) { isStill = value; wake(); },
    /** Where the seal is to be: { x, y } from the pointer, { turn, tilt, apart, scale, left, up } from the page. */
    move(values) { Object.assign(goal, values); wake(); },
    jump(values) { Object.assign(goal, values); Object.assign(now, values); wake(); },
    /** Draws it in its place, without the way there. Resolves when the canvas shows that picture. */
    show() {
      Object.assign(now, goal);
      drawFully(performance.now());
      return new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
    },
    hold() { isHeld = true; speed = 0; },
    drag(by, milliseconds) { goal.spin += by; speed = by / Math.max(8, milliseconds); wake(); },
    letGo() { isHeld = false; wake(); },
    turnOver() { goal.spin += Math.PI; wake(); },
    setPicture(picture) {
      const texture = new Texture(squareOf(picture));
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      texture.needsUpdate = true;
      made.clearPicture();
      Object.assign(enamel, { map: texture, emissiveMap: texture, emissiveIntensity: 0.55 });
    },
    clearPicture() {
      if (enamel.map !== plain) enamel.map.dispose();
      Object.assign(enamel, { map: plain, emissiveMap: plain, emissiveIntensity: 0 });
      wake();
    },
    /** With `isSearching` the rings turn as if they were looking for their address. */
    setRelief(address, isSearching) {
      const material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12, emissive: '#66fcf1', emissiveIntensity: 0.07 });
      const shapes = reliefGeometries(address);
      const reliefs = (isSearching ? shapes : [mergeGeometries(shapes)]).map((shape) => new Mesh(shape, material));
      reliefs.forEach((relief) => { relief.position.z = 0.022; });
      layers.picture.add(...reliefs);
      searching = isSearching ? { rings: reliefs, since: performance.now() } : null;
      wake();
    },
    setHash(hash, isNew) {
      lengths = toothLengths(hash);
      const old = band.material;
      band.material = metalWithLetters(hashLetters(lengths && hash, lengths ? widest : 64), renderer, BRUSHED);
      old.map.dispose();
      old.bumpMap.dispose();
      old.dispose();
      if (isNew && lengths && !isStill) cutSince = performance.now();
      else placeTeeth(1);
      wake();
    },
    setBack(text) {
      const old = back.material;
      back.material = metalWithLetters(backLetters(text), renderer, { bumpScale: 0.6 });
      old.map.dispose();
      old.bumpMap.dispose();
      old.dispose();
      wake();
    },
    dispose() {
      cancelAnimationFrame(frame);
      isRunning = false;
      scene.traverse(({ geometry, material }) => {
        geometry?.dispose();
        material?.map?.dispose();
        material?.bumpMap?.dispose();
        material?.dispose();
      });
      scene.environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // a browser allows only a few of them at the same time
    },
  };

  resize();
  if (drawingTime() < TOO_SLOW) return made;
  made.dispose();
  return null;
}
