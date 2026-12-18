// npm run seo:indexnow            tells search engines about every page in the live sitemap.
// npm run seo:indexnow -- /a /b   only about these pages (new or changed ones).
//
// IndexNow (https://www.indexnow.org) passes the list to Bing, which also feeds
// ChatGPT search and Copilot, and to Yandex, Naver, Seznam and others, so new
// pages are found in hours instead of weeks. Google doesn't use it: it reads
// the sitemap, which robots.txt names. Run it after a deploy that adds or
// changes public pages. The key is public by design: the file in public/
// proves the site is ours.
import { readdirSync, readFileSync } from "node:fs";

const SITE = (process.env.SITE_URL ?? "https://www.quantumlearnai.app").replace(/\/$/, "");
const publicDir = new URL("../public/", import.meta.url);
const keyFile = readdirSync(publicDir).find((name) => /^[0-9a-f]{32}\.txt$/.test(name));
if (!keyFile) throw new Error("No IndexNow key file (32 hex characters + .txt) in public/.");
const key = readFileSync(new URL(keyFile, publicDir), "utf8").trim();

async function sitemapUrls() {
  const response = await fetch(`${SITE}/sitemap.xml`);
  if (!response.ok) throw new Error(`Sitemap: HTTP ${response.status}`);
  return [...(await response.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
}

const paths = process.argv.slice(2);
const urls = paths.length ? paths.map((path) => `${SITE}${path.startsWith("/") ? path : `/${path}`}`) : await sitemapUrls();

// The key file must be live before engines will trust the list.
const check = await fetch(`${SITE}/${keyFile}`);
if (!check.ok || (await check.text()).trim() !== key) {
  throw new Error(`${SITE}/${keyFile} isn't serving the key yet. Deploy first.`);
}

// At most 10,000 addresses per request.
for (let start = 0; start < urls.length; start += 10000) {
  const urlList = urls.slice(start, start + 10000);
  const response = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(SITE).host, key, keyLocation: `${SITE}/${keyFile}`, urlList }),
  });
  // 200 and 202 both mean accepted.
  console.log(`${urlList.length} addresses: HTTP ${response.status} ${response.statusText}`);
  if (!response.ok) {
    console.log(await response.text());
    process.exitCode = 1;
  }
}
