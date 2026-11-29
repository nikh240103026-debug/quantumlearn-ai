export const LANGUAGES = [
  { code: "hi", name: "Hindi", label: "हिन्दी" },
  { code: "bn", name: "Bengali", label: "বাংলা" },
  { code: "te", name: "Telugu", label: "తెలుగు" },
  { code: "ta", name: "Tamil", label: "தமிழ்" },
  { code: "mr", name: "Marathi", label: "मराठी" },
  { code: "es", name: "Spanish", label: "Español" },
  { code: "fr", name: "French", label: "Français" },
] as const;

export function languageName(code: unknown): string | null {
  return LANGUAGES.find((language) => language.code === code)?.name ?? null;
}

const TARGET = 2500;

/**
 * Splits Markdown into sections small enough to translate one at a time.
 * Never splits inside a code block or a $$ block.
 */
export function splitMarkdown(content: string): string[] {
  const parts: string[] = [];
  let current: string[] = [];
  let length = 0;
  let inCode = false;
  let inMath = false;

  const flush = () => {
    if (current.join("").trim()) parts.push(current.join("\n"));
    current = [];
    length = 0;
  };

  for (const line of content.replace(/\r/g, "").split("\n")) {
    const free = !inCode && !inMath;
    if (free && ((/^#{1,6} /.test(line) && length > TARGET / 2) || (line.trim() === "" && length > TARGET))) flush();

    current.push(line);
    length += line.length + 1;

    if (/^\s*(```|~~~)/.test(line)) inCode = !inCode;
    else if (!inCode && (line.match(/\$\$/g) ?? []).length % 2 === 1) inMath = !inMath;
  }
  flush();
  return parts;
}
