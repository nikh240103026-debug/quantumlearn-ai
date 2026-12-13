/*
 * The lecture page's sections that the bar on the right can reach
 * (LectureShell). Plain module: the server page and client parts both use it.
 */

export type SectionId = "video" | "chapters" | "comments" | "notes" | "quiz" | "lab" | "about";

/** Props for a section the bar can reach: <section {...railTarget("quiz")}>. */
export const railTarget = (id: SectionId) => ({ id: `mc-${id}`, "data-rail": id });
