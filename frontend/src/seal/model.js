// One seal of metal and glass. Any number of them can stand in a scene: they share their shapes and shaders.
import {
  AdditiveBlending, CanvasTexture, CircleGeometry, Color, CustomBlending, CylinderGeometry, Group, InstancedMesh, Mesh,
  MeshPhysicalMaterial, Object3D, OneFactor, Sprite, SpriteMaterial, SrcAlphaFactor, SRGBColorSpace, Texture, ZeroFactor,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lightOfPicture, NO_LIGHT, RELIEF_LIGHT } from './light';
import {
  bandGeometry, drawn, engravedBack, glassGeometry, HALF_THICKNESS, hashLetters, lightItself, metalWithLetters,
  reliefGeometries, ringGeometry, searchAngle, softLight, squareOf, toothGeometry, turnedGrooves,
} from './parts';
import { RING_INSIDE, RING_OUTSIDE, STRIKE, TEETH, toothAngle, toothLengths } from './shape';

const BRUSHED = { anisotropy: 0.75, anisotropyRotation: 0 };
// Adds light and leaves the canvas as transparent as it is. With AdditiveBlending the page behind it would get darker.
const ONLY_LIGHT = { blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };
const TOOTH_TIME = 0.16; // how long one tooth needs, as a share of the time for all of them

const clamp = (value) => Math.min(1, Math.max(0, value));
/** Springs a little too far and back. */
const spring = (t) => 1 + 2.9 * (t - 1) ** 3 + 1.9 * (t - 1) ** 2;

/** Shapes, materials and textures that all seals of a scene use together. */
export function createShared(renderer) {
  const shine = new CanvasTexture(softLight());
  shine.colorSpace = SRGBColorSpace;
  const plain = new CanvasTexture(drawn(2, 2, (context) => { context.fillStyle = '#0c1719'; context.fillRect(0, 0, 2, 2); }));
  plain.colorSpace = SRGBColorSpace;
  const plate = new CylinderGeometry(1.004, 1.004, 0.07, 96).rotateX(Math.PI / 2);
  return {
    renderer,
    shine,
    plain,
    grooves: turnedGrooves(),
    ring: ringGeometry(),
    tooth: toothGeometry(),
    band: bandGeometry(RING_INSIDE + 0.01, RING_OUTSIDE - 0.03),
    disc: new CircleGeometry(1.005, 96),
    discBody: new CylinderGeometry(1.004, 1.004, 0.035, 96, 1, true).rotateX(Math.PI / 2),
    lens: glassGeometry(),
    backDisc: new CircleGeometry(1.005, 96).rotateY(Math.PI),
    plate,
    // Turned like the plate of the back: a lamp is a fan of light on it. Polished, the whole ring would mirror it as one flat tone.
    metal: new MeshPhysicalMaterial({ color: '#a9b6b8', metalness: 1, roughness: 0.34, anisotropy: 0.8, clearcoat: 0.15, clearcoatRoughness: 0.4 }),
    // Only what the glass mirrors is drawn, on top of the picture. Real refraction would draw the whole scene twice.
    glass: new MeshPhysicalMaterial({ fog: false, color: '#000000', roughness: 0.03, ior: 1.75, transparent: true, blending: AdditiveBlending, depthWrite: false, envMapIntensity: 0.9 }),
  };
}

/** The enamel of a fingerprint. The segments that are on glow in their own colour, like the other pictures do. */
export function reliefMaterial({ glow }) {
  const material = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.12 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glow = glow;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float glow;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * vColor.g * glow * 1.15;');
  };
  material.customProgramCacheKey = () => 'relief';
  return material;
}

/**
 * `widest` is the width of the lettering in pixels: 8192 for a seal that fills the screen. `halo` is the size of the
 * light in the haze behind it, in radii.
 */
export function createModel(shared, { widest = 2048, halo = 0, phase = 0 } = {}) {
  const { renderer } = shared;
  const most = Math.min(widest, renderer.capabilities.maxTextureSize);
  const own = { light: { value: new Color(...NO_LIGHT) }, glow: { value: 0 }, sweep: { value: 0 } };

  const body = new Group();
  const layers = { glass: new Group(), picture: new Group(), ring: new Group(), back: new Group() };
  body.add(...Object.values(layers));

  const metal = lightItself(shared.metal.clone(), own);
  layers.ring.add(new Mesh(shared.ring, metal));
  const teeth = new InstancedMesh(shared.tooth, metal, TEETH);
  teeth.frustumCulled = false; // its size is not known to three.js
  layers.ring.add(teeth);
  const letters = (hash) => lightItself(metalWithLetters(hashLetters(hash, hash ? most : 64), renderer, BRUSHED), own, true);
  const band = new Mesh(shared.band, letters(null));
  band.position.z = HALF_THICKNESS + 0.0015;
  layers.ring.add(band);

  // It has a map of one colour from the start. A map that comes later would need a new shader, and the scene would stop for that time.
  const { plain } = shared;
  const enamel = new MeshPhysicalMaterial({ map: plain, emissiveMap: plain, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.2 });
  const disc = new Mesh(shared.disc, enamel);
  disc.position.z = 0.02;
  layers.picture.add(disc, new Mesh(shared.discBody, metal));

  const lens = new Mesh(shared.lens, shared.glass);
  lens.position.z = 0.075;
  lens.renderOrder = 2;
  layers.glass.add(lens);

  const back = new Mesh(shared.backDisc, engravedBack({ title: '', lines: [] }, 32, renderer, own, shared.grooves));
  back.position.z = -0.12;
  const plate = new Mesh(shared.plate, metal);
  plate.position.z = -0.083;
  layers.back.add(back, plate);

  // Without fog: what is added to the picture would bring the colour of the fog with it, as a visible square.
  const haze = new Sprite(new SpriteMaterial({ fog: false, map: shared.shine, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  haze.visible = halo > 0;
  const flash = new Sprite(new SpriteMaterial({ fog: false, map: shared.shine, ...ONLY_LIGHT, depthWrite: false, depthTest: false, transparent: true, opacity: 0 }));
  flash.visible = false;
  flash.renderOrder = 5;

  const object = new Group();
  object.add(haze, body, flash);

  const now = { spin: 0, apart: 0, scale: 1, turn: 0, tilt: 0, x: 0, y: 0, z: 0, rise: 0, bright: 0 };
  const goal = { ...now };
  let speed = 0; // of a spin by hand
  let isHeld = false;
  let lengths = null;
  let struckAt = null; // when the press came down
  let isBlank = false; // waits for the press
  let searching = null; // { rings, since }
  let hasPicture = false;
  const light = new Color(...NO_LIGHT);
  const helper = new Object3D();

  /** `share` goes from 0 (smooth) to 1 (all teeth out), clockwise from the top. */
  function placeTeeth(share) {
    for (let i = 0; i < TEETH; i++) {
      const progress = clamp((share - (i / TEETH) * (1 - TOOTH_TIME)) / TOOTH_TIME);
      const angle = toothAngle(i);
      helper.position.set(Math.sin(angle) * (RING_OUTSIDE - 0.02), Math.cos(angle) * (RING_OUTSIDE - 0.02), 0);
      helper.rotation.set(0, 0, -angle);
      helper.scale.set(1, lengths && progress ? Math.max(0.0001, (lengths[i] + 0.02) * spring(progress)) : 0.0001, 1);
      helper.updateMatrix();
      teeth.setMatrixAt(i, helper.matrix);
    }
    teeth.instanceMatrix.needsUpdate = true;
    teeth.visible = !!lengths;
  }
  placeTeeth(0);

  const replace = (mesh, material) => {
    const old = mesh.material;
    mesh.material = material;
    old.map.dispose();
    old.bumpMap.dispose();
    old.emissiveMap?.dispose();
    old.dispose();
  };

  const removeRelief = () => layers.picture.children.slice(2).forEach((relief) => {
    relief.geometry.dispose();
    relief.material.dispose();
    relief.removeFromParent();
  });

  return {
    object,
    own,
    now,
    goal,
    get speed() { return speed; },
    /** How bright it shines on other things at the moment. */
    get power() { return own.glow.value * now.scale * now.scale; },

    /** One step. `passed` is the time since the last one in milliseconds, so the movement is as fast on every screen. */
    update(time, passed, { isStill, lookX, lookY, sway }) {
      if (!isHeld && Math.abs(speed) > 0.00001) {
        goal.spin += speed * passed;
        speed *= Math.exp(-passed / 700);
      } else if (!isHeld) {
        speed = 0;
        goal.spin = Math.round(goal.spin / Math.PI) * Math.PI; // it comes to rest on one of its sides
      }
      let moved = 0;
      for (const key of Object.keys(now)) {
        const pace = key === 'spin' ? 220 : key === 'bright' ? 420 : 160;
        const by = (goal[key] - now[key]) * (isStill ? 1 : 1 - Math.exp(-passed / pace));
        now[key] += by;
        moved += Math.abs(by);
      }

      // The press: the blank comes down fast, hits, and shakes for a moment.
      const since = struckAt === null ? STRIKE.end : time - struckAt;
      const isStruck = since < STRIKE.end;
      const fall = isBlank ? 1 : 1 - clamp(since / STRIKE.hit) ** 3;
      const after = Math.max(0, since - STRIKE.hit);
      const shake = isStruck && after ? Math.sin(after / 26) * Math.exp(-after / 150) * 0.11 : 0;

      const moving = isStill ? 0 : 1;
      const wave = time + phase * 1900;
      body.rotation.set(
        now.tilt + lookY * sway.y + Math.sin(wave / 2300) * 0.05 * moving + shake,
        now.turn * (1 - now.rise * 0.7) + now.spin + lookX * sway.x + Math.sin(wave / 3100) * sway.swing * moving + shake * 0.6,
        0,
      );
      const drift = Math.sin(wave / 1900) * sway.drift * moving;
      object.position.set(now.x, now.y + drift, now.z + fall * (struckAt === null && !isBlank ? 0 : 0.6));
      body.scale.setScalar(now.scale * (1 + now.rise * 0.07));
      layers.glass.position.z = now.apart * 1.35;
      layers.picture.position.z = now.apart * 0.62;
      layers.ring.position.z = now.apart * -0.1;
      layers.back.position.z = now.apart * -0.85;
      if (searching && !isStill) searching.rings.forEach((ring, index) => { ring.rotation.z = searchAngle(index, time - searching.since); });

      const isHot = isStruck && after > 0 ? Math.exp(-after / 260) : 0;
      if (isStruck) {
        const share = clamp((since - STRIKE.teeth) / STRIKE.teethTime);
        placeTeeth(share);
        own.sweep.value = share * 1.02;
      }
      if (since >= STRIKE.end && struckAt !== null) {
        struckAt = null;
        placeTeeth(1);
        own.sweep.value = 2;
      }

      const flicker = 1 + Math.sin(wave / 870) * 0.035 * moving;
      // While the press comes down, the light goes out.
      const shown = (since < STRIKE.hit ? 1 - 0.88 * clamp(since / 140) : 1) * now.bright;
      own.glow.value = shown * flicker * (1 + now.rise * 0.5) + isHot * 3;
      enamel.emissiveIntensity = hasPicture ? shown * (0.78 + now.rise * 0.25) + isHot * 2.2 : 0;
      if (haze.visible) {
        haze.scale.setScalar(2 * halo * now.scale);
        // Behind all of the seal, however far it is turned. Otherwise the half that is behind the haze would be tinted by it.
        haze.position.z = -now.scale * (0.35 + 1.5 * Math.abs(Math.sin(body.rotation.y)) + 1.35 * now.apart);
        haze.material.opacity = Math.min(1, shown * 0.62 * (1 + now.rise * 0.6) + isHot * 0.6);
      }
      flash.visible = isHot > 0.02;
      if (flash.visible) {
        flash.position.z = 0.5;
        // Alone in its box, the seal has no room for a larger one: its light would end at the edge of the box.
        flash.scale.setScalar(now.scale * (halo ? 4.4 + after / 90 : Math.min(3.25, 2.8 + after / 90)));
        flash.material.opacity = Math.exp(-after / 110);
      }
      return moved > 0.0002 || isStruck || !!speed;
    },

    hold() { isHeld = true; speed = 0; },
    drag(by, milliseconds) { goal.spin += by; speed = by / Math.max(8, milliseconds); },
    letGo() { isHeld = false; },
    turnOver() { goal.spin += Math.PI; },

    setLight(color) {
      light.setRGB(...color, SRGBColorSpace);
      own.light.value.copy(light);
      haze.material.color.copy(light);
    },
    setPicture(picture, color) {
      const texture = new Texture(squareOf(picture));
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
      texture.needsUpdate = true;
      this.clearPicture();
      Object.assign(enamel, { map: texture, emissiveMap: texture });
      hasPicture = true;
      this.setLight(color ?? lightOfPicture(picture));
      goal.bright = 1;
    },
    clearPicture() {
      if (enamel.map !== plain) enamel.map.dispose();
      Object.assign(enamel, { map: plain, emissiveMap: plain, emissiveIntensity: 0 });
      hasPicture = false;
      if (!searching) goal.bright = 0.35;
      this.setLight(NO_LIGHT);
    },
    /** With `isSearching` the rings turn as if they were looking for their address. */
    setRelief(address, isSearching) {
      removeRelief();
      const material = reliefMaterial(own);
      const shapes = reliefGeometries(address);
      const reliefs = (isSearching ? shapes : [mergeGeometries(shapes)]).map((shape) => new Mesh(shape, material));
      reliefs.forEach((relief) => { relief.position.z = 0.022; });
      layers.picture.add(...reliefs);
      searching = isSearching ? { rings: reliefs, since: performance.now() } : null;
      this.setLight(RELIEF_LIGHT);
      goal.bright = 1;
    },
    /** `how`: "done" shows the finished edge, "strike" brings the press down now, "wait" leaves it blank until strike(). */
    setHash(hash, how = 'done') {
      lengths = toothLengths(hash);
      replace(band, letters(lengths && hash));
      struckAt = null;
      isBlank = !!lengths && how === 'wait';
      if (isBlank) {
        placeTeeth(0);
        own.sweep.value = 0;
      } else if (lengths && how === 'strike') this.strike();
      else {
        placeTeeth(1);
        own.sweep.value = lengths ? 2 : 0;
      }
    },
    /** With `isAtOnce` the edge is complete without the movement. */
    strike(isAtOnce = false) {
      isBlank = false;
      if (isAtOnce) {
        placeTeeth(1);
        own.sweep.value = 2;
        return;
      }
      struckAt = performance.now();
      placeTeeth(0);
      own.sweep.value = 0;
    },
    setBack(text) { replace(back, engravedBack(text, widest > 2048 ? 1024 : 512, renderer, own, shared.grooves)); },

    dispose() {
      removeRelief();
      for (const { material } of [band, back]) {
        material.map.dispose();
        material.bumpMap.dispose();
        material.emissiveMap?.dispose();
        material.dispose();
      }
      if (enamel.map !== plain) enamel.map.dispose();
      [enamel, metal, haze.material, flash.material].forEach((material) => material.dispose());
      teeth.dispose();
      object.removeFromParent();
    },
  };
}
