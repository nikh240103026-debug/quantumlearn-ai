/*
 * The quantum computer tour: the stages the camera stops at, and what each
 * label says. Heights are in the 3D model's units (see machine3d.ts): the
 * top plate is at y = 12, the qubit chip at y = -9.55.
 */

export type Stage = {
  name: string;
  temperature: string;
  about: string;
  /** Where the camera looks (y), how much height it shows (h), and how wide the parts there are (w). */
  view: { y: number; h: number; w: number };
  /** Top and bottom of the stage, for the brackets in the closing view. */
  range: [number, number];
};

export const STAGES: Stage[] = [
  {
    name: "Room temperature",
    temperature: "300 K",
    about: "Where the cables, the pumps and the cooler enter the machine.",
    view: { y: 13.7, h: 6.6, w: 7.4 },
    range: [18, 11.6],
  },
  {
    name: "Pulse tube stages",
    temperature: "50 K to 4 K",
    about: "A mechanical cooler takes away most of the heat.",
    view: { y: 6.85, h: 6.6, w: 7.2 },
    range: [11.4, 4.6],
  },
  {
    name: "Dilution unit",
    temperature: "0.8 K to 0.1 K",
    about: "A mixture of helium-3 and helium-4 cools far below 1 kelvin.",
    view: { y: 0.35, h: 6.6, w: 6.8 },
    range: [4.4, -1.6],
  },
  {
    name: "Mixing chamber",
    temperature: "15 mK",
    about: "The coldest plate. Signals are filtered and amplified here.",
    view: { y: -5.45, h: 6.6, w: 6.4 },
    range: [-1.8, -7.3],
  },
  {
    name: "Quantum processor",
    temperature: "15 mK",
    about: "The chip that holds the qubits, shielded from the outside world.",
    view: { y: -9.35, h: 4.3, w: 4.2 },
    range: [-7.5, -11.4],
  },
];

/** The closing view of the whole machine. */
export const OVERVIEW = { y: 2.6, h: 30.5 };

export type PartLabel = {
  stage: number;
  name: string;
  note: string;
  /** The point on the model it points at: a key from buildMachine's anchors. */
  anchor: string;
  side: -1 | 1;
};

export const LABELS: PartLabel[] = [
  // 1. Room temperature
  { stage: 0, side: 1, anchor: "cables", name: "Control and readout cables", note: "Carry microwave pulses in from the electronics, and the answers back out." },
  { stage: 0, side: 1, anchor: "pumpline", name: "Helium pumping line", note: "Circulates the helium-3 and helium-4 mixture." },
  { stage: 0, side: 1, anchor: "connectors", name: "Hermetic connectors", note: "Sealed plugs that let the lines into the vacuum without letting air in." },
  { stage: 0, side: -1, anchor: "pulsetube", name: "Pulse tube cooler", note: "Does the first cooling, down to about 4 kelvin." },
  { stage: 0, side: -1, anchor: "plate0", name: "Top plate", note: "Room temperature: 300 K, about 27 °C." },

  // 2. Pulse tube stages
  { stage: 1, side: -1, anchor: "plate1", name: "50 K plate", note: "The first cold stage: −223 °C." },
  { stage: 1, side: 1, anchor: "coax", name: "Coaxial cables", note: "Hundreds of thin lines. The loops take up shrinkage as the metal cools." },
  { stage: 1, side: 1, anchor: "atten", name: "Attenuators", note: "Thin out the heat noise that travels down the lines." },
  { stage: 1, side: -1, anchor: "plate2", name: "4 K plate", note: "As cold as liquid helium: −269 °C." },

  // 3. Dilution unit
  { stage: 2, side: -1, anchor: "plate3", name: "Still plate", note: "About 0.8 K." },
  { stage: 2, side: 1, anchor: "still", name: "Still", note: "Helium-3 evaporates here and is pumped away, which drives the cooling." },
  { stage: 2, side: 1, anchor: "hx", name: "Heat exchanger", note: "Returning helium is cooled by the helium flowing out." },
  { stage: 2, side: -1, anchor: "strut", name: "Support struts", note: "Hold the plates apart while letting almost no heat through." },
  { stage: 2, side: -1, anchor: "plate4", name: "Cold plate", note: "About 0.1 K (100 millikelvin)." },

  // 4. Mixing chamber
  { stage: 3, side: 1, anchor: "mxc", name: "Mixing chamber", note: "Helium-3 crosses into helium-4 and takes heat with it. The coldest point." },
  { stage: 3, side: -1, anchor: "plate5", name: "Mixing chamber plate", note: "About 0.015 K, around 180 times colder than outer space." },
  { stage: 3, side: 1, anchor: "isolators", name: "Isolators", note: "Let signals out but stop noise going back down to the qubits." },
  { stage: 3, side: 1, anchor: "amps", name: "Parametric amplifiers", note: "The first and quietest boost of the readout signal." },
  { stage: 3, side: -1, anchor: "filters", name: "Filters", note: "Remove stray high-frequency and infrared radiation." },
  { stage: 3, side: -1, anchor: "flex", name: "Flexible coax", note: "Coiled lines that bend instead of pulling as the metal shrinks." },

  // 5. Quantum processor
  { stage: 4, side: 1, anchor: "shield", name: "Magnetic shield", note: "Keeps stray magnetic fields away from the qubits. Shown see-through here." },
  { stage: 4, side: -1, anchor: "finger", name: "Cold finger", note: "A copper post that carries the cold down to the chip." },
  { stage: 4, side: -1, anchor: "package", name: "Chip package", note: "A copper mount that joins every line to the chip." },
  { stage: 4, side: 1, anchor: "chip", name: "Quantum processor", note: "The chip itself: superconducting circuits on silicon." },
  { stage: 4, side: -1, anchor: "qubit", name: "Qubits", note: "Each one can be 0, 1 or a superposition of both." },
  { stage: 4, side: 1, anchor: "coupler", name: "Couplers", note: "Link neighbouring qubits so that they can be entangled." },
];

/* Temperature down the machine, for the live readout: [height, kelvin]. */
const TEMPERATURE_POINTS: [number, number][] = [
  [12, 300],
  [8.5, 50],
  [5, 4],
  [1.8, 0.8],
  [-1.2, 0.1],
  [-4.2, 0.015],
];

export function temperatureAt(y: number): string {
  const points = TEMPERATURE_POINTS;
  let kelvin = points[0][1];
  if (y <= points[points.length - 1][0]) {
    kelvin = points[points.length - 1][1];
  } else if (y < points[0][0]) {
    for (let i = 0; i < points.length - 1; i++) {
      const [y1, t1] = points[i];
      const [y2, t2] = points[i + 1];
      if (y >= y2) {
        const part = (y1 - y) / (y1 - y2);
        kelvin = Math.exp(Math.log(t1) + (Math.log(t2) - Math.log(t1)) * part);
        break;
      }
    }
  }
  if (kelvin >= 10) return `${Math.round(kelvin)} K`;
  if (kelvin >= 1) return `${kelvin.toFixed(1)} K`;
  return `${Math.round(kelvin * 1000)} mK`;
}
