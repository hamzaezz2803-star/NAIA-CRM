import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export type NaiaRobotMood = "idle" | "listening" | "thinking" | "speaking";

export type NaiaRobot = {
  /** Small jump and smiling eyes. */
  celebrate: () => void;
  dispose: () => void;
  /** Glides the camera towards the robot during a conversation. */
  setClose: (close: boolean) => void;
  setMood: (mood: NaiaRobotMood) => void;
  wave: () => void;
};

const FACE_SIZE = 512;
const WAVE_SECONDS = 2.6;
const CELEBRATE_SECONDS = 1.1;

const CAMERA_FAR = { bodyYaw: -0.42, look: 0.55, y: 1.1, z: 11.6 };
const CAMERA_NEAR = { bodyYaw: -0.1, look: 1.15, y: 1.6, z: 8.4 };
const HEAD_FAR = { pitch: 0.16, roll: 0.22, yaw: -0.6 };
const HEAD_NEAR = { pitch: 0.04, roll: 0, yaw: -0.06 };

const lerp = THREE.MathUtils.lerp;
const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function roundedRect(
  path: THREE.Path,
  width: number,
  height: number,
  radius: number,
) {
  const x = -width / 2;
  const y = -height / 2;
  path.moveTo(x + radius, y);
  path.lineTo(x + width - radius, y);
  path.quadraticCurveTo(x + width, y, x + width, y + radius);
  path.lineTo(x + width, y + height - radius);
  path.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  path.lineTo(x + radius, y + height);
  path.quadraticCurveTo(x, y + height, x, y + height - radius);
  path.lineTo(x, y + radius);
  path.quadraticCurveTo(x, y, x + radius, y);
}

/** Extruded rounded plate, or frame when `inner` is given. */
function plateGeometry(
  outer: [number, number, number],
  depth: number,
  bevel: number,
  inner?: [number, number, number],
) {
  const shape = new THREE.Shape();
  roundedRect(shape, ...outer);
  if (inner) {
    const hole = new THREE.Path();
    roundedRect(hole, ...inner);
    shape.holes.push(hole);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, {
    bevelEnabled: bevel > 0,
    bevelSegments: 4,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 16,
    depth,
  });
  // Map textures to the bounds of the plate rather than to world units.
  const position = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    uv.setXY(
      i,
      position.getX(i) / outer[0] + 0.5,
      position.getY(i) / outer[1] + 0.5,
    );
  }
  return geometry;
}

function createRingTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = FACE_SIZE;
  canvas.height = FACE_SIZE;
  const context = canvas.getContext("2d");
  if (context) {
    const center = FACE_SIZE / 2;
    const gradient = context.createConicGradient(0, center, center);
    [
      "#ff3d8b",
      "#ff5a5f",
      "#ff8a3d",
      "#ffb347",
      "#ff8a3d",
      "#ff5a5f",
      "#ff3d8b",
    ].forEach((color, index, colors) =>
      gradient.addColorStop(index / (colors.length - 1), color),
    );
    context.fillStyle = gradient;
    context.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

type FaceState = {
  blink: number;
  happy: boolean;
  mood: NaiaRobotMood;
  time: number;
};

function drawFace(context: CanvasRenderingContext2D, state: FaceState) {
  const { blink, happy, mood, time } = state;
  context.shadowBlur = 0;
  context.fillStyle = "#000";
  context.fillRect(0, 0, FACE_SIZE, FACE_SIZE);
  context.fillStyle = "#fff";
  context.strokeStyle = "#fff";
  context.shadowColor = "#fff";
  context.shadowBlur = 18;
  context.lineCap = "round";

  const hasLowerFace = mood !== "idle" || happy;
  const eyeY = hasLowerFace ? 218 : 257;
  const lookX = mood === "thinking" ? 22 : 0;
  const lookY = mood === "thinking" ? -20 : 0;
  const grow = mood === "listening" ? 1.16 : 1;

  for (const x of [196, 316]) {
    if (happy) {
      context.lineWidth = 20;
      context.beginPath();
      context.arc(x, eyeY + 16, 32, Math.PI * 1.12, Math.PI * 1.88);
      context.stroke();
      continue;
    }
    context.beginPath();
    context.ellipse(
      x + lookX,
      eyeY + lookY,
      30 * grow,
      Math.max(3, 38 * grow * blink),
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
  }

  if (mood === "speaking") {
    // Syllable-like envelope: two beats of different speeds.
    const open = Math.abs(Math.sin(time * 9.5) * Math.sin(time * 3.7 + 0.6));
    context.beginPath();
    context.ellipse(256, 346, 46 - open * 10, 7 + open * 36, 0, 0, Math.PI * 2);
    context.fill();
  } else if (mood === "listening") {
    for (let i = 0; i < 7; i += 1) {
      const height = 14 + Math.abs(Math.sin(time * 5 + i * 1.3)) * 48;
      context.beginPath();
      context.roundRect(
        256 + (i - 3) * 27 - 7,
        352 - height / 2,
        14,
        height,
        7,
      );
      context.fill();
    }
  } else if (mood === "thinking") {
    for (let i = 0; i < 3; i += 1) {
      const pulse = Math.max(0, Math.sin(time * 5 - i * 0.9));
      context.globalAlpha = 0.3 + pulse * 0.7;
      context.beginPath();
      context.arc(256 + (i - 1) * 48, 352 - pulse * 12, 13, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  } else if (happy) {
    context.lineWidth = 16;
    context.beginPath();
    context.arc(256, 306, 52, Math.PI * 0.18, Math.PI * 0.82);
    context.stroke();
  }
}

/** Throws when WebGL is unavailable; the caller shows a static fallback. */
export function createNaiaRobot(
  canvas: HTMLCanvasElement,
  { reducedMotion }: { reducedMotion: boolean },
): NaiaRobot {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    canvas,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.9;
  room.dispose();
  pmrem.dispose();

  scene.add(new THREE.HemisphereLight("#fff6ee", "#d9d2c8", 0.7));
  const key = new THREE.DirectionalLight("#fff3e6", 1.7);
  key.position.set(-3, 5, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0005;
  key.shadow.camera.left = -3;
  key.shadow.camera.right = 3;
  key.shadow.camera.top = 4;
  key.shadow.camera.bottom = -4;
  scene.add(key);
  const rim = new THREE.DirectionalLight("#fff0e6", 1.2);
  rim.position.set(4, 2, -4);
  scene.add(rim);
  const fill = new THREE.PointLight("#ff9a6a", 2.2, 6);
  fill.position.set(-3.2, 1.2, 0.6);
  scene.add(fill);

  // ── Materials ──
  const shell = new THREE.MeshPhysicalMaterial({
    clearcoat: 0.45,
    clearcoatRoughness: 0.3,
    color: "#eeebe6",
    roughness: 0.38,
  });
  const shellLight = shell.clone();
  shellLight.color.set("#f8f6f2");
  shellLight.roughness = 0.34;
  const joint = new THREE.MeshStandardMaterial({
    color: "#1b1b1f",
    metalness: 0.3,
    roughness: 0.55,
  });
  const deep = new THREE.MeshStandardMaterial({
    color: "#0f0f12",
    roughness: 0.6,
  });
  const pedestalMaterial = new THREE.MeshStandardMaterial({
    color: "#2a2928",
    roughness: 0.9,
  });
  const ringTexture = createRingTexture();
  const ringMaterial = new THREE.MeshPhysicalMaterial({
    clearcoat: 0.35,
    color: "#cfc6c6",
    emissive: "#ffffff",
    emissiveIntensity: 0.22,
    emissiveMap: ringTexture,
    envMapIntensity: 0.3,
    map: ringTexture,
    roughness: 0.5,
  });

  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = FACE_SIZE;
  faceCanvas.height = FACE_SIZE;
  const faceContext = faceCanvas.getContext("2d");
  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  const screenMaterial = new THREE.MeshPhysicalMaterial({
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    color: "#050506",
    emissive: "#ffffff",
    emissiveIntensity: 1.6,
    emissiveMap: faceTexture,
    envMapIntensity: 0.22,
    roughness: 0.2,
  });

  // ── Helpers ──
  const add = (
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number, r: number) =>
    new RoundedBoxGeometry(w, h, d, 5, r);
  const group = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const created = new THREE.Group();
    created.position.set(x, y, z);
    parent.add(created);
    return created;
  };

  // ── Head ──
  const robot = new THREE.Group();
  scene.add(robot);
  const head = group(robot, 0, 0.78);
  const skull = group(head, 0, 0.78);
  add(skull, box(1.5, 1.42, 1.3, 0.2), shell);
  add(skull, box(1.28, 1.14, 0.9, 0.12), deep, 0, 0, -0.3);
  // Deterministic scatter, so the robot looks the same on every visit.
  for (let i = 0; i < 26; i += 1) {
    const u = ((i * 0.618) % 1) - 0.5;
    const v = ((i * 0.377) % 1) - 0.5;
    const geometry = new THREE.BoxGeometry(0.06 + (i % 4) * 0.05, 0.025, 0.03);
    add(skull, geometry, joint, u, v * 0.95, -0.76);
  }
  const ring = add(
    skull,
    plateGeometry([1.5, 1.44, 0.3], 0.1, 0.03, [1.08, 1.02, 0.2]),
    ringMaterial,
    0,
    0,
    0.6,
  );
  add(
    skull,
    plateGeometry([1.1, 1.04, 0.2], 0.05, 0.01, [0.9, 0.84, 0.16]),
    shellLight,
    0,
    0,
    0.62,
  );
  const face = add(
    skull,
    plateGeometry([0.94, 0.88, 0.18], 0.02, 0),
    screenMaterial,
    0,
    0,
    0.64,
  );
  face.castShadow = false;
  for (const side of [-1, 1]) {
    const ear = add(
      skull,
      new THREE.CylinderGeometry(0.22, 0.22, 0.16, 32),
      shellLight,
      side * 0.81,
    );
    ear.rotation.z = Math.PI / 2;
    const cap = add(
      skull,
      new THREE.CylinderGeometry(0.13, 0.13, 0.06, 32),
      joint,
      side * 0.91,
    );
    cap.rotation.z = Math.PI / 2;
  }

  // ── Torso ──
  add(robot, new THREE.CylinderGeometry(0.2, 0.24, 0.26, 28), joint, 0, 0.76);
  const torso = group(robot, 0, 0.12);
  add(torso, box(1.22, 1.12, 0.92, 0.24), shell);
  add(torso, box(1.02, 0.2, 0.8, 0.09), shellLight, 0, 0.5, 0.03);
  const leds = ["#ff8a3d", "#ff5a5f", "#ff3d8b"].map((color, index) => {
    const material = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.6,
    });
    add(
      torso,
      new THREE.SphereGeometry(0.035, 14, 14),
      material,
      (index - 1) * 0.13,
      0.24,
      0.455,
    );
    return material;
  });
  for (const x of [-0.24, 0.24]) {
    add(torso, box(0.09, 0.3, 0.05, 0.02), deep, x, -0.17, 0.45);
    add(
      torso,
      new THREE.TorusGeometry(0.075, 0.02, 8, 20, Math.PI),
      joint,
      x,
      0.0,
      0.455,
    );
  }
  add(robot, box(0.86, 0.24, 0.66, 0.08), joint, 0, -0.52);

  // ── Arms ──
  const arms = [-1, 1].map((side) => {
    const shoulder = group(robot, side * 0.74, 0.44);
    add(shoulder, new THREE.SphereGeometry(0.17, 24, 24), joint);
    add(shoulder, box(0.3, 0.46, 0.32, 0.11), shell, side * 0.05, -0.3);
    const elbow = group(shoulder, side * 0.05, -0.58);
    add(elbow, new THREE.SphereGeometry(0.12, 20, 20), joint);
    add(elbow, box(0.3, 0.4, 0.32, 0.11), shellLight, 0, -0.28);
    add(elbow, box(0.1, 0.2, 0.12, 0.04), shellLight, side * -0.17, -0.3, 0.08);
    return { elbow, shoulder, side };
  });

  // ── Legs and pedestal ──
  for (const x of [-0.28, 0.28]) {
    add(robot, new THREE.SphereGeometry(0.16, 20, 20), joint, x, -0.66);
    add(robot, box(0.42, 0.44, 0.46, 0.12), shell, x, -0.9);
    add(
      robot,
      new THREE.CylinderGeometry(0.13, 0.13, 0.14, 20),
      joint,
      x,
      -1.16,
    );
    add(robot, box(0.46, 0.24, 0.66, 0.1), shellLight, x, -1.3, 0.08);
  }
  const pedestal = add(
    scene,
    box(1.7, 1.6, 1.7, 0.04),
    pedestalMaterial,
    0,
    -2.22,
  );

  // ── State ──
  let mood: NaiaRobotMood = "idle";
  let close = 0;
  let closeTarget = 0;
  let waveUntil = 0;
  let celebrateUntil = 0;
  let nextBlinkAt = 2.5;
  let faceKey = "";
  let frame = 0;
  let elapsed = 0;
  let previous = performance.now();
  const pointer = { x: 0, y: 0 };
  const smooth = { x: 0, y: 0 };
  const pose = {
    elbowL: -0.35,
    elbowR: -0.35,
    pitch: 0,
    roll: 0,
    shoulderL: 0,
    shoulderR: 0,
    swayR: 0,
    yaw: 0,
    zR: 0,
  };

  const onPointerMove = (event: PointerEvent) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  };
  window.addEventListener("pointermove", onPointerMove, { passive: true });

  const resize = () => {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();

  const render = (now: number) => {
    frame = requestAnimationFrame(render);
    if (document.hidden) {
      previous = now;
      return;
    }
    // Cap at about 60 fps: enough for the motion, lighter on laptops.
    if (now - previous < 14) return;
    const delta = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    elapsed += delta;
    const t = elapsed;
    // Frame-rate independent smoothing (the rate is "per frame at 60 fps").
    const ease = (rate: number) => 1 - Math.pow(1 - rate, delta * 60);
    const motion = reducedMotion ? 0 : 1;

    close = lerp(close, closeTarget, reducedMotion ? 1 : ease(0.05));
    smooth.x = lerp(smooth.x, pointer.x * motion, ease(0.06));
    smooth.y = lerp(smooth.y, pointer.y * motion, ease(0.06));

    const waving = t < waveUntil;
    const happy = t < celebrateUntil || (waving && mood === "idle");

    // Target pose for the current mood.
    const target = {
      elbowL: -0.35 + Math.sin(t * 1.4 - 1) * 0.06 * motion,
      elbowR: -0.35 + Math.sin(t * 1.4 + 1) * 0.06 * motion,
      pitch: 0,
      roll: 0,
      shoulderL: Math.sin(t * 1.4 - 1) * 0.05 * motion,
      shoulderR: Math.sin(t * 1.4 + 1) * 0.05 * motion,
      swayR: 0,
      yaw: 0,
      zR: 0,
    };
    if (mood === "listening") {
      target.roll = 0.17;
      target.pitch = 0.07;
    } else if (mood === "thinking") {
      target.pitch = -0.12;
      target.yaw = 0.24;
      target.roll = -0.09;
      // Right hand raised towards the chin.
      target.shoulderR = -0.85;
      target.elbowR = -1.65;
    } else if (mood === "speaking") {
      target.pitch = Math.sin(t * 4.2) * 0.045 * motion;
      target.yaw = Math.sin(t * 1.3) * 0.08 * motion;
      target.shoulderL = -0.42 + Math.sin(t * 2.6) * 0.26 * motion;
      target.shoulderR = -0.42 + Math.sin(t * 2.1 + 1.7) * 0.26 * motion;
      target.elbowL = -1.0 + Math.sin(t * 3.1) * 0.25 * motion;
      target.elbowR = -1.0 + Math.sin(t * 2.7 + 0.8) * 0.25 * motion;
    }
    if (waving) {
      target.shoulderR = 0;
      target.elbowR = 0;
      target.zR = 2.35;
      target.swayR = Math.sin(t * 9) * 0.42 * motion;
    }
    const rate = ease(0.1);
    for (const name of Object.keys(pose) as Array<keyof typeof pose>) {
      pose[name] = lerp(pose[name], target[name], rate);
    }

    const k = easeInOutCubic(THREE.MathUtils.clamp(close, 0, 1));
    const jump =
      t < celebrateUntil
        ? Math.abs(
            Math.sin(((celebrateUntil - t) / CELEBRATE_SECONDS) * Math.PI * 2),
          ) *
          0.14 *
          motion
        : 0;
    robot.position.y = Math.sin(t * 1.4) * 0.02 * motion + jump;
    robot.rotation.y =
      lerp(CAMERA_FAR.bodyYaw, CAMERA_NEAR.bodyYaw, k) + smooth.x * 0.12;
    pedestal.rotation.y = lerp(CAMERA_FAR.bodyYaw, CAMERA_NEAR.bodyYaw, k);

    head.rotation.set(
      lerp(HEAD_FAR.pitch, HEAD_NEAR.pitch, k) +
        smooth.y * 0.18 +
        Math.sin(t * 0.9) * 0.02 * motion +
        pose.pitch,
      lerp(HEAD_FAR.yaw, HEAD_NEAR.yaw, k) + smooth.x * 0.45 + pose.yaw,
      lerp(HEAD_FAR.roll, HEAD_NEAR.roll, k) +
        Math.sin(t * 0.7) * 0.02 * motion +
        pose.roll,
    );

    for (const arm of arms) {
      const isRight = arm.side === 1;
      arm.shoulder.rotation.x = isRight ? pose.shoulderR : pose.shoulderL;
      arm.shoulder.rotation.z = arm.side * 0.16 + (isRight ? pose.zR : 0);
      arm.elbow.rotation.x = isRight ? pose.elbowR : pose.elbowL;
      arm.elbow.rotation.z = isRight ? pose.swayR : 0;
    }

    // Ring and chest LEDs react to the conversation.
    const active = mood !== "idle";
    ringMaterial.emissiveIntensity = lerp(
      ringMaterial.emissiveIntensity,
      active ? 0.3 + Math.sin(t * 5) * 0.1 * motion : 0.22,
      ease(0.1),
    );
    leds.forEach((led, index) => {
      led.emissiveIntensity = active
        ? 0.6 + Math.max(0, Math.sin(t * 6 - index * 1.1)) * 1.6 * motion
        : 0.6;
    });
    ring.scale.setScalar(
      1 + (mood === "listening" ? Math.sin(t * 5) * 0.008 * motion : 0),
    );

    // Blink.
    let blink = 1;
    if (motion && t >= nextBlinkAt) {
      const progress = (t - nextBlinkAt) / 0.18;
      if (progress >= 1) nextBlinkAt = t + 2.5 + Math.random() * 3;
      else blink = 1 - Math.sin(progress * Math.PI) * 0.9;
    }
    // Only redraw (and re-upload) the face when it actually changes.
    const animated = active && motion ? Math.round(t * 30) : 0;
    const key = `${mood}|${happy}|${blink.toFixed(2)}|${animated}`;
    if (faceContext && key !== faceKey) {
      faceKey = key;
      drawFace(faceContext, { blink, happy, mood, time: motion ? t : 0.4 });
      faceTexture.needsUpdate = true;
    }

    const zoomOut = window.innerWidth < 900 ? 1.25 : 1;
    camera.position.set(
      smooth.x * 0.25,
      lerp(CAMERA_FAR.y, CAMERA_NEAR.y, k) - smooth.y * 0.1,
      lerp(CAMERA_FAR.z, CAMERA_NEAR.z, k) * zoomOut,
    );
    camera.lookAt(0, lerp(CAMERA_FAR.look, CAMERA_NEAR.look, k), 0);
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(render);

  return {
    celebrate: () => {
      celebrateUntil = elapsed + CELEBRATE_SECONDS;
    },
    dispose: () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          (object.material as THREE.Material).dispose();
        }
      });
      ringTexture.dispose();
      faceTexture.dispose();
      environment.dispose();
      renderer.dispose();
    },
    setClose: (value) => {
      closeTarget = value ? 1 : 0;
    },
    setMood: (value) => {
      mood = value;
    },
    wave: () => {
      waveUntil = elapsed + WAVE_SECONDS;
    },
  };
}
