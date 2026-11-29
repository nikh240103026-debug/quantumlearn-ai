import "server-only";

import { createHash } from "node:crypto";

/** Same input, same order, every time. */
export function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  return items
    .map((item, index) => ({
      item,
      key: createHash("sha256").update(`${seed}:${index}`).digest("hex"),
    }))
    .sort((a, b) => (a.key < b.key ? -1 : 1))
    .map(({ item }) => item);
}

/** Options in a fixed shuffled order, so the answer isn't always first or second. */
export function shuffledOptions(id: string, options: readonly string[], answer: number) {
  const order = seededShuffle(options.map((_, index) => index), id);
  return {
    options: order.map((index, position) => ({ id: "ABCD"[position], text: options[index] })),
    correct: "ABCD"[order.indexOf(answer)],
  };
}
