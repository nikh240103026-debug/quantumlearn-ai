// npm run legal:check  lists what must be filled in before launch.
// npm run legal:sync   copies the legal texts to the mobile app.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const field = (text, name) => new RegExp(`${name}: ["']([^"']*)["']`).exec(text)?.[1] ?? "";
const mobile = new URL("../../quantumlearn-mobile/src/", import.meta.url);
const legal = read("../src/data/legal.ts");

if (process.argv[2] === "sync") {
  writeFileSync(new URL("data/legal.ts", mobile), legal);
  console.log("Copied. Keep src/lib/site.ts in the app the same too.");
} else {
  const site = read("../src/lib/site.ts");
  const problems = [];
  for (const name of ["operatorName", "operatorAddress", "courts", "grievanceOfficer"]) {
    if (!field(site, name)) problems.push(`Fill in ${name} in src/lib/site.ts`);
  }
  if (existsSync(new URL("data/legal.ts", mobile))) {
    const app = readFileSync(new URL("lib/site.ts", mobile), "utf8");
    if (readFileSync(new URL("data/legal.ts", mobile), "utf8").replace(/\r\n/g, "\n") !== legal) problems.push("The app has old legal texts: npm run legal:sync");
    for (const name of ["operatorName", "operatorAddress", "country", "courts", "grievanceOfficer", "grievancePhone", "grievanceEmail", "privacyEmail", "supportEmail", "securityEmail", "legalName", "policiesUpdated"]) {
      if (field(site, name) !== field(app, name)) problems.push(`${name} differs between the website and the app`);
    }
  }
  console.log(problems.length ? problems.map((text) => `- ${text}`).join("\n") : "Nothing missing in the files.");
  console.log(`\nCheck by hand: these mailboxes work and somebody reads them every day: ${["supportEmail", "privacyEmail", "securityEmail", "grievanceEmail"].map((name) => field(site, name)).join(", ")}`);
  process.exit(problems.length ? 1 : 0);
}
