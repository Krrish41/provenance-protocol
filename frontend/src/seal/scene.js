// The scene with the seals in three.js. This runs in a worker (worker.js), so there is no page here: no document, no window.
// There are two kinds: "single" shows one seal in its box, "hall" a dark room with many of them over a floor that mirrors them.
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, Fog, HalfFloatType, InstancedMesh, LinearMipmapLinearFilter,
  Matrix4, Mesh, NeutralToneMapping, Object3D, PerspectiveCamera, PlaneGeometry, Points, PointLight, Scene, ShaderMaterial,
  TetrahedronGeometry, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three';
import { isDrawnInSoftware } from './isDrawnInSoftware';
import { follow, layoutOf, PARALLAX, pullOf } from './layout';
import { createModel, createShared, reliefMaterial } from './model';
import { studio } from './parts';
import { FLOOR, FOG, GROUND, HALL_ANGLE, STRIKE } from './shape';

const [VIEW_ANGLE, DISTANCE] = [26, 7.6]; // at this distance the camera sees what VIEW in shape.js says
const TOO_SLOW = 80; // ms for one picture
const MOST_LIGHTS = 12;
const REORDER = 900; // ms in which the seals go to their places in a new order

/* ---------- The room ---------- */

/** The places and colours of everything that shines, for the floor and the dust. */
const createLights = () => ({
  places: { value: Array.from({ length: MOST_LIGHTS }, () => new Vector3(0, -99, 0)) },
  colors: { value: Array.from({ length: MOST_LIGHTS }, () => new Color(0, 0, 0)) },
});

/** A wet, dark floor. It shows what stands above it, upside down and blurred, and the light of every seal. */
function createFloor(lights) {
  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, samples: 0 });
  const values = { mirror: { value: target.texture }, place: { value: new Matrix4() }, mirrored: { value: 1 }, ...lights };
  const floor = new Mesh(new PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new ShaderMaterial({
    uniforms: values,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
      uniform mat4 place; varying vec4 vMirror; varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vMirror = place * world;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: `
      uniform sampler2D mirror; uniform float mirrored; uniform vec3 places[${MOST_LIGHTS}]; uniform vec3 colors[${MOST_LIGHTS}];
      varying vec4 vMirror; varying vec3 vWorld;
      float random(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(random(i), random(i + vec2(1, 0)), f.x), mix(random(i + vec2(0, 1)), random(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        vec3 toEye = normalize(cameraPosition - vWorld);
        float wet = noise(vWorld.xz * 0.9) * 0.6 + noise(vWorld.xz * 3.7) * 0.4;
        vec3 sum = vec3(0.0);
        if (mirrored > 0.5) {
          vec2 at = vMirror.xy / vMirror.w + vec2((wet - 0.5) * 0.012, 0.0);
          float spread = 0.0055 + 0.007 * wet;
          for (int i = -3; i <= 3; i++) {
            float f = float(i);
            sum += textureLod(mirror, at + vec2(0.0, f * spread), 1.4 + wet * 1.3).rgb * exp(-f * f * 0.16);
          }
          sum *= 0.32 * (0.28 + 0.5 * wet) * (0.55 + pow(1.0 - toEye.y, 3.0));
        }
        for (int i = 0; i < ${MOST_LIGHTS}; i++) {
          vec3 way = places[i] - vWorld;
          float far = dot(way, way);
          sum += colors[i] * (0.5 * way.y / (far * sqrt(far) + 0.5)) * (0.5 + 0.5 * wet);
        }
        float end = smoothstep(26.0, 7.0, distance(cameraPosition, vWorld));
        gl_FragColor = vec4(sum * end, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  floor.position.y = FLOOR;
  floor.renderOrder = 1;
  return { floor, target, values };
}

/** Dust in the air. It is only seen where a seal shines on it. */
function createDust(lights, amount = 420) {
  const random = (from, to) => from + Math.random() * (to - from);
  const positions = new Float32Array(amount * 3);
  for (let i = 0; i < amount; i++) positions.set([random(-11, 11), random(FLOOR + 0.1, 4.6), random(-9, 5.5)], i * 3);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  const values = { time: { value: 0 }, middle: { value: 0 }, size: { value: 1 }, ...lights };
  const dust = new Points(geometry, new ShaderMaterial({
    uniforms: values,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    vertexShader: `
      uniform float time; uniform float size; uniform float middle; uniform vec3 places[${MOST_LIGHTS}]; uniform vec3 colors[${MOST_LIGHTS}];
      varying vec3 vColor;
      void main() {
        float own = fract(sin(dot(position.xy, vec2(12.9898, 78.233))) * 43758.5453);
        vec3 p = position + vec3(sin(time * (0.05 + own * 0.06) + own * 40.0) * 0.9, sin(time * (0.07 + own * 0.05) + own * 90.0) * 0.5, cos(time * 0.06 + own * 70.0) * 0.8);
        p.z = mod(p.z - middle + 9.0, 15.0) - 9.0 + middle; // the dust goes along with the camera
        vec3 sum = vec3(0.02, 0.03, 0.032);
        for (int i = 0; i < ${MOST_LIGHTS}; i++) { vec3 way = places[i] - p; sum += colors[i] * 0.5 / (0.6 + dot(way, way)); }
        vColor = sum * (0.35 + 0.65 * own);
        vec4 seen = viewMatrix * vec4(p, 1.0);
        gl_PointSize = size * (0.35 + own * 0.9) / max(1.0, -seen.z);
        gl_Position = projectionMatrix * seen;
      }`,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        gl_FragColor = vec4(vColor * pow(max(0.0, 1.0 - d), 1.6), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  dust.frustumCulled = false;
  dust.renderOrder = 3;
  return { dust, values };
}

/** Chips of metal that fly when a seal is struck. */
function createChips(material, amount = 90) {
  const mesh = new InstancedMesh(new TetrahedronGeometry(0.06), material, amount);
  mesh.frustumCulled = false;
  mesh.visible = false;
  const helper = new Object3D();
  let chips = [];
  let since = 0;
  return {
    mesh,
    start({ x, y, z, scale }) {
      since = 0;
      mesh.visible = true;
      chips = Array.from({ length: amount }, () => {
        const angle = Math.random() * 2 * Math.PI;
        const speed = 1.6 + Math.random() ** 2 * 5;
        const edge = (0.9 + Math.random() * 0.5) * scale;
        return {
          place: [x + Math.sin(angle) * edge, y + Math.cos(angle) * edge, z + 0.2],
          pace: [Math.sin(angle) * speed, Math.cos(angle) * speed + 1.2, 0.6 + Math.random() * 4],
          turn: [Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 6],
          size: 0.35 + Math.random() ** 3 * 1.5,
        };
      });
    },
    update(passed) {
      if (!mesh.visible) return false;
      since += passed;
      const step = passed / 1000;
      chips.forEach(({ place, pace, turn, size }, i) => {
        pace[1] -= 9.5 * step;
        for (let axis = 0; axis < 3; axis++) place[axis] += pace[axis] * step;
        if (place[1] < FLOOR + 0.04 && pace[1] < 0) {
          place[1] = FLOOR + 0.04;
          pace[1] *= -0.34;
          pace[0] *= 0.6;
          pace[2] *= 0.6;
        }
        helper.position.set(...place);
        helper.rotation.set(turn[0] * since / 1000, turn[1] * since / 1000, turn[2]);
        helper.scale.setScalar(size * Math.min(1, Math.max(0.0001, (STRIKE.end - since) / 500)));
        helper.updateMatrix();
        mesh.setMatrixAt(i, helper.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.visible = since < STRIKE.end;
      return true;
    },
  };
}

/* ---------- The scene ---------- */

/** Draws into a canvas. Returns null if this device has no graphics processor for it. */
export function createScene(canvas, { kind, ...size }) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true });
  if (!context || isDrawnInSoftware(context)) return null;
  const isHall = kind === 'hall';
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.info.autoReset = false;

  const scene = new Scene();
  scene.environment = studio(renderer);
  scene.environmentIntensity = isHall ? 0.5 : 0.95;
  if (isHall) {
    scene.background = new Color(GROUND);
    scene.fog = new Fog(GROUND, ...FOG);
  }
  const camera = new PerspectiveCamera(isHall ? HALL_ANGLE : VIEW_ANGLE, 1, 0.1, 80);
  const shine = new PointLight('#ffffff', isHall ? 6 : 14, 0, 2);
  scene.add(shine);

  const shared = createShared(renderer);
  const seals = new Map();
  const lights = createLights();
  const room = isHall ? { ...createFloor(lights), ...(() => { const { dust, values } = createDust(lights); return { dust, dustValues: values }; })() } : null;
  if (room) scene.add(room.floor, room.dust);
  const chips = createChips(shared.metal);
  scene.add(chips.mesh);
  const mirrorCamera = new PerspectiveCamera();

  let isStill = false;
  let frame = 0;
  let lastTime = 0;
  let slowFrames = 0;
  let isRunning = false;
  let isShown = false; // before that nothing is drawn, or half a scene would hold up the rest
  let density = size.ratio;
  // Firefox cannot say when its shaders are ready, and three.js would write a warning about that.
  const buildForTarget = () => (renderer.extensions.has('KHR_parallel_shader_compile') ? renderer.compileAsync(scene, camera) : renderer.compile(scene, camera));
  /** Shaders for the canvas and for the picture that the floor mirrors. They are built beside everything else. */
  async function buildShaders() {
    if (!room?.values.mirrored.value) return buildForTarget();
    renderer.setRenderTarget(room.target);
    const mirrored = buildForTarget();
    renderer.setRenderTarget(null);
    return Promise.all([mirrored, buildForTarget()]);
  }
  const look = { x: 0, y: 0, goalX: 0, goalY: 0 };
  const view = { x: 0, y: 0, z: 8, atX: 0, atY: 0, atZ: 0 };
  let shakeSince = null;

  // Only the place on the way through the hall is smoothed, not each seal by itself. So the seals never leave their paths,
  // and on those they do not touch (see layout.test.js).
  const walk = { layout: null, pull: 0, now: 0, speed: 0, goal: 0, drawn: NaN, changedAt: -Infinity };
  /** Puts the camera and the seals where they belong at this place. Seals that have none there are not drawn. */
  function takePlaces(time) {
    const isChanging = time - walk.changedAt < REORDER;
    if (!walk.layout || (walk.now === walk.drawn && !isChanging)) return isChanging;
    walk.drawn = walk.now;
    const { view: seen, places } = walk.layout(walk.now, camera.aspect);
    Object.assign(view, seen);
    for (const [id, seal] of seals) {
      const place = places[id];
      if (place) {
        Object.assign(seal.goal, place);
        if (!isChanging || !seal.object.visible) Object.assign(seal.now, place);
      }
      seal.object.visible = !!place;
    }
    return true;
  }

  // What comes after the first picture, such as the lettering of another piece, takes a moment to draw. That is done one
  // after the other, and for seals that are not in the picture only while nobody walks.
  const jobs = [];
  function doNextJob() {
    const index = jobs.findIndex(({ id }) => walk.now === walk.goal || seals.get(id)?.object.visible);
    if (index < 0) return;
    const [{ id, work }] = jobs.splice(index, 1);
    work();
    seals.get(id)?.object.traverse(({ material }) => {
      for (const map of [material?.map, material?.bumpMap, material?.emissiveMap]) if (map) renderer.initTexture(map);
    });
  }

  function resize() {
    const { width, height } = size;
    if (!width || !height) return;
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    if (room) {
      room.target.setSize(Math.ceil(width * density * 0.42), Math.ceil(height * density * 0.42));
      room.dustValues.size.value = height * density * 0.085;
    } else {
      camera.position.z = DISTANCE * Math.max(1, 1 / camera.aspect); // the seal always fits into the shorter side
    }
    camera.updateProjectionMatrix();
    walk.drawn = NaN;
  }

  /** What the floor mirrors: the same room from below it. */
  function drawMirror() {
    const { floor, dust, target, values } = room;
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
    mirrorCamera.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirrorCamera.position.set(camera.position.x, 2 * FLOOR - camera.position.y, camera.position.z);
    mirrorCamera.up.set(0, -1, 0);
    mirrorCamera.lookAt(view.atX, 2 * FLOOR - view.atY, view.atZ);
    mirrorCamera.updateMatrixWorld();
    // From a place on the floor to a place in this picture.
    values.place.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse);
    floor.visible = false;
    dust.visible = false;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, mirrorCamera);
    renderer.setRenderTarget(null);
    floor.visible = true;
    dust.visible = true;
  }

  const SINGLE_SWAY = { x: 0.6, y: 0.42, swing: 0.16, drift: 0.015 };
  const HALL_SWAY = { x: 0.3, y: 0.16, swing: 0.2, drift: 0.07 };

  /** One step of everything that moves. `gap` is the time since the last picture. Returns whether something still moves. */
  function update(time, gap) {
    const passed = Math.min(50, gap);
    let isMoving = false;
    const pace = isStill ? 1 : 1 - Math.exp(-passed / 190);
    look.x += (look.goalX - look.x) * pace;
    look.y += (look.goalY - look.y) * pace;
    if (Math.abs(look.goalX - look.x) + Math.abs(look.goalY - look.y) > 0.0005) isMoving = true;

    if (isHall) {
      Object.assign(walk, isStill ? { now: walk.goal, speed: 0 } : follow(walk, walk.goal, gap, walk.pull));
      if (takePlaces(time) || walk.now !== walk.goal || jobs.length) isMoving = true;
    }

    const conditions = { isStill, lookX: look.x, lookY: look.y, sway: isHall ? HALL_SWAY : SINGLE_SWAY };
    let index = 0;
    for (const seal of seals.values()) {
      if (!seal.object.visible) continue;
      if (seal.update(time, passed, conditions)) isMoving = true;
      if (index < MOST_LIGHTS) {
        lights.places.value[index].copy(seal.object.position);
        lights.colors.value[index].copy(seal.own.light.value).multiplyScalar(seal.power * 1.5);
        index++;
      }
    }
    for (; index < MOST_LIGHTS; index++) lights.colors.value[index].setRGB(0, 0, 0);
    if (chips.update(passed)) isMoving = true;

    if (isHall) {
      const hit = shakeSince === null ? 0 : Math.exp(-(time - shakeSince) / 110);
      if (hit < 0.01) shakeSince = null;
      const shake = shakeSince === null || isStill ? 0 : hit * 0.05;
      const moving = isStill ? 0 : 1;
      camera.position.set(
        view.x + look.x * PARALLAX.x + Math.sin(time / 5200) * 0.1 * moving + Math.sin(time / 17) * shake,
        view.y - look.y * PARALLAX.y + Math.sin(time / 23) * shake,
        view.z,
      );
      camera.lookAt(view.atX, view.atY, view.atZ);
      camera.updateMatrixWorld();
      shine.position.set(view.x + look.x * 5, view.y + 2.6 - look.y * 2, view.z - 4);
      room.dustValues.time.value = isStill ? 0 : time / 1000;
      room.dustValues.middle.value = view.z - 10;
    } else {
      const [seal] = seals.values();
      shine.position.set(look.x * 3.2 - 1.3 + (seal?.now.x ?? 0), 1.7 - look.y * 2.6 + (seal?.now.y ?? 0), 2.6);
    }
    return isMoving;
  }

  function draw() {
    renderer.info.reset();
    if (room?.values.mirrored.value) drawMirror();
    renderer.render(scene, camera);
  }

  function step() {
    frame = 0;
    const time = performance.now();
    // A slow device gets fewer pixels. Long gaps say nothing about it: a covered window gets one frame per second.
    const gap = time - lastTime;
    lastTime = time;
    if (gap < 250) slowFrames = gap > 24 ? slowFrames + 1 : Math.max(0, slowFrames - 0.25);
    if (slowFrames > 14) {
      slowFrames = 0;
      if (density > 1) density = 1;
      else if (room?.values.mirrored.value) room.values.mirrored.value = 0;
      else density = Math.max(0.6, density * 0.8);
      resize();
    }
    if (jobs.length) doNextJob();
    const isMoving = update(time, gap);
    draw();
    if (!isStill || isMoving) frame = requestAnimationFrame(step);
  }
  const wake = () => { if (!frame && isRunning && isShown) { lastTime = performance.now(); frame = requestAnimationFrame(step); } };

  /** Reading one pixel back waits until the picture is finished. */
  function drawFully() {
    update(performance.now(), 0);
    draw();
    context.readPixels(0, 0, 1, 1, context.RGBA, context.UNSIGNED_BYTE, new Uint8Array(4));
  }

  /** Draws every part of every seal once, also what is not in the picture, so that nothing has to be uploaded on the way. */
  function drawEverything() {
    const culled = [];
    for (const { object } of seals.values()) {
      object.visible = true;
      object.traverse((part) => { if (part.frustumCulled) culled.push(part); });
    }
    culled.forEach((part) => { part.frustumCulled = false; });
    chips.mesh.visible = true; // or the strike would stop for the time of their first picture
    draw();
    chips.mesh.visible = false;
    culled.forEach((part) => { part.frustumCulled = true; });
    walk.drawn = NaN;
  }

  /** Milliseconds for one picture with one seal. It has to be drawn once before, because the first time takes longer. */
  function drawingTime() {
    const others = [...seals.values()].filter(({ object }) => object.visible).slice(1);
    others.forEach(({ object }) => { object.visible = false; });
    const times = Array.from({ length: 4 }, () => {
      const start = performance.now();
      drawFully();
      return performance.now() - start;
    });
    others.forEach(({ object }) => { object.visible = true; });
    return Math.min(...times);
  }

  // A seal with every material that there is. While the pieces arrive, the shaders for them are built with it.
  let sample = isHall ? createModel(shared) : null;
  let samples = null; // the promise of these shaders

  const made = {
    /** Draws only while the scene is on the screen. */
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
    /** Where the pointer is, from -1 to 1 on both axes. */
    look(x, y) { look.goalX = x; look.goalY = y; wake(); },
    /** The order of the pieces in the gallery. Without numbers the hall is that of the start page. */
    arrange(numbers) {
      walk.layout = layoutOf(numbers);
      walk.pull = pullOf(numbers);
      walk.changedAt = performance.now();
      walk.drawn = NaN;
      wake();
    },
    /** Goes to another place in the hall. */
    go(place, isAtOnce) {
      walk.goal = place;
      if (isAtOnce) Object.assign(walk, { now: place, speed: 0 });
      wake();
    },
    add(id, options) {
      const model = createModel(shared, options);
      model.object.visible = !isHall; // until it has a place
      walk.drawn = NaN;
      seals.set(id, model);
      scene.add(model.object);
      wake();
    },
    remove(id) {
      for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].id === id) jobs.splice(i, 1);
      seals.get(id)?.dispose();
      seals.delete(id);
      wake();
    },
    /**
     * Draws everything in its place, without the way there. Resolves when the canvas shows that picture, with false if
     * this device is too slow for it.
     */
    async show() {
      await samples;
      await buildShaders();
      if (sample) {
        scene.remove(sample.object);
        sample.dispose();
        sample = null;
      }
      for (const { now, goal } of seals.values()) Object.assign(now, goal);
      Object.assign(walk, { now: walk.goal, speed: 0, changedAt: -Infinity });
      if (!isShown) {
        update(performance.now(), 0);
        drawEverything();
        drawFully();
        const time = drawingTime();
        if (time >= TOO_SLOW) return false;
        // On a slower graphics processor the floor shows only the light, and the picture has fewer pixels.
        if (time > 14 && room) room.values.mirrored.value = 0;
        if (time > 9) density = Math.min(1, density);
        resize();
      }
      drawFully();
      await new Promise((resolve) => { requestAnimationFrame(() => requestAnimationFrame(resolve)); });
      isShown = true;
      wake();
      return true;
    },
    /** Brings the press down on a seal that waits for it. */
    strike(id) {
      const seal = seals.get(id);
      if (!seal) return;
      seal.strike(isStill);
      wake();
      if (isStill) return;
      setTimeout(() => {
        const { x, y, z, scale } = seal.goal;
        chips.start({ x, y, z, scale });
        shakeSince = performance.now();
      }, STRIKE.hit);
    },
    dispose() {
      cancelAnimationFrame(frame);
      isRunning = false;
      for (const seal of seals.values()) seal.dispose();
      scene.traverse(({ geometry, material }) => { geometry?.dispose(); material?.dispose(); });
      for (const value of Object.values(shared)) value.dispose?.();
      room?.target.dispose();
      scene.environment.dispose();
      renderer.forceContextLoss(); // a browser allows only a few of them at the same time
    },
  };
  // Orders for one seal. The first value is its number.
  for (const action of ['hold', 'drag', 'letGo', 'turnOver']) {
    made[action] = (id, ...values) => { seals.get(id)?.[action](...values); wake(); };
  }
  // These take longer, so they wait for their turn once the hall can be seen.
  const inTurn = (action) => (id, ...values) => {
    const work = () => action(id, ...values);
    if (isHall && isShown) jobs.push({ id, work });
    else work();
    wake();
  };
  for (const action of ['setPicture', 'clearPicture', 'setRelief', 'setBack']) {
    made[action] = inTurn((id, ...values) => seals.get(id)?.[action](...values));
  }
  made.setHash = inTurn((id, hash, how) => {
    seals.get(id)?.setHash(hash, isStill && how === 'strike' ? 'done' : how === 'strike' ? 'wait' : how);
    if (how === 'strike' && hash && !isStill) made.strike(id);
  });
  /** What a seal does apart from its place in the hall: { rise }, or alone in its box also { x, turn, … }. */
  made.move = (id, values, isAtOnce) => {
    const seal = seals.get(id);
    if (!seal) return;
    Object.assign(seal.goal, values);
    if (isAtOnce) Object.assign(seal.now, values);
    wake();
  };

  resize();
  if (sample) {
    sample.object.add(new Mesh(new PlaneGeometry(), reliefMaterial(sample.own)));
    scene.add(sample.object);
  } else made.add(0, { widest: 8192 });
  samples = buildShaders();
  return made;
}
