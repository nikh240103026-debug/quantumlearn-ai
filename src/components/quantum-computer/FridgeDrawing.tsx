/*
 * The machine itself: a superconducting quantum computer inside its dilution
 * refrigerator (the gold "chandelier"), drawn top (room temperature) to
 * bottom (the qubit chip).
 *
 * Units are drawing units: x = 0 is the centre line, y runs 0 to 3000, and
 * nothing reaches past x = ±300. Everything is drawn from the bottom up, so
 * each plate hides the tops of the parts hanging under it and the parts
 * above it stand on its surface.
 *
 * The drawing never changes after it is first painted (only the qubits
 * pulse), so detail here costs nothing while scrolling.
 */

const TILT = 0.17; // how much a circle is squashed: we look slightly down on the plates

const n = (value: number) => Number(value.toFixed(2));

type PlateSpec = { y: number; rx: number; t: number; kind?: "gold" | "steel" | "shield" };

const FLANGE: PlateSpec = { y: 380, rx: 230, t: 34, kind: "steel" };
const PLATE_50K: PlateSpec = { y: 820, rx: 205, t: 20 };
const PLATE_4K: PlateSpec = { y: 1120, rx: 190, t: 22 };
const STILL: PlateSpec = { y: 1440, rx: 170, t: 18 };
const COLD: PlateSpec = { y: 1700, rx: 155, t: 18 };
const MIXING: PlateSpec = { y: 2000, rx: 145, t: 24 };
const LID: PlateSpec = { y: 2440, rx: 154, t: 12, kind: "shield" };

const LEVELS = [FLANGE, PLATE_50K, PLATE_4K, STILL, COLD, MIXING];

// Front rows of lines
const DRIVE_X = [88, 93, 98, 103, 108, 113, 118, 123]; // control lines, going down
const OUT_X = [-128, -115, -102]; // readout lines, coming back up
const LOOM_X = [-36, -32, -28, -24, -20]; // slow wiring loom
// Back rows, seen between the front ones
const BACK_DRIVE_X = Array.from({ length: 10 }, (_, k) => n(86 + 4.4 * k));
const BACK_OUT_X = [-133, -121.5, -108.5, -97];

const DRIVE_LID_X = DRIVE_X.map((_, k) => 44 + 10 * k);
const OUT_LID_X = [-110, -92, -74];

/** Where the front rows land on a plate, a little in front of its centre line. */
const landing = (plate: PlateSpec) => n(plate.y + plate.rx * TILT * 0.25);
/** Where the back rows land, behind the centre line. */
const backLanding = (plate: PlateSpec) => n(plate.y - plate.rx * TILT * 0.3);
/** The lowest visible point of a plate's rim at a given x. */
const rimBottom = (plate: PlateSpec, x: number) =>
  n(plate.y + plate.t + plate.rx * TILT * Math.sqrt(Math.max(0, 1 - (x / plate.rx) ** 2)));

function Plate({ y, rx, t, kind = "gold" }: PlateSpec) {
  const ry = n(rx * TILT);
  const gold = kind === "gold";
  const side = gold ? "url(#qc-gold)" : kind === "steel" ? "url(#qc-steel)" : "url(#qc-shield-side)";
  const top = gold ? "url(#qc-gold-top)" : "url(#qc-steel-top)";
  const lipRx = rx - 8;
  const lipRy = n(lipRx * TILT);
  const lipY = y + t;
  const bolts = Math.round(rx / 7);

  return (
    <g>
      {/* The stepped lip under the plate, where the heat shield bolts on */}
      <path
        d={`M ${-lipRx} ${lipY - 2} V ${lipY + 7} A ${lipRx} ${lipRy} 0 0 0 ${lipRx} ${lipY + 7} V ${lipY - 2} Z`}
        fill={side}
      />
      <path
        d={`M ${-lipRx} ${lipY - 2} V ${lipY + 7} A ${lipRx} ${lipRy} 0 0 0 ${lipRx} ${lipY + 7} V ${lipY - 2} Z`}
        fill="#000"
        fillOpacity={0.38}
      />

      {/* Edge */}
      <path
        d={`M ${-rx} ${y} V ${y + t} A ${rx} ${ry} 0 0 0 ${rx} ${y + t} V ${y} A ${rx} ${ry} 0 0 1 ${-rx} ${y} Z`}
        fill={side}
      />
      <path d={`M ${-rx} ${y + t} A ${rx} ${ry} 0 0 0 ${rx} ${y + t}`} fill="none" stroke="#000" strokeOpacity={0.45} strokeWidth={1.6} />
      <path
        d={`M ${-rx} ${n(y + t * 0.55)} A ${rx} ${ry} 0 0 0 ${rx} ${n(y + t * 0.55)}`}
        fill="none"
        stroke="#000"
        strokeOpacity={0.16}
        strokeWidth={1}
      />

      {/* Top face */}
      <ellipse cx={0} cy={y} rx={rx} ry={ry} fill={top} />
      <ellipse cx={0} cy={y} rx={rx} ry={ry} fill="url(#qc-face-sheen)" />
      <ellipse cx={0} cy={y} rx={n(rx * 0.86)} ry={n(ry * 0.86)} fill="none" stroke="#000" strokeOpacity={0.14} strokeWidth={1} />
      <ellipse cx={0} cy={y} rx={n(rx * 0.4)} ry={n(ry * 0.4)} fill="none" stroke="#000" strokeOpacity={0.1} strokeWidth={1} />
      <ellipse cx={0} cy={y} rx={rx - 1} ry={n(ry - 0.6)} fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={1} />

      {/* Ring of bolts */}
      {Array.from({ length: bolts }, (_, i) => {
        const angle = (Math.PI * 2 * (i + 0.5)) / bolts;
        const bx = n(rx * 0.93 * Math.cos(angle));
        const by = n(y + ry * 0.93 * Math.sin(angle));
        return (
          <g key={i}>
            <ellipse cx={bx} cy={by} rx={2.9} ry={1.4} fill={gold ? "#6b4a16" : "#4a5261"} />
            <ellipse cx={n(bx - 0.6)} cy={n(by - 0.4)} rx={1.3} ry={0.6} fill="#fff" fillOpacity={0.7} />
          </g>
        );
      })}
    </g>
  );
}

function Cylinder({ x, y1, y2, w, fill, top }: { x: number; y1: number; y2: number; w: number; fill: string; top?: string }) {
  const r = w / 2;
  const ry = n(r * TILT);
  return (
    <g>
      <path d={`M ${x - r} ${y1} V ${y2} A ${r} ${ry} 0 0 0 ${x + r} ${y2} V ${y1} Z`} fill={fill} />
      {top && <ellipse cx={x} cy={y1} rx={r} ry={ry} fill={top} />}
    </g>
  );
}

/** A coax line with one stress-relief loop. */
function loopedLine(x: number, y1: number, y2: number, loopY: number, r: number, dir: 1 | -1) {
  return `M ${x} ${n(y1)} V ${n(loopY)} a ${r} ${r} 0 1 1 ${2 * r * dir} 0 a ${r} ${r} 0 1 1 ${-2 * r * dir} 0 V ${y2}`;
}

/** Small gold connectors where lines come out under a plate. */
function Feedthroughs({ plate, xs, w = 5 }: { plate: PlateSpec; xs: number[]; w?: number }) {
  return (
    <>
      {xs.map((x) => (
        <rect key={x} x={x - w / 2} y={rimBottom(plate, x) + 5} width={w} height={11} rx={1.3} fill="#f0cf7c" stroke="#6b4a16" strokeWidth={0.5} />
      ))}
    </>
  );
}

function Rods({ y1, lower }: { y1: number; lower: PlateSpec }) {
  const front = n(lower.rx * 0.93);
  const back = n(lower.rx * 0.52);
  const backY = n(lower.y - lower.rx * TILT * 0.78);
  return (
    <g>
      {[-back, back].map((x) => (
        <line key={x} x1={x} y1={y1} x2={x} y2={backY} stroke="#333a47" strokeWidth={4.5} />
      ))}
      {[-front, front].map((x) => (
        <g key={x}>
          <line x1={x} y1={y1} x2={x} y2={lower.y} stroke="#566072" strokeWidth={5.5} />
          <line x1={x - 1.2} y1={y1} x2={x - 1.2} y2={lower.y} stroke="#dfe6f1" strokeWidth={1.3} />
          <rect x={x - 6} y={lower.y - 10} width={12} height={10} rx={1.5} fill="url(#qc-gold)" stroke="#4f360d" strokeWidth={0.5} />
          <rect x={x - 6} y={rimBottom(LEVELS[LEVELS.indexOf(lower) - 1], x) + 5} width={12} height={9} rx={1.5} fill="url(#qc-gold)" stroke="#4f360d" strokeWidth={0.5} />
        </g>
      ))}
    </g>
  );
}

/** Everything between two plates. `index` 0 is the gap under the top plate. */
function Gap({ index }: { index: number }) {
  const upper = LEVELS[index];
  const lower = LEVELS[index + 1];
  const y1 = upper.y + upper.t / 2;
  const y2 = landing(lower);
  const yBack = backLanding(lower);
  const span = y2 - y1;

  return (
    <g>
      {/* Back rows of lines */}
      {[...BACK_DRIVE_X, ...BACK_OUT_X].map((x) => (
        <ellipse key={x} cx={x} cy={yBack} rx={3} ry={1.1} fill="#120c03" fillOpacity={0.7} />
      ))}
      {BACK_DRIVE_X.map((x, k) => (
        <path key={x} d={loopedLine(x, y1, yBack, y1 + span * (0.6 + 0.028 * k), 5, 1)} fill="none" stroke="#69768f" strokeWidth={1.6} />
      ))}
      {BACK_OUT_X.map((x, k) => (
        <path key={x} d={loopedLine(x, y1, yBack, y1 + span * (0.22 + 0.05 * k), 5, -1)} fill="none" stroke="#9a7440" strokeWidth={1.7} />
      ))}

      <Rods y1={y1} lower={lower} />

      {/* Still pumping line: the wide tube from the top down to the still. */}
      {index <= 2 && (
        <>
          <Cylinder x={60} y1={y1} y2={y2} w={44} fill="url(#qc-steel)" />
          {index === 2 && (
            <>
              {/* Condenser line wound round the tube */}
              {Array.from({ length: 21 }, (_, k) => (
                <path
                  key={k}
                  d={`M 36 ${n(1188 + k * 9.5)} A 24 5 0 0 0 84 ${n(1191 + k * 9.5)}`}
                  fill="none"
                  stroke="url(#qc-copper)"
                  strokeWidth={2.8}
                />
              ))}
              <Cylinder x={60} y1={y2 - 12} y2={y2} w={60} fill="url(#qc-copper)" top="url(#qc-copper-top)" />
            </>
          )}
          {index < 2 && <Cylinder x={60} y1={y2 - 9} y2={y2} w={56} fill="url(#qc-gold)" top="url(#qc-gold-top)" />}
        </>
      )}

      {/* Pulse tube: two pairs of tubes, ending on the 50 K and the 4 K plates. */}
      {index === 0 && (
        <>
          <Cylinder x={-84} y1={y1} y2={y2} w={22} fill="url(#qc-steel)" />
          <Cylinder x={-56} y1={y1} y2={y2} w={22} fill="url(#qc-steel)" />
          <Cylinder x={-70} y1={y2 - 14} y2={y2} w={68} fill="url(#qc-copper)" top="url(#qc-copper-top)" />
        </>
      )}
      {index === 1 && (
        <>
          <Cylinder x={-79} y1={y1} y2={y2} w={14} fill="url(#qc-steel)" />
          <Cylinder x={-61} y1={y1} y2={y2} w={14} fill="url(#qc-steel)" />
          <Cylinder x={-70} y1={y2 - 12} y2={y2} w={48} fill="url(#qc-copper)" top="url(#qc-copper-top)" />
        </>
      )}

      {/* Still, with the coiled heat exchanger under it. */}
      {index === 3 && (
        <>
          <line x1={52} y1={1528} x2={52} y2={y2} stroke="#b5673a" strokeWidth={3} />
          <line x1={68} y1={1528} x2={68} y2={y2} stroke="#8a4a26" strokeWidth={3} />
          {Array.from({ length: 13 }, (_, k) => (
            <ellipse key={k} cx={60} cy={1545 + k * 12} rx={28} ry={6.5} fill="none" stroke="url(#qc-copper)" strokeWidth={4.2} />
          ))}
          <Cylinder x={60} y1={y1} y2={1528} w={84} fill="url(#qc-copper)" />
          <rect x={18} y={1488} width={84} height={3} fill="#000" fillOpacity={0.25} />
          <rect x={18} y={1508} width={84} height={3} fill="#000" fillOpacity={0.25} />
        </>
      )}

      {/* Step heat exchangers and the mixing chamber. */}
      {index === 4 && (
        <>
          <line x1={50} y1={y1} x2={50} y2={1905} stroke="#b5673a" strokeWidth={3} />
          <line x1={70} y1={y1} x2={70} y2={1905} stroke="#8a4a26" strokeWidth={3} />
          {[1864, 1828, 1792, 1756].map((bottom) => (
            <Cylinder key={bottom} x={60} y1={bottom - 26} y2={bottom} w={70} fill="url(#qc-silver)" top="url(#qc-steel-top)" />
          ))}
          <Cylinder x={60} y1={1900} y2={y2} w={90} fill="url(#qc-copper)" top="url(#qc-copper-top)" />
          <rect x={15} y={1930} width={90} height={3} fill="#000" fillOpacity={0.22} />
        </>
      )}

      {/* Holes where the front lines pass through the lower plate. */}
      {[...DRIVE_X, ...OUT_X].map((x) => (
        <ellipse key={x} cx={x} cy={y2} rx={3.4} ry={1.3} fill="#120c03" fillOpacity={0.75} />
      ))}

      {/* Wiring loom */}
      {LOOM_X.map((x) => (
        <line key={x} x1={x} y1={y1} x2={x} y2={y2} stroke="#b98a5e" strokeWidth={1.7} />
      ))}
      <rect x={-39} y={n(y1 + span * 0.5)} width={22} height={9} rx={2} fill="#3a2a1a" />
      <rect x={-40} y={y2 - 12} width={24} height={11} rx={2} fill="url(#qc-gold)" />

      {/* Readout lines */}
      {index === 1 && <rect x={-136} y={y2 - 31} width={42} height={30} rx={3} fill="#4a2410" />}
      {OUT_X.map((x, k) => (
        <path
          key={x}
          d={loopedLine(x, y1, y2, y1 + span * (0.48 + 0.07 * k), 6, -1)}
          fill="none"
          stroke="#e6b877"
          strokeWidth={2.2}
        />
      ))}
      {index === 1 &&
        OUT_X.map((x) => (
          <rect key={x} x={x - 5.5} y={y2 - 27} width={11} height={24} rx={2} fill="url(#qc-gold)" stroke="#4f360d" strokeWidth={0.6} />
        ))}
      <Feedthroughs plate={upper} xs={OUT_X} w={6} />

      {/* Control lines */}
      {DRIVE_X.map((x, k) => (
        <path
          key={x}
          d={loopedLine(x, y1, y2, y1 + span * (0.3 + 0.045 * k), 6, 1)}
          fill="none"
          stroke="#cdd8ea"
          strokeWidth={2}
        />
      ))}
      {(index === 1 || index === 2 || index === 4) &&
        DRIVE_X.map((x) => (
          <rect key={x} x={x - 2.4} y={y2 - 19} width={4.8} height={16} rx={1.4} fill="#ecca78" stroke="#6b4a16" strokeWidth={0.5} />
        ))}
      <Feedthroughs plate={upper} xs={DRIVE_X} w={4.4} />

      {/* The plate above throws a shadow on everything under it */}
      <rect x={-upper.rx} y={upper.y + upper.t} width={upper.rx * 2} height={90} fill="url(#qc-shade)" />
    </g>
  );
}

/** Above the top plate: cooler head, pumping line, ports and the cables leaving the machine. */
function AboveTopPlate() {
  const y = landing(FLANGE);
  return (
    <g mask="url(#qc-fade-top)">
      {/* Blanked-off ports at the back */}
      <Cylinder x={-172} y1={338} y2={372} w={34} fill="url(#qc-steel)" />
      <Cylinder x={-172} y1={328} y2={340} w={46} fill="url(#qc-silver)" top="url(#qc-steel-top)" />
      <Cylinder x={170} y1={344} y2={374} w={28} fill="url(#qc-steel)" />
      <Cylinder x={170} y1={335} y2={346} w={38} fill="url(#qc-silver)" top="url(#qc-steel-top)" />
      <Cylinder x={0} y1={346} y2={366} w={26} fill="url(#qc-steel)" />
      <Cylinder x={0} y1={338} y2={348} w={34} fill="url(#qc-silver)" top="url(#qc-steel-top)" />

      {/* Helium pumping line with its clamps */}
      <Cylinder x={60} y1={-110} y2={y} w={44} fill="url(#qc-steel)" />
      <Cylinder x={60} y1={238} y2={252} w={60} fill="url(#qc-silver)" top="url(#qc-steel-top)" />
      <Cylinder x={60} y1={84} y2={96} w={58} fill="url(#qc-silver)" top="url(#qc-steel-top)" />
      <Cylinder x={60} y1={y - 12} y2={y} w={62} fill="url(#qc-silver)" top="url(#qc-steel-top)" />

      {/* Pulse tube head and its two helium hoses */}
      {[-86, -54].map((x, k) => (
        <g key={x}>
          <path d={`M ${x} 130 C ${x} 40, ${x - 60 + k * 26} 20, ${x - 64 + k * 26} -110`} fill="none" stroke="#1d222c" strokeWidth={15} />
          <path
            d={`M ${x} 130 C ${x} 40, ${x - 60 + k * 26} 20, ${x - 64 + k * 26} -110`}
            fill="none"
            stroke="#7f8a9d"
            strokeWidth={15}
            strokeDasharray="2.5 4.5"
          />
          <path
            d={`M ${x - 3} 130 C ${x - 3} 40, ${x - 63 + k * 26} 20, ${x - 67 + k * 26} -110`}
            fill="none"
            stroke="#e6ebf3"
            strokeOpacity={0.5}
            strokeWidth={2}
            strokeDasharray="2.5 4.5"
          />
          <rect x={x - 10} y={118} width={20} height={14} rx={2} fill="url(#qc-gold)" />
        </g>
      ))}
      <Cylinder x={-70} y1={122} y2={196} w={64} fill="url(#qc-dark)" top="url(#qc-steel-top)" />
      <Cylinder x={-70} y1={190} y2={y} w={96} fill="url(#qc-dark)" top="url(#qc-steel-top)" />
      {[262, 276, 290, 304, 318].map((finY) => (
        <rect key={finY} x={-118} y={finY} width={96} height={4} fill="#000" fillOpacity={0.35} />
      ))}
      <Cylinder x={-70} y1={y - 14} y2={y} w={112} fill="url(#qc-silver)" top="url(#qc-steel-top)" />
      <rect x={-104} y={236} width={68} height={5} rx={2.5} fill="#5fe3ff" fillOpacity={0.55} />

      {/* Cables up to the control electronics, through a sealed connector block */}
      {BACK_DRIVE_X.map((x) => (
        <line key={x} x1={x} y1={-110} x2={x} y2={y - 8} stroke="#69768f" strokeWidth={1.6} />
      ))}
      {BACK_OUT_X.map((x) => (
        <line key={x} x1={x} y1={-110} x2={x} y2={y - 8} stroke="#9a7440" strokeWidth={1.7} />
      ))}
      <Cylinder x={106} y1={348} y2={y + 2} w={64} fill="url(#qc-silver)" top="url(#qc-steel-top)" />
      {LOOM_X.map((x) => (
        <line key={x} x1={x} y1={-110} x2={x} y2={y} stroke="#b98a5e" strokeWidth={1.7} />
      ))}
      <rect x={-41} y={y - 16} width={26} height={16} rx={2.5} fill="url(#qc-gold)" />
      {OUT_X.map((x) => (
        <g key={x}>
          <line x1={x} y1={-110} x2={x} y2={y} stroke="#e6b877" strokeWidth={2.2} />
          <rect x={x - 3.5} y={y - 16} width={7} height={15} rx={1.5} fill="url(#qc-gold)" />
        </g>
      ))}
      {DRIVE_X.map((x) => (
        <g key={x}>
          <line x1={x} y1={-110} x2={x} y2={y - 34} stroke="#cdd8ea" strokeWidth={2} />
          <rect x={x - 2.6} y={y - 48} width={5.2} height={14} rx={1.4} fill="url(#qc-gold)" />
        </g>
      ))}
    </g>
  );
}

/** Under the mixing chamber plate: filters, isolators, amplifier and the cold finger. */
function UnderMixingPlate() {
  const y1 = MIXING.y + MIXING.t / 2;
  const y2 = LID.y + 6;
  const down = (x: number, lidX: number) => `M ${x} ${y1} V 2330 C ${x} 2395, ${lidX} 2380, ${lidX} ${y2}`;
  return (
    <g>
      {/* Back: a second bank of isolators and two posts that carry the shield */}
      <rect x={24} y={2050} width={52} height={74} rx={4} fill="#2e170b" />
      {[32, 50, 68].map((x) => (
        <g key={x}>
          <line x1={x} y1={y1} x2={x} y2={y2 - 10} stroke="#69768f" strokeWidth={1.6} />
          <rect x={x - 6} y={2058} width={12} height={58} rx={2} fill="#1b2338" stroke="#4d62a0" strokeWidth={0.7} />
        </g>
      ))}
      {[-141, 141].map((x) => (
        <g key={x}>
          <line x1={x} y1={y1} x2={x} y2={y2} stroke="#8a4a26" strokeWidth={6} />
          <line x1={x - 1.5} y1={y1} x2={x - 1.5} y2={y2} stroke="#ffc79b" strokeWidth={1.3} />
        </g>
      ))}

      <Cylinder x={0} y1={y1} y2={y2} w={34} fill="url(#qc-copper)" />
      <Cylinder x={0} y1={2040} y2={2054} w={58} fill="url(#qc-copper)" top="url(#qc-copper-top)" />
      <Cylinder x={0} y1={y2 - 14} y2={y2} w={54} fill="url(#qc-copper)" top="url(#qc-copper-top)" />

      {LOOM_X.map((x) => (
        <line key={x} x1={x} y1={y1} x2={x} y2={y2} stroke="#b98a5e" strokeWidth={1.7} />
      ))}
      <rect x={-40} y={2150} width={24} height={30} rx={2.5} fill="url(#qc-gold)" stroke="#4f360d" strokeWidth={0.5} />

      {/* Readout side: isolators, then the parametric amplifier */}
      <rect x={-138} y={2046} width={46} height={100} rx={4} fill="#4a2410" />
      {OUT_X.map((x, k) => (
        <path key={x} d={down(x, OUT_LID_X[k])} fill="none" stroke="#e6b877" strokeWidth={2.2} />
      ))}
      {OUT_X.map((x) => (
        <g key={x}>
          <rect x={x - 5} y={2054} width={10} height={36} rx={2} fill="#27324d" stroke="#7f97d6" strokeWidth={0.7} />
          <rect x={x - 5} y={2102} width={10} height={36} rx={2} fill="#27324d" stroke="#7f97d6" strokeWidth={0.7} />
          <rect x={x - 3.4} y={2058} width={2} height={28} fill="#9fb4ea" fillOpacity={0.5} />
          <rect x={x - 3.4} y={2106} width={2} height={28} fill="#9fb4ea" fillOpacity={0.5} />
          <rect x={x - 3} y={2090} width={6} height={12} fill="url(#qc-gold)" />
          <rect x={x - 3} y={2138} width={6} height={9} fill="url(#qc-gold)" />
        </g>
      ))}
      {[-135, -95].flatMap((x) => [2050, 2142].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r={1.8} fill="#d5dce8" />))}
      <rect x={-138} y={2190} width={46} height={48} rx={4} fill="url(#qc-gold)" stroke="#4f360d" strokeWidth={0.8} />
      <rect x={-132} y={2198} width={34} height={32} rx={2} fill="#3d2908" fillOpacity={0.35} />
      {OUT_X.map((x) => (
        <g key={x}>
          <rect x={x - 3} y={2182} width={6} height={9} fill="#ecca78" />
          <rect x={x - 3} y={2237} width={6} height={9} fill="#ecca78" />
        </g>
      ))}
      <Feedthroughs plate={MIXING} xs={OUT_X} w={6} />

      {/* Control side: the filter bank */}
      {DRIVE_X.map((x, k) => (
        <path key={x} d={down(x, DRIVE_LID_X[k])} fill="none" stroke="#cdd8ea" strokeWidth={2} />
      ))}
      <rect x={82} y={2074} width={47} height={54} rx={4} fill="url(#qc-copper)" stroke="#4a2410" strokeWidth={0.8} />
      <rect x={86} y={2082} width={39} height={3} fill="#000" fillOpacity={0.2} />
      <rect x={86} y={2117} width={39} height={3} fill="#000" fillOpacity={0.2} />
      {[85.5, 125.5].flatMap((x) => [2078, 2124].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r={1.8} fill="#d5dce8" />))}
      {DRIVE_X.map((x) => (
        <g key={x}>
          <rect x={x - 2.2} y={2066} width={4.4} height={9} rx={1} fill="#ecca78" />
          <rect x={x - 2.2} y={2127} width={4.4} height={9} rx={1} fill="#ecca78" />
        </g>
      ))}
      <Feedthroughs plate={MIXING} xs={DRIVE_X} w={4.4} />
      {DRIVE_LID_X.map((x) => (
        <rect key={x} x={x - 2.6} y={y2 - 14} width={5.2} height={13} rx={1.3} fill="#ecca78" stroke="#6b4a16" strokeWidth={0.5} />
      ))}
      {OUT_LID_X.map((x) => (
        <rect key={x} x={x - 3.2} y={y2 - 15} width={6.4} height={14} rx={1.3} fill="#ecca78" stroke="#6b4a16" strokeWidth={0.5} />
      ))}

      <rect x={-MIXING.rx} y={MIXING.y + MIXING.t} width={MIXING.rx * 2} height={90} fill="url(#qc-shade)" />
    </g>
  );
}

const QUBIT_STEPS = [-44, -22, 0, 22, 44];
const CHIP_Y = 2710;
const PADS = Array.from({ length: 13 }, (_, k) => -60 + k * 10);

/** The magnetic shield, cut open to show the chip package and the qubit chip. */
function ShieldAndChip() {
  const top = LID.y + LID.t;
  return (
    <g>
      {/* Inside wall of the can */}
      <path d={`M -150 ${top} V 2910 A 150 25.5 0 0 0 150 2910 V ${top} Z`} fill="url(#qc-shield-inside)" />
      <circle cx={0} cy={CHIP_Y} r={190} fill="url(#qc-glow)" opacity={0.55} />

      {/* Cold finger and the lines coming through the lid */}
      <Cylinder x={0} y1={top} y2={2580} w={30} fill="url(#qc-copper)" />
      <rect x={-26} y={2574} width={52} height={42} rx={3} fill="url(#qc-copper)" />
      <circle cx={-17} cy={2584} r={3} fill="#d5dce8" stroke="#3a4250" strokeWidth={0.6} />
      <circle cx={17} cy={2584} r={3} fill="#d5dce8" stroke="#3a4250" strokeWidth={0.6} />
      {OUT_LID_X.map((x, k) => {
        const end = -70 + 18 * k;
        return (
          <g key={x}>
            <path d={`M ${x} ${top} C ${x} 2535, ${end} 2540, ${end} 2600`} fill="none" stroke="#e6b877" strokeWidth={2.2} />
            <rect x={end - 3.5} y={2597} width={7} height={15} rx={1.5} fill="url(#qc-gold)" />
          </g>
        );
      })}
      {DRIVE_LID_X.map((x, k) => {
        const end = 34 + 7 * k;
        return (
          <g key={x}>
            <path d={`M ${x} ${top} C ${x} 2535, ${end} 2540, ${end} 2600`} fill="none" stroke="#cdd8ea" strokeWidth={2} />
            <rect x={end - 2.6} y={2598} width={5.2} height={14} rx={1.4} fill="url(#qc-gold)" />
          </g>
        );
      })}

      {/* Chip package */}
      <rect x={-95} y={2615} width={190} height={190} rx={12} fill="url(#qc-copper-flat)" stroke="#3a1c0c" strokeWidth={1} />
      <rect x={-91} y={2619} width={182} height={182} rx={9} fill="none" stroke="#ffd9b8" strokeOpacity={0.5} strokeWidth={1} />
      <rect x={-79} y={2631} width={158} height={158} rx={7} fill="#1c0e06" />
      <rect x={-77} y={2633} width={154} height={154} rx={6} fill="#2e170b" />
      {[-84, 84].flatMap((x) =>
        [2626, 2794].map((y) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r={5.5} fill="#d5dce8" stroke="#3a4250" strokeWidth={0.8} />
            <line x1={x - 3.5} y1={y} x2={x + 3.5} y2={y} stroke="#3a4250" strokeWidth={1.2} />
          </g>
        )),
      )}

      {/* Wire bonds from the package to the chip */}
      {PADS.map((p) => (
        <g key={p} stroke="#f2d68a" strokeWidth={0.9}>
          <line x1={p} y1={2635} x2={p} y2={2646} />
          <line x1={p} y1={2774} x2={p} y2={2785} />
          <line x1={-75} y1={CHIP_Y + p} x2={-64} y2={CHIP_Y + p} />
          <line x1={64} y1={CHIP_Y + p} x2={75} y2={CHIP_Y + p} />
        </g>
      ))}

      {/* The chip */}
      <rect x={-65} y={CHIP_Y - 65} width={130} height={130} rx={3} fill="url(#qc-chip)" />
      <rect x={-65} y={CHIP_Y - 65} width={130} height={130} rx={3} fill="url(#qc-chip-grid)" stroke="#6c93e6" strokeWidth={0.9} />

      {/* Bond pads and the control lines fanning in from the edges */}
      <g fill="#f2d68a">
        {PADS.map((p) => (
          <g key={p}>
            <rect x={p - 2} y={CHIP_Y - 63.5} width={4} height={4} />
            <rect x={p - 2} y={CHIP_Y + 59.5} width={4} height={4} />
            <rect x={-63.5} y={CHIP_Y + p - 2} width={4} height={4} />
            <rect x={59.5} y={CHIP_Y + p - 2} width={4} height={4} />
          </g>
        ))}
      </g>
      <g fill="none" stroke="#86b3ff" strokeOpacity={0.5} strokeWidth={0.7}>
        {PADS.map((p, k) => {
          const row = CHIP_Y + QUBIT_STEPS[Math.min(4, Math.floor(k / 2.6))] + 4;
          const column = QUBIT_STEPS[Math.min(4, Math.floor(k / 2.6))] + 4;
          return (
            <g key={p}>
              <path d={`M -59.5 ${CHIP_Y + p} H -56 L -52 ${row} H -49`} />
              <path d={`M 59.5 ${CHIP_Y + p} H 56 L 52 ${row} H 49`} />
              <path d={`M ${p} ${CHIP_Y + 59.5} V ${CHIP_Y + 56} L ${column} ${CHIP_Y + 52} V ${CHIP_Y + 49}`} />
            </g>
          );
        })}
      </g>

      {/* Readout line and resonators along the top edge */}
      <path d="M -58 2654 H 58" fill="none" stroke="#a9c6ff" strokeOpacity={0.8} strokeWidth={1.3} />
      {QUBIT_STEPS.map((x) => (
        <path
          key={x}
          d={`M ${x} 2662 v -2 h 4 v -2 h -8 v -2 h 4 v -1`}
          fill="none"
          stroke="#a9c6ff"
          strokeOpacity={0.8}
          strokeWidth={0.9}
        />
      ))}

      {/* Couplers */}
      <g stroke="#58dcff" strokeOpacity={0.55} strokeWidth={1.3}>
        {QUBIT_STEPS.map((a) => (
          <g key={a}>
            <line x1={-44} y1={CHIP_Y + a} x2={44} y2={CHIP_Y + a} />
            <line x1={a} y1={CHIP_Y - 44} x2={a} y2={CHIP_Y + 44} />
          </g>
        ))}
      </g>
      {QUBIT_STEPS.flatMap((a) =>
        [-33, -11, 11, 33].flatMap((b) => [
          <rect key={`h${a}${b}`} x={b - 2.2} y={CHIP_Y + a - 2.2} width={4.4} height={4.4} rx={1} fill="#b9a2ff" />,
          <rect key={`v${a}${b}`} x={a - 2.2} y={CHIP_Y + b - 2.2} width={4.4} height={4.4} rx={1} fill="#b9a2ff" />,
        ]),
      )}

      {/* Qubits: cross-shaped islands, each with its own control stub */}
      {QUBIT_STEPS.flatMap((dy, row) =>
        QUBIT_STEPS.map((x, col) => {
          const y = CHIP_Y + dy;
          return (
            <g key={`${row}-${col}`}>
              <path d={`M ${x + 2.5} ${y + 2.5} l 4 4`} stroke="#86b3ff" strokeOpacity={0.7} strokeWidth={0.8} />
              <circle
                cx={x}
                cy={y}
                r={10}
                fill="url(#qc-qubit-glow)"
                className="qc-qubit"
                style={{ animationDelay: `${((row * 5 + col) * 0.37) % 2.6}s` }}
              />
              <path d={`M ${x - 5.2} ${y} H ${x + 5.2} M ${x} ${y - 5.2} V ${y + 5.2}`} stroke="#0b1836" strokeWidth={4.6} strokeLinecap="round" />
              <path d={`M ${x - 5.2} ${y} H ${x + 5.2} M ${x} ${y - 5.2} V ${y + 5.2}`} stroke="#d6fbff" strokeWidth={2.6} strokeLinecap="round" />
            </g>
          );
        }),
      )}
      <circle cx={0} cy={CHIP_Y} r={110} fill="url(#qc-glow)" opacity={0.28} style={{ mixBlendMode: "screen" }} />

      {/* An inner copper can, then the front wall, cut away in the middle */}
      <rect x={-104} y={top + 19} width={3} height={2905 - top} fill="#d98452" fillOpacity={0.55} />
      <rect x={101} y={top + 19} width={3} height={2905 - top} fill="#d98452" fillOpacity={0.4} />
      <path d={`M -150 ${top} A 150 25.5 0 0 0 -112 ${top + 17} V 2927 A 150 25.5 0 0 1 -150 2910 Z`} fill="url(#qc-shield-side)" />
      <path d={`M 150 ${top} A 150 25.5 0 0 1 112 ${top + 17} V 2927 A 150 25.5 0 0 0 150 2910 Z`} fill="url(#qc-shield-side)" />
      <rect x={-112} y={top + 17} width={5} height={2927 - top - 17} fill="#eef2f8" fillOpacity={0.75} />
      <rect x={107} y={top + 17} width={5} height={2927 - top - 17} fill="#eef2f8" fillOpacity={0.55} />
      <path d="M -112 2927 A 150 25.5 0 0 0 112 2927" fill="none" stroke="#9aa5b6" strokeWidth={3} />
      {[2560, 2700, 2840].map((y) => (
        <g key={y} fill="#1c212b" fillOpacity={0.45}>
          <rect x={-150} y={y} width={38} height={2.5} />
          <rect x={112} y={y} width={38} height={2.5} />
        </g>
      ))}
    </g>
  );
}

function Definitions() {
  return (
    <defs>
      <linearGradient id="qc-gold" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#3d2908" />
        <stop offset="0.07" stopColor="#8a6220" />
        <stop offset="0.2" stopColor="#c8983f" />
        <stop offset="0.36" stopColor="#fff0b8" />
        <stop offset="0.44" stopColor="#ffe08a" />
        <stop offset="0.6" stopColor="#d9a94a" />
        <stop offset="0.78" stopColor="#f0cd7a" />
        <stop offset="0.9" stopColor="#8a6220" />
        <stop offset="1" stopColor="#33220a" />
      </linearGradient>
      <linearGradient id="qc-gold-top" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#fff6d6" />
        <stop offset="0.45" stopColor="#ecc670" />
        <stop offset="1" stopColor="#b08232" />
      </linearGradient>
      <linearGradient id="qc-face-sheen" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#000" stopOpacity="0.28" />
        <stop offset="0.3" stopColor="#fff" stopOpacity="0.22" />
        <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
        <stop offset="1" stopColor="#000" stopOpacity="0.32" />
      </linearGradient>
      <linearGradient id="qc-shade" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor="#000" stopOpacity="0.62" />
        <stop offset="0.45" stopColor="#000" stopOpacity="0.2" />
        <stop offset="1" stopColor="#000" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="qc-steel" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#232832" />
        <stop offset="0.18" stopColor="#7c8799" />
        <stop offset="0.38" stopColor="#f2f5fa" />
        <stop offset="0.5" stopColor="#c3ccda" />
        <stop offset="0.68" stopColor="#8d98aa" />
        <stop offset="0.86" stopColor="#aeb8c8" />
        <stop offset="1" stopColor="#2c323e" />
      </linearGradient>
      <linearGradient id="qc-steel-top" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#f4f7fb" />
        <stop offset="0.55" stopColor="#b9c2d0" />
        <stop offset="1" stopColor="#8892a4" />
      </linearGradient>
      <linearGradient id="qc-silver" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#4a5261" />
        <stop offset="0.25" stopColor="#aab4c4" />
        <stop offset="0.45" stopColor="#ffffff" />
        <stop offset="0.7" stopColor="#b7c0ce" />
        <stop offset="1" stopColor="#525a69" />
      </linearGradient>
      <linearGradient id="qc-dark" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#0e1016" />
        <stop offset="0.3" stopColor="#3c4454" />
        <stop offset="0.45" stopColor="#8791a3" />
        <stop offset="0.7" stopColor="#353c4a" />
        <stop offset="1" stopColor="#0e1016" />
      </linearGradient>
      <linearGradient id="qc-copper" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#3f1d0c" />
        <stop offset="0.18" stopColor="#b5673a" />
        <stop offset="0.4" stopColor="#ffd0a8" />
        <stop offset="0.6" stopColor="#d98452" />
        <stop offset="0.82" stopColor="#e89a66" />
        <stop offset="1" stopColor="#4f2610" />
      </linearGradient>
      <linearGradient id="qc-copper-top" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#ffd9b8" />
        <stop offset="1" stopColor="#b5673a" />
      </linearGradient>
      <linearGradient id="qc-copper-flat" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#f6b185" />
        <stop offset="0.5" stopColor="#c0703f" />
        <stop offset="1" stopColor="#7a3f1f" />
      </linearGradient>
      <linearGradient id="qc-shield-side" gradientUnits="userSpaceOnUse" x1="-154" x2="154" y1="0" y2="0">
        <stop offset="0" stopColor="#262c38" />
        <stop offset="0.2" stopColor="#6b7688" />
        <stop offset="0.42" stopColor="#d3dae6" />
        <stop offset="0.65" stopColor="#8b95a6" />
        <stop offset="1" stopColor="#2c323e" />
      </linearGradient>
      <linearGradient id="qc-shield-inside" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#070a12" />
        <stop offset="0.5" stopColor="#1a2338" />
        <stop offset="1" stopColor="#070a12" />
      </linearGradient>
      <linearGradient id="qc-chip" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stopColor="#0b1836" />
        <stop offset="0.5" stopColor="#173a78" />
        <stop offset="1" stopColor="#0a1430" />
      </linearGradient>
      <pattern id="qc-chip-grid" width="5.5" height="5.5" patternUnits="userSpaceOnUse">
        <path d="M 5.5 0 H 0 V 5.5" fill="none" stroke="#8fb4ff" strokeOpacity="0.13" strokeWidth="0.5" />
      </pattern>
      <radialGradient id="qc-glow">
        <stop offset="0" stopColor="#58e6ff" stopOpacity="0.6" />
        <stop offset="0.5" stopColor="#4b7dff" stopOpacity="0.18" />
        <stop offset="1" stopColor="#4b7dff" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="qc-qubit-glow">
        <stop offset="0" stopColor="#8ff2ff" stopOpacity="0.95" />
        <stop offset="1" stopColor="#8ff2ff" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="qc-can" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#bcd0ff" stopOpacity="0.2" />
        <stop offset="0.07" stopColor="#bcd0ff" stopOpacity="0.05" />
        <stop offset="0.5" stopColor="#bcd0ff" stopOpacity="0.012" />
        <stop offset="0.93" stopColor="#bcd0ff" stopOpacity="0.05" />
        <stop offset="1" stopColor="#bcd0ff" stopOpacity="0.2" />
      </linearGradient>
      <linearGradient id="qc-fade-top-ramp" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-105" y2="5">
        <stop offset="0" stopColor="#000" />
        <stop offset="1" stopColor="#fff" />
      </linearGradient>
      <mask id="qc-fade-top" maskUnits="userSpaceOnUse" x={-300} y={-120} width={600} height={600}>
        <rect x={-300} y={-120} width={600} height={600} fill="url(#qc-fade-top-ramp)" />
      </mask>
    </defs>
  );
}

const CAN = `M -236 ${FLANGE.y + FLANGE.t} V 2930 A 236 40 0 0 0 236 2930 V ${FLANGE.y + FLANGE.t}`;
// Heat shields that hang from the 50 K and 4 K plates, drawn see-through.
const SHIELD_50K = `M -213 ${PLATE_50K.y + 24} V 2922 A 213 36 0 0 0 213 2922 V ${PLATE_50K.y + 24}`;
const SHIELD_4K = `M -197 ${PLATE_4K.y + 26} V 2914 A 197 33 0 0 0 197 2914 V ${PLATE_4K.y + 26}`;

export function FridgeDrawing() {
  return (
    <g>
      <Definitions />

      {/* Vacuum can and the heat shields, back */}
      <path d={`${CAN} Z`} fill="#8fb0ff" fillOpacity={0.022} />
      <path d={`${SHIELD_50K} Z`} fill="#e8c069" fillOpacity={0.016} />
      <path d={SHIELD_50K} fill="none" stroke="#e8c069" strokeOpacity={0.24} strokeWidth={1.2} />
      <path d={`${SHIELD_4K} Z`} fill="#e8c069" fillOpacity={0.016} />
      <path d={SHIELD_4K} fill="none" stroke="#e8c069" strokeOpacity={0.2} strokeWidth={1.2} />

      <ShieldAndChip />
      <Plate {...LID} />
      <UnderMixingPlate />

      {[4, 3, 2, 1, 0].map((index) => (
        <g key={index}>
          <Plate {...LEVELS[index + 1]} />
          <Gap index={index} />
        </g>
      ))}

      <Plate {...FLANGE} />
      <AboveTopPlate />

      {/* Vacuum can, front: only its edges catch the light */}
      <path d={`${CAN} Z`} fill="url(#qc-can)" />
      <path d={CAN} fill="none" stroke="#bcd0ff" strokeOpacity={0.38} strokeWidth={1.5} />
    </g>
  );
}
