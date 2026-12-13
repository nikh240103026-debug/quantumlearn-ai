import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/*
 * A dilution refrigerator "chandelier" as a 3D model, built from code.
 *
 * Units: 1 unit is about 8 cm. y is up, the machine hangs on the y axis.
 * The front of the machine faces +z: every labelled part sits on that side,
 * so labels line up whenever the machine is turned to angle 0.
 *
 * Parts that share a material are merged into one mesh, and repeated small
 * parts (bolts, connectors) are instanced, so the whole machine draws in a
 * couple of dozen calls.
 */

export type Point = { x: number; y: number; z: number };

export type Machine = {
  root: THREE.Group;
  anchors: Record<string, Point>;
  shield: THREE.MeshStandardMaterial;
  chip: THREE.MeshStandardMaterial;
  dispose: () => void;
};

const LEVELS = [
  { y: 12, r: 3.6, t: 0.34 }, // top plate, 300 K
  { y: 8.5, r: 3.45, t: 0.24 }, // 50 K
  { y: 5, r: 3.3, t: 0.24 }, // 4 K
  { y: 1.8, r: 3.1, t: 0.22 }, // still
  { y: -1.2, r: 2.95, t: 0.22 }, // cold plate
  { y: -4.2, r: 2.8, t: 0.28 }, // mixing chamber plate
];
const LIP = 0.14;
const bottomOf = (level: (typeof LEVELS)[number]) => level.y - level.t - LIP;

const PULSE_TUBE = { x: -1.3, z: 1.0 };
const PULSE_ANGLE = Math.atan2(PULSE_TUBE.z, PULSE_TUBE.x);
const CABLE_TOP = 22;
const SHIELD = { top: -7.5, bottom: -11.4, r: 1.05 };
const CHIP_Y = -9.55;
const CHIP_SIZE = 0.78;
const QUBIT_STEP = 0.11;

const DEG = Math.PI / 180;
const Y = new THREE.Vector3(0, 1, 0);

type MaterialKey = "plate" | "gold" | "coax" | "coaxPale" | "copper" | "steel" | "dark" | "hose" | "bolt";

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const radial = (angle: number, radius: number, y: number) =>
  new THREE.Vector3(radius * Math.cos(angle), y, radius * Math.sin(angle));

export function buildMachine(renderer: THREE.WebGLRenderer, scene: THREE.Scene): Machine {
  const rand = random(20261212);
  const root = new THREE.Group();
  const anchors: Record<string, Point> = {};
  const anchor = (key: string, v: THREE.Vector3 | Point) => (anchors[key] = { x: v.x, y: v.y, z: v.z });

  const disposables: { dispose: () => void }[] = [];

  /* ---------------------------------------------------------- materials */
  const metal = (color: string, roughness: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) => {
    const material = new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, ...extra });
    disposables.push(material);
    return material;
  };
  // The hundreds of thin lines, connectors and bolts use a "matcap": a picture
  // of a lit gold ball that every pixel just looks up. It costs far less than
  // full lighting, and at their size it looks the same.
  const matcap = (stops: [number, string][], highlight: string) => {
    const texture = drawMatcap(stops, highlight);
    const material = new THREE.MeshMatcapMaterial({ matcap: texture });
    disposables.push(texture, material);
    return material;
  };
  const goldBall: [number, string][] = [
    [0, "#fff1c4"],
    [0.3, "#f2c56c"],
    [0.62, "#c98a2c"],
    [0.86, "#6a420f"],
    [1, "#2a1804"],
  ];
  const materials: Record<MaterialKey, THREE.Material> = {
    plate: metal("#e3a948", 0.27),
    gold: metal("#eab257", 0.2),
    coax: matcap(goldBall, "#fffbe8"),
    coaxPale: matcap(
      [
        [0, "#fbf6ea"],
        [0.32, "#d9cfba"],
        [0.66, "#9c8f76"],
        [0.88, "#4c4434"],
        [1, "#1f1b14"],
      ],
      "#ffffff",
    ),
    bolt: matcap(
      [
        [0, "#ffffff"],
        [0.35, "#cdd3dd"],
        [0.7, "#7d8594"],
        [1, "#262a31"],
      ],
      "#ffffff",
    ),
    copper: metal("#e48d5c", 0.24),
    steel: metal("#c9cfd9", 0.22),
    dark: metal("#2a2620", 0.5, { metalness: 0.4 }),
    hose: metal("#3b3f47", 0.55, { metalness: 0.6 }),
  };
  const shield = metal("#e6b866", 0.18, { transparent: true });

  /* --------------------------------------------- merged and instanced parts */
  const merged: Record<MaterialKey, THREE.BufferGeometry[]> = {
    plate: [],
    gold: [],
    coax: [],
    coaxPale: [],
    copper: [],
    steel: [],
    dark: [],
    hose: [],
    bolt: [],
  };
  const add = (key: MaterialKey, geometry: THREE.BufferGeometry, matrix?: THREE.Matrix4) => {
    if (matrix) geometry.applyMatrix4(matrix);
    merged[key].push(geometry);
  };

  const instances: { geometry: THREE.BufferGeometry; key: MaterialKey; matrices: THREE.Matrix4[] }[] = [];
  const instanced = (geometry: THREE.BufferGeometry, key: MaterialKey) => {
    const entry = { geometry, key, matrices: [] as THREE.Matrix4[] };
    instances.push(entry);
    return (matrix: THREE.Matrix4) => entry.matrices.push(matrix);
  };

  const at = (x: number, y: number, z: number, scale?: [number, number, number], rotY = 0, rotX = 0, rotZ = 0) => {
    const matrix = new THREE.Matrix4();
    matrix.compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rotX, rotY, rotZ, "YXZ")),
      new THREE.Vector3(...(scale ?? [1, 1, 1])),
    );
    return matrix;
  };

  /** A matrix that stretches a unit cylinder (radius 1, height 1, on y) between two points. */
  const between = (a: THREE.Vector3, b: THREE.Vector3, radius: number) => {
    const direction = new THREE.Vector3().subVectors(b, a);
    const length = direction.length();
    const matrix = new THREE.Matrix4();
    matrix.compose(
      a.clone().add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(Y, direction.normalize()),
      new THREE.Vector3(radius, length, radius),
    );
    return matrix;
  };

  const unitRod = new THREE.CylinderGeometry(1, 1, 1, 7, 1, true);
  const unitRodRound = new THREE.CylinderGeometry(1, 1, 1, 14, 1, false);
  const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false);
  const unitBox = new THREE.BoxGeometry(1, 1, 1);

  const thinLine = instanced(unitRod, "coax");
  const thinPaleLine = instanced(unitRod, "coaxPale");
  const goldRod = instanced(unitRodRound, "gold");
  const connector = instanced(unitCylinder, "coax");
  const steelPart = instanced(unitCylinder, "steel");
  const bolt = instanced(new THREE.CylinderGeometry(1, 1, 1, 6, 1, false), "bolt");
  const goldBox = instanced(unitBox, "gold");
  const darkBox = instanced(unitBox, "dark");

  /** A flexible line through the given points. */
  const tube = (key: MaterialKey, points: THREE.Vector3[], radius: number, step = 0.06, sides = 6) => {
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    const segments = Math.max(8, Math.ceil(curve.getLength() / step));
    add(key, new THREE.TubeGeometry(curve, segments, radius, sides, false));
  };

  /** A coil of tube around a vertical axis. */
  const helix = (
    key: MaterialKey,
    centre: THREE.Vector3,
    coilRadius: number,
    yTop: number,
    yBottom: number,
    pitch: number,
    radius: number,
  ) => {
    const turns = (yTop - yBottom) / pitch;
    const steps = Math.ceil(turns * 14);
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = f * turns * Math.PI * 2;
      points.push(new THREE.Vector3(centre.x + coilRadius * Math.cos(a), yTop - f * (yTop - yBottom), centre.z + coilRadius * Math.sin(a)));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    add(key, new THREE.TubeGeometry(curve, Math.ceil(steps * 1.4), radius, 5, false));
  };

  /* --------------------------------------------------------------- plates */
  LEVELS.forEach((level, index) => {
    const { y, r, t } = level;
    add("plate", new THREE.CylinderGeometry(r, r, t, 160, 1), at(0, y - t / 2, 0));
    add("plate", new THREE.CylinderGeometry(r - 0.16, r - 0.2, LIP, 128, 1), at(0, y - t - LIP / 2, 0));
    add("plate", new THREE.TorusGeometry(r - 0.02, 0.035, 8, 180), at(0, y - 0.005, 0, undefined, 0, Math.PI / 2));
    add("plate", new THREE.TorusGeometry(r * 0.56, 0.03, 8, 120), at(0, y + 0.005, 0, undefined, 0, Math.PI / 2));
    add("plate", new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.05, 64), at(0, y + 0.02, 0));
    add("plate", new THREE.TorusGeometry(r * 0.56, 0.03, 8, 120), at(0, y - t - LIP - 0.005, 0, undefined, 0, Math.PI / 2));

    // Bolts on the top and round the lip
    const count = Math.round(r * 15);
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count) * Math.PI * 2;
      const p = radial(a, r * 0.93, y + 0.02);
      bolt(at(p.x, p.y, p.z, [0.055, 0.05, 0.055]));
      const q = radial(a, r - 0.24, y - t - LIP + 0.01);
      bolt(at(q.x, q.y - 0.03, q.z, [0.05, 0.05, 0.05]));
    }
    const inner = Math.round(r * 7);
    for (let i = 0; i < inner; i++) {
      const p = radial(((i + 0.25) / inner) * Math.PI * 2, r * 0.5, y + 0.02);
      bolt(at(p.x, p.y, p.z, [0.045, 0.05, 0.045]));
    }
    anchor(`plate${index}`, radial((index % 2 === 0 ? 160 : 152) * DEG, r, y - t / 2));
  });

  /* -------------------------------------------------- what hangs between plates */
  type Line = { theta: number; rho: number; loopY: number; loopR: number; dir: 1 | -1 };
  const ringLines: Line[][] = [];

  for (let gap = 0; gap < 5; gap++) {
    const upper = LEVELS[gap];
    const lower = LEVELS[gap + 1];
    const yTop = bottomOf(upper);
    const yBot = lower.y;
    const height = yTop - yBot;
    const nearPulseTube = (theta: number) =>
      gap <= 1 && Math.abs(Math.atan2(Math.sin(theta - PULSE_ANGLE), Math.cos(theta - PULSE_ANGLE))) < 22 * DEG;

    // Support posts with collars
    for (let k = 0; k < 6; k++) {
      const a = (30 + 60 * k) * DEG;
      const top = radial(a, lower.r * 0.93, yTop);
      const bottom = radial(a, lower.r * 0.93, yBot);
      goldRod(between(top, bottom, 0.085));
      connector(at(top.x, yTop - 0.12, top.z, [0.15, 0.24, 0.15]));
      connector(at(bottom.x, yBot + 0.12, bottom.z, [0.15, 0.24, 0.15]));
    }

    // Three rings of coax: two with stress-relief loops, one straight
    const rings = [
      { rho: lower.r * 0.8, count: 46, loops: true, key: "coax" as const, band: 0.5, loopR: [0.17, 0.25] },
      { rho: lower.r * 0.64, count: 32, loops: true, key: "coaxPale" as const, band: 0.36, loopR: [0.13, 0.18] },
      { rho: lower.r * 0.43, count: 20, loops: false, key: "coax" as const, band: 0, loopR: [0, 0] },
    ];
    const lines: Line[] = [];
    rings.forEach((ring, ringIndex) => {
      for (let i = 0; i < ring.count; i++) {
        const theta = ((i + (ringIndex % 2) * 0.5) / ring.count) * Math.PI * 2 + (rand() - 0.5) * 0.04;
        if (ringIndex > 0 && nearPulseTube(theta)) continue;
        const rho = ring.rho;
        const top = radial(theta, rho, yTop);
        const bottom = radial(theta, rho, yBot);

        // Connectors where the line leaves the plate above and enters the one below
        connector(at(top.x, yTop - 0.07, top.z, [0.05, 0.14, 0.05]));
        connector(at(bottom.x, yBot + 0.07, bottom.z, [0.05, 0.14, 0.05]));
        // Attenuators sit on the control lines just above the plate
        if (ringIndex === 0 && (gap === 1 || gap === 2 || gap === 4)) {
          connector(at(bottom.x, yBot + 0.3, bottom.z, [0.068, 0.32, 0.068]));
        }

        if (!ring.loops) {
          (ringIndex % 2 ? thinPaleLine : thinLine)(between(top, bottom, 0.026));
          continue;
        }

        const loopY = yBot + height * (ring.band + (rand() - 0.5) * 0.16 + (i % 2) * 0.05);
        const loopR = ring.loopR[0] + rand() * (ring.loopR[1] - ring.loopR[0]);
        const dir: 1 | -1 = rand() < 0.5 ? 1 : -1;
        const line = { theta, rho, loopY, loopR, dir };
        if (ringIndex === 0) lines.push(line);

        const outward = new THREE.Vector3(Math.cos(theta), 0, Math.sin(theta));
        const along = new THREE.Vector3(-Math.sin(theta), 0, Math.cos(theta)).multiplyScalar(dir);
        // Straight runs are cheap instanced rods; only the loop itself is a bent tube.
        const rod = ring.key === "coax" ? thinLine : thinPaleLine;
        rod(between(top, radial(theta, rho, loopY + 0.3), 0.026));
        rod(between(radial(theta, rho, loopY - 0.45), bottom, 0.026));
        const points: THREE.Vector3[] = [radial(theta, rho, loopY + 0.3), radial(theta, rho, loopY + 0.12)];
        const start = radial(theta, rho, loopY);
        const centre = start.clone().addScaledVector(along, loopR);
        for (let s = 0; s <= 26; s++) {
          const phi = (s / 26) * Math.PI * 2;
          points.push(
            centre
              .clone()
              .addScaledVector(along, -loopR * Math.cos(phi))
              .addScaledVector(Y, -loopR * Math.sin(phi))
              .addScaledVector(outward, 0.065 * (s / 26)),
          );
        }
        points.push(radial(theta, rho, loopY - 0.24).addScaledVector(outward, 0.03), radial(theta, rho, loopY - 0.45));
        tube(ring.key, points, 0.026, 0.075, 5);
      }
    });
    ringLines.push(lines);

    // Dark support struts in the dilution unit
    if (gap === 3 || gap === 4) {
      for (const base of [28, 148, 268]) {
        const a = radial(base * DEG, 1.62, yTop - 0.05);
        const b = radial((base + 38) * DEG, 1.62, yBot + 0.05);
        const direction = new THREE.Vector3().subVectors(b, a);
        const matrix = new THREE.Matrix4().compose(
          a.clone().add(b).multiplyScalar(0.5),
          new THREE.Quaternion().setFromUnitVectors(Y, direction.clone().normalize()),
          new THREE.Vector3(0.13, direction.length(), 0.06),
        );
        darkBox(matrix);
        connector(at(a.x, a.y - 0.06, a.z, [0.11, 0.12, 0.11]));
        connector(at(b.x, b.y + 0.06, b.z, [0.11, 0.12, 0.11]));
        if (gap === 3 && base === 28) anchor("strut", a.clone().add(b).multiplyScalar(0.5));
      }
    }
  }

  const nearestLine = (gap: number, angle: number) =>
    ringLines[gap].reduce((best, line) =>
      Math.abs(line.theta - angle) < Math.abs(best.theta - angle) ? line : best,
    );
  {
    const line = nearestLine(1, 78 * DEG);
    const along = new THREE.Vector3(-Math.sin(line.theta), 0, Math.cos(line.theta)).multiplyScalar(line.dir);
    anchor("coax", radial(line.theta, line.rho, line.loopY).addScaledVector(along, line.loopR).addScaledVector(Y, -line.loopR));
    const atten = nearestLine(1, 38 * DEG);
    anchor("atten", radial(atten.theta, atten.rho, LEVELS[2].y + 0.3));
  }

  /* ------------------------------------------------------------- the cooler */
  // Still pumping line, from above the top plate down to the still plate.
  add("steel", new THREE.CylinderGeometry(0.38, 0.38, CABLE_TOP - LEVELS[3].y, 40, 1, true), at(0, (CABLE_TOP + LEVELS[3].y) / 2, 0));
  for (const y of [13.2, 16.2]) {
    add("steel", new THREE.TorusGeometry(0.44, 0.07, 10, 40), at(0, y, 0, undefined, 0, Math.PI / 2));
    add("steel", new THREE.CylinderGeometry(0.47, 0.47, 0.1, 40), at(0, y, 0));
  }
  [1, 2].forEach((index) => {
    const level = LEVELS[index];
    add("gold", new THREE.CylinderGeometry(0.6, 0.6, 0.14, 48), at(0, level.y + 0.07, 0));
  });
  anchor("pumpline", new THREE.Vector3(0.2, 15, 0.33));

  // Pulse tube: head above the top plate, first stage to 50 K, second to 4 K.
  {
    const { x, z } = PULSE_TUBE;
    add("steel", new THREE.CylinderGeometry(0.6, 0.6, 0.14, 48), at(x, LEVELS[0].y + 0.07, z));
    add("hose", new THREE.CylinderGeometry(0.44, 0.44, 1.4, 40), at(x, LEVELS[0].y + 0.84, z));
    for (let k = 0; k < 6; k++) add("steel", new THREE.TorusGeometry(0.445, 0.025, 6, 40), at(x, 12.35 + k * 0.18, z, undefined, 0, Math.PI / 2));
    add("steel", new THREE.CylinderGeometry(0.32, 0.4, 0.36, 40), at(x, 13.72, z));
    goldBox(at(x - 0.5, 13.1, z + 0.1, [0.3, 0.5, 0.34]));
    for (const [dx, endX, endZ] of [[-0.12, -3.1, 0.2], [0.14, -2.2, -0.6]] as const) {
      tube(
        "hose",
        [
          new THREE.Vector3(x + dx, 13.85, z),
          new THREE.Vector3(x + dx, 15, z),
          new THREE.Vector3((x + endX) / 2, 17.5, (z + endZ) / 2),
          new THREE.Vector3(endX, CABLE_TOP, endZ),
        ],
        0.13,
        0.12,
        10,
      );
    }
    anchor("pulsetube", new THREE.Vector3(x, 12.85, z + 0.44));

    const top = bottomOf(LEVELS[0]);
    add("steel", new THREE.CylinderGeometry(0.27, 0.27, top - LEVELS[1].y, 32), at(x, (top + LEVELS[1].y) / 2, z));
    add("steel", new THREE.CylinderGeometry(0.1, 0.1, top - LEVELS[1].y, 16), at(x + 0.42, (top + LEVELS[1].y) / 2, z + 0.12));
    add("copper", new THREE.CylinderGeometry(0.55, 0.55, 0.22, 40), at(x, LEVELS[1].y + 0.11, z));
    const second = bottomOf(LEVELS[1]);
    add("steel", new THREE.CylinderGeometry(0.17, 0.17, second - LEVELS[2].y, 28), at(x, (second + LEVELS[2].y) / 2, z));
    add("steel", new THREE.CylinderGeometry(0.07, 0.07, second - LEVELS[2].y, 12), at(x + 0.3, (second + LEVELS[2].y) / 2, z + 0.1));
    add("copper", new THREE.CylinderGeometry(0.4, 0.4, 0.2, 36), at(x, LEVELS[2].y + 0.1, z));
  }

  // Still, coiled heat exchanger, step heat exchangers and the mixing chamber.
  {
    const still = bottomOf(LEVELS[3]);
    add("copper", new THREE.CylinderGeometry(0.58, 0.58, 0.62, 48), at(0, still - 0.31, 0));
    add("copper", new THREE.TorusGeometry(0.585, 0.03, 6, 48), at(0, still - 0.2, 0, undefined, 0, Math.PI / 2));
    add("copper", new THREE.TorusGeometry(0.585, 0.03, 6, 48), at(0, still - 0.45, 0, undefined, 0, Math.PI / 2));
    anchor("still", new THREE.Vector3(0.12, still - 0.32, 0.57));

    helix("copper", new THREE.Vector3(0, 0, 0), 0.34, still - 0.66, LEVELS[4].y + 0.06, 0.085, 0.045);
    add("copper", new THREE.CylinderGeometry(0.06, 0.06, still - 0.66 - LEVELS[4].y, 10), at(-0.12, (still - 0.66 + LEVELS[4].y) / 2, 0));
    add("copper", new THREE.CylinderGeometry(0.06, 0.06, still - 0.66 - LEVELS[4].y, 10), at(0.12, (still - 0.66 + LEVELS[4].y) / 2, 0));
    anchor("hx", new THREE.Vector3(0.05, -0.15, 0.38));

    const cold = bottomOf(LEVELS[4]);
    add("copper", new THREE.CylinderGeometry(0.06, 0.06, cold - LEVELS[5].y, 10), at(-0.1, (cold + LEVELS[5].y) / 2, 0));
    add("copper", new THREE.CylinderGeometry(0.06, 0.06, cold - LEVELS[5].y, 10), at(0.1, (cold + LEVELS[5].y) / 2, 0));
    for (let k = 0; k < 5; k++) {
      const y = cold - 0.35 - k * 0.42;
      add("steel", new THREE.CylinderGeometry(0.42, 0.42, 0.26, 40), at(0, y, 0));
      add("steel", new THREE.TorusGeometry(0.42, 0.025, 6, 40), at(0, y + 0.13, 0, undefined, 0, Math.PI / 2));
    }

    const mxc = LEVELS[5].y;
    add("copper", new THREE.CylinderGeometry(0.62, 0.62, 0.72, 56), at(0, mxc + 0.36, 0));
    add("copper", new THREE.CylinderGeometry(0.68, 0.68, 0.08, 56), at(0, mxc + 0.74, 0));
    for (let k = 0; k < 8; k++) {
      const p = radial((k / 8) * Math.PI * 2 + 0.2, 0.62, mxc + 0.74);
      bolt(at(p.x, p.y + 0.04, p.z, [0.04, 0.04, 0.04]));
    }
    anchor("mxc", new THREE.Vector3(0.18, mxc + 0.38, 0.6));
  }

  /* ---------------------------------------------------- above the top plate */
  {
    const top = LEVELS[0].y;
    const boxAngles = [20, 65, 200, 245, 290, 335];
    boxAngles.forEach((degrees) => {
      const a = degrees * DEG;
      const c = radial(a, 2.75, top + 0.17);
      const rotY = Math.PI / 2 - a;
      add("steel", new THREE.BoxGeometry(0.66, 0.34, 0.36), at(c.x, c.y, c.z, undefined, rotY));
      const tangent = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const outward = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 5; col++) {
          const p = c
            .clone()
            .addScaledVector(tangent, (col - 2) * 0.12)
            .addScaledVector(outward, (row - 0.5) * 0.14);
          connector(at(p.x, top + 0.39, p.z, [0.04, 0.1, 0.04]));
          (row ? thinPaleLine : thinLine)(
            between(new THREE.Vector3(p.x, top + 0.42, p.z), new THREE.Vector3(p.x * 0.82, CABLE_TOP, p.z * 0.82), 0.024),
          );
        }
      }
      if (degrees === 20) anchor("connectors", c.clone().addScaledVector(outward, 0.18));
      if (degrees === 65) anchor("cables", new THREE.Vector3(c.x * 0.92, 14.7, c.z * 0.92));
    });

    // Spare ports at the back
    for (const [degrees, radius, height] of [[250, 1.6, 0.5], [300, 1.9, 0.4], [345, 1.5, 0.6]] as const) {
      const p = radial(degrees * DEG, radius, top);
      add("steel", new THREE.CylinderGeometry(0.16, 0.16, height, 24), at(p.x, top + height / 2, p.z));
      add("steel", new THREE.CylinderGeometry(0.24, 0.24, 0.07, 24), at(p.x, top + height, p.z));
    }
  }

  /* ------------------------------------------- under the mixing chamber plate */
  {
    const plate = bottomOf(LEVELS[5]);
    const boxBottom = -6.9;

    // Blocks of isolators, amplifiers and filters
    const blocks = [
      { degrees: 90, key: "isolators" },
      { degrees: 18, key: "amps" },
      { degrees: 162, key: "filters" },
      { degrees: 234, key: "" },
      { degrees: 306, key: "" },
    ];
    blocks.forEach(({ degrees, key }) => {
      const a = degrees * DEG;
      const rotY = Math.PI / 2 - a;
      const c = radial(a, 1.85, 0);
      const outward = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      const tangent = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const slabs = key === "amps" ? 3 : 5;
      const slabHeight = (plate - boxBottom - 0.18) / slabs;
      goldBox(at(c.x, plate - 0.06, c.z, [1.0, 0.12, 0.56], rotY));
      for (let s = 0; s < slabs; s++) {
        const y = plate - 0.12 - slabHeight * (s + 0.5);
        goldBox(at(c.x, y, c.z, [0.96, slabHeight - 0.035, 0.5], rotY));
        for (const side of [-0.3, 0.3]) {
          const p = c.clone().addScaledVector(outward, 0.27).addScaledVector(tangent, side);
          connector(at(p.x, y, p.z, [0.045, 0.12, 0.045], rotY, Math.PI / 2));
        }
      }
      if (key) anchor(key, c.clone().addScaledVector(outward, 0.25).setY(-5.55));

      // Lines from the bottom of the block down into the shield lid
      for (const side of [-0.32, -0.11, 0.11, 0.32]) {
        const start = c.clone().addScaledVector(tangent, side).setY(boxBottom);
        const end = new THREE.Vector3(Math.cos(a) * 0.5 + tangent.x * side * 0.6, SHIELD.top, Math.sin(a) * 0.5 + tangent.z * side * 0.6);
        tube(
          "coax",
          [start, start.clone().setY(boxBottom - 0.25), start.clone().lerp(end, 0.6).setY(SHIELD.top + 0.25), end],
          0.024,
          0.05,
          5,
        );
      }
    });

    // Bellows-like thermal links between the blocks
    for (const degrees of [54, 126, 198, 270, 342]) {
      const c = radial(degrees * DEG, 1.95, 0);
      helix("coax", c, 0.2, plate - 0.1, boxBottom + 0.15, 0.075, 0.03);
      add("gold", new THREE.CylinderGeometry(0.08, 0.08, plate - boxBottom, 12), at(c.x, (plate + boxBottom) / 2, c.z));
      add("gold", new THREE.CylinderGeometry(0.25, 0.25, 0.08, 24), at(c.x, plate - 0.06, c.z));
      add("gold", new THREE.CylinderGeometry(0.25, 0.25, 0.08, 24), at(c.x, boxBottom + 0.1, c.z));
    }

    // Coiled flexible coax round the outside
    for (let k = 0; k < 10; k++) {
      const degrees = 10 + 36 * k;
      const c = radial(degrees * DEG, 2.45, 0);
      helix(k % 2 ? "coax" : "coaxPale", c, 0.1, plate - 0.05, -7.6, 0.19, 0.024);
      connector(at(c.x, -7.68, c.z, [0.06, 0.16, 0.06]));
      if (degrees === 118) anchor("flex", new THREE.Vector3(c.x, -6.2, c.z + 0.1));
    }

    // Cold finger, from the plate down to the chip
    add("copper", new THREE.CylinderGeometry(0.36, 0.36, 0.12, 40), at(0, plate - 0.06, 0));
    add("copper", new THREE.CylinderGeometry(0.17, 0.17, plate - (CHIP_Y + 0.58), 28), at(0, (plate + CHIP_Y + 0.58) / 2, 0));
    anchor("finger", new THREE.Vector3(0.05, -8.35, 0.17));
  }

  /* ---------------------------------------------- shield, package and chip */
  const shieldGeometry = mergeGeometries([
    new THREE.CylinderGeometry(SHIELD.r, SHIELD.r, SHIELD.top - SHIELD.bottom, 72, 1, false).applyMatrix4(
      at(0, (SHIELD.top + SHIELD.bottom) / 2, 0),
    ),
    new THREE.TorusGeometry(SHIELD.r + 0.02, 0.05, 8, 72).applyMatrix4(at(0, SHIELD.top - 0.05, 0, undefined, 0, Math.PI / 2)),
    new THREE.TorusGeometry(SHIELD.r + 0.02, 0.05, 8, 72).applyMatrix4(at(0, SHIELD.bottom + 0.06, 0, undefined, 0, Math.PI / 2)),
  ])!;
  disposables.push(shieldGeometry);
  const shieldMesh = new THREE.Mesh(shieldGeometry, shield);
  shieldMesh.renderOrder = 2;
  root.add(shieldMesh);
  anchor("shield", radial(22 * DEG, SHIELD.r, -10.35));

  // Lines inside the shield, from the lid to the top of the package
  for (let k = 0; k < 8; k++) {
    const sx = -0.42 + k * 0.12;
    tube(
      k < 3 ? "coax" : "coaxPale",
      [
        new THREE.Vector3(sx * 1.2, SHIELD.top - 0.05, -0.1),
        new THREE.Vector3(sx * 1.15, SHIELD.top - 0.5, -0.05),
        new THREE.Vector3(sx, CHIP_Y + 0.75, 0),
        new THREE.Vector3(sx, CHIP_Y + 0.6, 0),
      ],
      0.02,
      0.04,
      5,
    );
  }
  add("copper", new THREE.BoxGeometry(1.2, 1.2, 0.18), at(0, CHIP_Y, -0.01));
  add("copper", new THREE.BoxGeometry(1.36, 1.7, 0.05), at(0, CHIP_Y + 0.05, -0.14));
  for (const sx of [-0.5, 0.5]) {
    for (const sy of [-0.5, 0.5]) {
      steelPart(at(sx, CHIP_Y + sy, 0.09, [0.045, 0.03, 0.045], 0, Math.PI / 2));
    }
  }
  anchor("package", new THREE.Vector3(-0.5, CHIP_Y - 0.3, 0.09));

  const chipTexture = drawChip();
  disposables.push(chipTexture);
  const chip = new THREE.MeshStandardMaterial({
    map: chipTexture,
    emissiveMap: chipTexture,
    emissive: new THREE.Color("#ffffff"),
    emissiveIntensity: 1,
    metalness: 0.3,
    roughness: 0.35,
  });
  disposables.push(chip);
  const chipGeometry = new THREE.PlaneGeometry(CHIP_SIZE, CHIP_SIZE);
  disposables.push(chipGeometry);
  const chipMesh = new THREE.Mesh(chipGeometry, chip);
  chipMesh.position.set(0, CHIP_Y, 0.082);
  root.add(chipMesh);
  anchor("chip", new THREE.Vector3(0.3, CHIP_Y + 0.3, 0.083));
  anchor("qubit", new THREE.Vector3(-QUBIT_STEP, CHIP_Y - QUBIT_STEP, 0.083));
  anchor("coupler", new THREE.Vector3(QUBIT_STEP * 1.5, CHIP_Y - QUBIT_STEP * 2, 0.083));

  /* ------------------------------------------------------------- assemble */
  // Parts are grouped by height as well as material, so the camera skips
  // every band that is off the screen: close up, only about a quarter is drawn.
  const band = (y: number) => Math.max(0, Math.min(9, Math.floor((y + 12.5) / 3.6)));
  const box = new THREE.Box3();
  const centre = new THREE.Vector3();
  (Object.keys(merged) as MaterialKey[]).forEach((key) => {
    const groups = new Map<number, THREE.BufferGeometry[]>();
    merged[key].forEach((part) => {
      part.computeBoundingBox();
      box.copy(part.boundingBox!).getCenter(centre);
      const index = band(centre.y);
      groups.set(index, [...(groups.get(index) ?? []), part]);
    });
    groups.forEach((parts) => {
      const geometry = mergeGeometries(parts);
      parts.forEach((part) => part.dispose());
      if (!geometry) return;
      disposables.push(geometry);
      root.add(new THREE.Mesh(geometry, materials[key]));
    });
  });
  instances.forEach(({ geometry, key, matrices }) => {
    const groups = new Map<number, THREE.Matrix4[]>();
    matrices.forEach((matrix) => {
      const index = band(matrix.elements[13]);
      groups.set(index, [...(groups.get(index) ?? []), matrix]);
    });
    groups.forEach((list) => {
      const mesh = new THREE.InstancedMesh(geometry, materials[key], list.length);
      list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      root.add(mesh);
      disposables.push(mesh);
    });
  });
  [unitRod, unitRodRound, unitCylinder, unitBox].forEach((g) => disposables.push(g));

  /* --------------------------------------------------------------- lights */
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
  pmrem.dispose();
  disposables.push(environment);
  scene.environment = environment;
  scene.environmentIntensity = 0.6;

  const lights = new THREE.Group();
  lights.add(new THREE.HemisphereLight("#ffd79a", "#1a1208", 1.1));
  const key = new THREE.DirectionalLight("#ffe7c2", 3);
  key.position.set(7, 9, 12);
  const fill = new THREE.DirectionalLight("#86a8ff", 0.9);
  fill.position.set(-12, 0, 5);
  const rim = new THREE.DirectionalLight("#ffbe6a", 2.2);
  rim.position.set(2, 6, -12);
  lights.add(key, fill, rim);
  const chipLight = new THREE.PointLight("#59e4ff", 1.6, 2.2, 2);
  chipLight.position.set(0, CHIP_Y, 0.5);
  root.add(chipLight);
  scene.add(lights);
  scene.add(root);

  return {
    root,
    anchors,
    shield,
    chip,
    dispose: () => {
      scene.remove(root, lights);
      disposables.forEach((item) => item.dispose());
    },
  };
}

/** A lit ball, for matcap materials: bright near the light, dark at the rim. */
function drawMatcap(stops: [number, string][], highlight: string) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.fillStyle = stops[stops.length - 1][1];
  g.fillRect(0, 0, size, size);
  const body = g.createRadialGradient(size * 0.4, size * 0.34, 0, size * 0.5, size * 0.5, size * 0.5);
  stops.forEach(([at, color]) => body.addColorStop(at, color));
  g.fillStyle = body;
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  g.fill();
  // A warm bounce light low on the right, and a sharp highlight up on the left.
  const bounce = g.createRadialGradient(size * 0.78, size * 0.8, 0, size * 0.78, size * 0.8, size * 0.32);
  bounce.addColorStop(0, "rgba(255,190,90,0.55)");
  bounce.addColorStop(1, "rgba(255,190,90,0)");
  g.fillStyle = bounce;
  g.fillRect(0, 0, size, size);
  const spot = g.createRadialGradient(size * 0.36, size * 0.3, 0, size * 0.36, size * 0.3, size * 0.16);
  spot.addColorStop(0, highlight);
  spot.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = spot;
  g.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The qubit chip, drawn on a canvas: silicon, wiring, couplers and 25 cross-shaped qubits. */
function drawChip() {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  const px = size / CHIP_SIZE; // pixels per unit
  const centre = size / 2;
  const step = QUBIT_STEP * px;

  const background = g.createLinearGradient(0, 0, size, size);
  background.addColorStop(0, "#0a1733");
  background.addColorStop(0.5, "#14356f");
  background.addColorStop(1, "#08122a");
  g.fillStyle = background;
  g.fillRect(0, 0, size, size);

  g.strokeStyle = "rgba(140,180,255,0.10)";
  g.lineWidth = 1;
  for (let i = 0; i <= size; i += 16) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, size);
    g.moveTo(0, i);
    g.lineTo(size, i);
    g.stroke();
  }

  // Bond pads round the edge, with lines running in to the qubits
  g.fillStyle = "#f2d68a";
  const pads = 15;
  for (let k = 0; k < pads; k++) {
    const p = 90 + (k * (size - 180)) / (pads - 1);
    g.fillRect(p - 11, 14, 22, 30);
    g.fillRect(p - 11, size - 44, 22, 30);
    g.fillRect(14, p - 11, 30, 22);
    g.fillRect(size - 44, p - 11, 30, 22);
  }
  g.strokeStyle = "rgba(150,190,255,0.55)";
  g.lineWidth = 3;
  for (let k = 0; k < pads; k++) {
    const p = 90 + (k * (size - 180)) / (pads - 1);
    const target = centre + (Math.round((k / (pads - 1)) * 4) - 2) * step;
    g.beginPath();
    g.moveTo(44, p);
    g.lineTo(110, p);
    g.lineTo(150, target + 26);
    g.lineTo(centre - 2 * step - 30, target + 26);
    g.moveTo(size - 44, p);
    g.lineTo(size - 110, p);
    g.lineTo(size - 150, target - 26);
    g.lineTo(centre + 2 * step + 30, target - 26);
    g.moveTo(p, size - 44);
    g.lineTo(p, size - 110);
    g.lineTo(target - 26, size - 150);
    g.lineTo(target - 26, centre + 2 * step + 30);
    g.stroke();
  }

  // Readout line and resonators along the top
  g.strokeStyle = "rgba(180,210,255,0.85)";
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(90, 110);
  g.lineTo(size - 90, 110);
  g.stroke();
  g.lineWidth = 3;
  for (let c = -2; c <= 2; c++) {
    const x = centre + c * step;
    g.beginPath();
    g.moveTo(x, 110);
    for (let m = 0; m < 6; m++) {
      const y = 122 + m * 10;
      g.lineTo(x + (m % 2 ? -22 : 22), y);
      g.lineTo(x + (m % 2 ? -22 : 22), y + 10);
    }
    g.lineTo(x, centre - 2 * step - 40);
    g.stroke();
  }

  // Couplers
  g.strokeStyle = "rgba(88,220,255,0.65)";
  g.lineWidth = 5;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.moveTo(centre - 2 * step, centre + i * step);
    g.lineTo(centre + 2 * step, centre + i * step);
    g.moveTo(centre + i * step, centre - 2 * step);
    g.lineTo(centre + i * step, centre + 2 * step);
    g.stroke();
  }
  g.fillStyle = "#c2abff";
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j < 2; j++) {
      const m = (j + 0.5) * step;
      g.fillRect(centre + m - 9, centre + i * step - 9, 18, 18);
      g.fillRect(centre + i * step - 9, centre + m - 9, 18, 18);
    }
  }

  // Qubits
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const x = centre + i * step;
      const y = centre + j * step;
      const glow = g.createRadialGradient(x, y, 0, x, y, 46);
      glow.addColorStop(0, "rgba(140,245,255,0.95)");
      glow.addColorStop(1, "rgba(140,245,255,0)");
      g.fillStyle = glow;
      g.fillRect(x - 46, y - 46, 92, 92);
      g.strokeStyle = "#0b1836";
      g.lineWidth = 20;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(x - 24, y);
      g.lineTo(x + 24, y);
      g.moveTo(x, y - 24);
      g.lineTo(x, y + 24);
      g.stroke();
      g.strokeStyle = "#e4fdff";
      g.lineWidth = 11;
      g.stroke();
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
