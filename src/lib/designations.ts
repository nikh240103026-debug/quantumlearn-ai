/**
 * What people can ask to be: the same names as the Approve buttons in the
 * admin app, so they get exactly what they asked for.
 */
export const ROLE_CHOICES = [
  { name: "Student", role: "student", help: "Learn, practise and earn certificates." },
  { name: "Tutor", role: "tutor", help: "For professors, faculty and teachers. Create classes and follow your students' progress." },
  { name: "Researcher", role: "researcher", help: "For people doing research. Researchers can't create classes." },
] as const;

export const ROLE_NAMES: Record<string, string> = {
  ...Object.fromEntries(ROLE_CHOICES.map((choice) => [choice.role, choice.name])),
  admin: "Administrator",
};

/** The choice with this name, or null if it isn't one. */
export function roleChoice(name: unknown) {
  return ROLE_CHOICES.find((choice) => choice.name === name) ?? null;
}
