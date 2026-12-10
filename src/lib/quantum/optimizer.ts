/**
 * Classical optimisers for variational algorithms (VQE, QAOA).
 * Each optimiser is a generator that yields after every iteration, so
 * the UI can animate progress and stop at any time.
 */

export type OptimizerName = "nelder-mead" | "adam" | "spsa" | "param-shift";

export type OptimizerStep = {
  iteration: number;
  value: number;
  x: number[];
  evaluations: number;
};

export type OptimizerOptions = {
  maxIterations?: number;
  tolerance?: number;
  /** Adam learning rate / SPSA a. */
  learningRate?: number;
  random?: () => number;
};

export const OPTIMIZERS: Array<{ id: OptimizerName; name: string; description: string }> = [
  { id: "nelder-mead", name: "Nelder–Mead", description: "Derivative-free simplex search. Robust default for a handful of parameters (like COBYLA in Qiskit)." },
  { id: "adam", name: "Gradient descent (Adam)", description: "Adam on finite-difference gradients (2 evaluations per parameter per step)." },
  { id: "spsa", name: "SPSA", description: "Simultaneous perturbation: 2 evaluations per step whatever the parameter count. Tolerates shot noise; standard on real hardware." },
  { id: "param-shift", name: "Gradient descent (parameter-shift)", description: "Adam with exact gradients from the parameter-shift rule: 2 extra circuit runs per use of each parameter, exactly how gradients are measured on quantum hardware." },
];

export function* nelderMead(
  f: (x: number[]) => number,
  x0: number[],
  options: OptimizerOptions = {},
): Generator<OptimizerStep, OptimizerStep> {
  const n = x0.length;
  const maxIterations = options.maxIterations ?? 200;
  const tolerance = options.tolerance ?? 1e-8;
  let evaluations = 0;
  const evaluate = (x: number[]) => {
    evaluations++;
    return f(x);
  };

  let simplex = [x0.slice()];
  for (let i = 0; i < n; i++) {
    const point = x0.slice();
    point[i] += 0.5;
    simplex.push(point);
  }
  let values = simplex.map(evaluate);

  let best: OptimizerStep = { iteration: 0, value: Math.min(...values), x: simplex[values.indexOf(Math.min(...values))].slice(), evaluations };

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const order = values.map((v, i) => i).sort((a, b) => values[a] - values[b]);
    simplex = order.map((i) => simplex[i]);
    values = order.map((i) => values[i]);

    const centroid = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) centroid[j] += simplex[i][j] / n;

    const along = (t: number) => centroid.map((c, j) => c + t * (simplex[n][j] - c));
    const reflected = along(-1);
    const fr = evaluate(reflected);

    if (fr < values[0]) {
      const expanded = along(-2);
      const fe = evaluate(expanded);
      if (fe < fr) {
        simplex[n] = expanded;
        values[n] = fe;
      } else {
        simplex[n] = reflected;
        values[n] = fr;
      }
    } else if (fr < values[n - 1]) {
      simplex[n] = reflected;
      values[n] = fr;
    } else {
      const contracted = fr < values[n] ? along(-0.5) : along(0.5);
      const fc = evaluate(contracted);
      if (fc < Math.min(fr, values[n])) {
        simplex[n] = contracted;
        values[n] = fc;
      } else {
        for (let i = 1; i <= n; i++) {
          simplex[i] = simplex[i].map((v, j) => simplex[0][j] + 0.5 * (v - simplex[0][j]));
          values[i] = evaluate(simplex[i]);
        }
      }
    }

    const bestIndex = values.indexOf(Math.min(...values));
    best = { iteration, value: values[bestIndex], x: simplex[bestIndex].slice(), evaluations };
    yield best;

    const spread = Math.max(...values) - Math.min(...values);
    if (spread < tolerance) break;
  }

  return best;
}

export function* adam(
  f: (x: number[]) => number,
  x0: number[],
  options: OptimizerOptions = {},
): Generator<OptimizerStep, OptimizerStep> {
  const maxIterations = options.maxIterations ?? 200;
  const rate = options.learningRate ?? 0.1;
  const h = 1e-4;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const x = x0.slice();
  const m = new Array(x.length).fill(0);
  const v = new Array(x.length).fill(0);
  let evaluations = 0;
  let value = f(x);
  evaluations++;
  let step: OptimizerStep = { iteration: 0, value, x: x.slice(), evaluations };

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const gradient = x.map((_, i) => {
      const plus = x.slice();
      const minus = x.slice();
      plus[i] += h;
      minus[i] -= h;
      evaluations += 2;
      return (f(plus) - f(minus)) / (2 * h);
    });

    for (let i = 0; i < x.length; i++) {
      m[i] = beta1 * m[i] + (1 - beta1) * gradient[i];
      v[i] = beta2 * v[i] + (1 - beta2) * gradient[i] ** 2;
      const mHat = m[i] / (1 - beta1 ** iteration);
      const vHat = v[i] / (1 - beta2 ** iteration);
      x[i] -= (rate * mHat) / (Math.sqrt(vHat) + 1e-8);
    }

    const previous = value;
    value = f(x);
    evaluations++;
    step = { iteration, value, x: x.slice(), evaluations };
    yield step;

    if (Math.abs(previous - value) < (options.tolerance ?? 1e-10) && Math.hypot(...gradient) < 1e-6) break;
  }

  return step;
}

export function* spsa(
  f: (x: number[]) => number,
  x0: number[],
  options: OptimizerOptions = {},
): Generator<OptimizerStep, OptimizerStep> {
  const maxIterations = options.maxIterations ?? 300;
  const random = options.random ?? Math.random;
  const a = options.learningRate ?? 0.2;
  const c = 0.1;
  const A = maxIterations * 0.1;
  const alpha = 0.602;
  const gamma = 0.101;
  const x = x0.slice();
  let evaluations = 0;
  let best: OptimizerStep = { iteration: 0, value: f(x), x: x.slice(), evaluations: 1 };
  evaluations = 1;

  for (let k = 1; k <= maxIterations; k++) {
    const ak = a / (k + A) ** alpha;
    const ck = c / k ** gamma;
    const delta = x.map(() => (random() < 0.5 ? -1 : 1));
    const plus = x.map((v, i) => v + ck * delta[i]);
    const minus = x.map((v, i) => v - ck * delta[i]);
    const diff = f(plus) - f(minus);
    evaluations += 2;

    for (let i = 0; i < x.length; i++) x[i] -= (ak * diff) / (2 * ck * delta[i]);

    const value = f(x);
    evaluations++;
    if (value < best.value) best = { iteration: k, value, x: x.slice(), evaluations };
    yield { iteration: k, value, x: x.slice(), evaluations };
  }

  return best;
}

/** Adam driven by an explicit gradient function (e.g. parameter shift). */
export function* adamWithGradient(
  f: (x: number[]) => number,
  grad: (x: number[]) => { gradient: number[]; evaluations: number },
  x0: number[],
  options: OptimizerOptions = {},
): Generator<OptimizerStep, OptimizerStep> {
  const maxIterations = options.maxIterations ?? 200;
  const rate = options.learningRate ?? 0.1;
  const beta1 = 0.9;
  const beta2 = 0.999;
  const x = x0.slice();
  const m = new Array(x.length).fill(0);
  const v = new Array(x.length).fill(0);
  let evaluations = 1;
  let value = f(x);
  let step: OptimizerStep = { iteration: 0, value, x: x.slice(), evaluations };

  for (let iteration = 1; iteration <= maxIterations; iteration++) {
    const { gradient, evaluations: used } = grad(x);
    evaluations += used;

    for (let i = 0; i < x.length; i++) {
      m[i] = beta1 * m[i] + (1 - beta1) * gradient[i];
      v[i] = beta2 * v[i] + (1 - beta2) * gradient[i] ** 2;
      x[i] -= (rate * (m[i] / (1 - beta1 ** iteration))) / (Math.sqrt(v[i] / (1 - beta2 ** iteration)) + 1e-8);
    }

    const previous = value;
    value = f(x);
    evaluations++;
    step = { iteration, value, x: x.slice(), evaluations };
    yield step;

    if (Math.abs(previous - value) < (options.tolerance ?? 1e-10) && Math.hypot(...gradient) < 1e-6) break;
  }

  return step;
}

export function createOptimizer(
  name: OptimizerName,
  f: (x: number[]) => number,
  x0: number[],
  options: OptimizerOptions & { gradient?: (x: number[]) => { gradient: number[]; evaluations: number } } = {},
): Generator<OptimizerStep, OptimizerStep> {
  if (name === "param-shift" && options.gradient) return adamWithGradient(f, options.gradient, x0, options);
  if (name === "adam" || name === "param-shift") return adam(f, x0, options);
  if (name === "spsa") return spsa(f, x0, options);
  return nelderMead(f, x0, options);
}

/** Run to completion (tests, scripts). Returns the best point seen. */
export function minimize(
  name: OptimizerName,
  f: (x: number[]) => number,
  x0: number[],
  options: OptimizerOptions = {},
): OptimizerStep {
  const generator = createOptimizer(name, f, x0, options);
  let best: OptimizerStep | null = null;

  for (;;) {
    const next = generator.next();
    const step = next.value;
    if (!best || step.value < best.value) best = step;
    if (next.done) break;
  }

  return best!;
}
