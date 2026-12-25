/*
 * End-to-end tests: npm run test:e2e
 *
 * Builds nothing and touches no real data. Build first against the stand-in
 * database, because its address is compiled into the site:
 *
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:5999 \
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=dummy npx next build
 *   npm run test:e2e
 *   npm run build        # back to the real settings
 *
 * Needs Chrome (set CHROME_PATH if it isn't in the usual place).
 */
const { spawn } = require("node:child_process");
const path = require("node:path");
const { createHmac } = require("node:crypto");
const { chromium } = require("playwright-core");

const ROOT = path.join(__dirname, "../..");
const PORT = 3458;
// E2E_BASE_URL=http://localhost:3460 uses a site and stand-in database that are already running.
const B = process.env.E2E_BASE_URL || `http://localhost:${PORT}`;
const DB = "http://127.0.0.1:5999";
const ID = "11111111-1111-4111-8111-111111111111";
const UID = "22222222-2222-4222-8222-222222222222";
const env = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: DB,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "dummy",
  SUPABASE_SERVICE_ROLE_KEY: "dummy",
  // The web admin console is off in production builds unless switched on,
  // and the mock admin has no two-factor app.
  ADMIN_WEB_ENABLED: "true",
  ADMIN_ALLOW_SINGLE_FACTOR: "true",
  // Not a real key, so no email is sent.
  BREVO_API_KEY: "not-a-real-key",
  EMAIL_FROM: "test@example.com",
  // Tests never call the real AI.
  GEMINI_API_KEY: "",
  CRON_SECRET: "test-secret",
  // A stand-in: no real payment service is contacted.
  RAZORPAY_API_URL: `${DB}/rzp`,
  RAZORPAY_KEY_ID: "test",
  RAZORPAY_KEY_SECRET: "test",
  RAZORPAY_WEBHOOK_SECRET: "hook",
};

const b64 = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + 7200;
const token = (aal) => [b64({ alg: "HS256", typ: "JWT" }), b64({ sub: UID, exp, aal, role: "authenticated", session_id: "44444444-4444-4444-8444-444444444444" }), "c2ln"].join(".");
const cookie = (aal) => ({
  name: "sb-127-auth-token",
  url: B,
  value:
    "base64-" +
    b64({
      access_token: token(aal),
      refresh_token: "r",
      token_type: "bearer",
      expires_in: 7200,
      expires_at: exp,
      user: { id: UID, email: "a@b.c", user_metadata: {}, app_metadata: {}, aud: "authenticated", created_at: "2025-01-01T00:00:00Z" },
    }),
});
const db = (pathname, body) => fetch(DB + pathname, { method: "POST", body: JSON.stringify(body ?? {}) }).then((r) => r.json());
const ctl = (state) => db("/ctl", state);

const tests = [];
const test = (name, run) => tests.push({ name, run });
function equal(actual, expected) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`expected ${e}, got ${a}`);
}

const api = (page, url, method = "GET", body) =>
  page.evaluate(
    async ([u, m, b]) => {
      const r = await fetch(u, { method: m, ...(b && { headers: { "content-type": "application/json" }, body: JSON.stringify(b) }) });
      return { status: r.status, body: await r.json().catch(() => null) };
    },
    [url, method, body],
  );

test("the dashboard shows today, insights, courses and every section", async ({ page }) => {
  await page.goto(B + "/dashboard");
  for (const text of [
    "Today",
    "Your week at a glance.",
    "How you learn, in numbers.",
    "Every course, one view.",
    "What's next on your calendar.",
    "A plan built from your own record.",
    "Your recent work and milestones.",
    "Inbox, saved work and tools.",
  ]) {
    await page.waitForSelector(`text=${text}`, { state: "attached" });
  }
  // The only lesson is done and the course has a final test.
  await page.waitForSelector("text=Final test unlocked: Fundamentals", { state: "attached" });
  equal(await page.locator("a:has-text('Take the final test')").first().getAttribute("href"), "/practice/assessment/quantum-fundamentals-final");
  // Section links jump within the page.
  equal(await page.locator("nav[aria-label='Dashboard sections'] a").count(), 8);
  // Nothing on the page links to the old broken deep links.
  equal(await page.locator("a[href*='?project='], a[href*='?resource='], a[href*='roadmap?chapter']").count(), 0);
});

test("signed-out visitors are sent to login", async ({ anonymous }) => {
  for (const p of ["/dashboard", "/notes", "/classes", "/admin", "/certificates"]) {
    await anonymous.goto(B + p);
    equal(new URL(anonymous.url()).pathname, "/login");
  }
});

test("signed-out visitors see the public lesson list instead of a sign-in wall for the roadmap and courses", async ({ anonymous }) => {
  for (const [p, what] of [["/roadmap", "Your learning roadmap"], ["/courses", "Enrolling in courses"]]) {
    await anonymous.goto(B + p);
    equal(new URL(anonymous.url()).pathname, "/lessons");
    await anonymous.waitForSelector(`text=${what}`);
    await anonymous.waitForSelector("a[href='/signup']:has-text('Sign up free')");
    // Log in comes back to the page they wanted.
    equal(await anonymous.locator("a:has-text('Log in')").last().getAttribute("href"), `/login?next=${encodeURIComponent(p)}`);
  }
});

test("dashboard numbers keep their real value when the page jumps past them", async ({ page }) => {
  await page.goto(B + "/dashboard");
  await page.waitForSelector("text=How you learn, in numbers.", { state: "attached" });
  // Jump straight past Insights, the way the section links do.
  await page.evaluate(() => document.getElementById("activity").scrollIntoView({ behavior: "instant" }));
  await page.waitForTimeout(800);
  const mastery = await page.evaluate(
    () => [...document.querySelectorAll("p")].find((p) => p.textContent === "Mastery profile").nextElementSibling.textContent,
  );
  const header = await page.evaluate(
    () => [...document.querySelectorAll("p")].find((p) => p.textContent === "Mastery").previousElementSibling.textContent,
  );
  equal(mastery, header);
  equal(header === "0%", false);
});

test("signup refuses under-18s", async ({ anonymous }) => {
  await anonymous.goto(B + "/signup");
  await anonymous.click("text=Got it");
  await anonymous.fill("#name", "Test");
  await anonymous.fill("#age", "17");
  await anonymous.click("button[type=submit]");
  await anonymous.waitForSelector("text=You must be 18 or older");
});

test("public pages load without page errors or policy violations", async ({ anonymous }) => {
  const problems = [];
  anonymous.on("pageerror", (e) => problems.push(e.message));
  anonymous.on("console", (m) => /Content Security Policy/i.test(m.text()) && problems.push(m.text()));
  for (const p of ["/", "/login", "/signup", "/about", "/help", "/pricing", "/status", "/accessibility", "/corrections", "/privacy", "/terms", "/quantum-lab", "/coding", "/practice", "/resources", "/lessons", "/lessons/entanglement", "/glossary", "/glossary/qubit", "/delete-account", "/masterclass", "/teachers"]) {
    const r = await anonymous.goto(B + p);
    equal([p, r.status()], [p, 200]);
    await anonymous.waitForTimeout(300);
    equal([p, await anonymous.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)], [p, false]);
  }
  equal(problems, []);
});

test("flashcards can be reviewed and added", async ({ page }) => {
  await page.goto(B + "/flashcards");
  await page.click("text=Show answer");
  await page.click("text=Remembered");
  await page.waitForSelector("text=Nothing to review");
  await page.fill("[aria-label=Question]", "Q");
  await page.fill("[aria-label=Answer]", "A");
  await page.click("text=Add card");
  await page.waitForSelector("text=1 to review");
});

test("chapter videos open from the roadmap and notes save with their time", async ({ page }) => {
  await page.goto(B + "/roadmap");
  // Both plate rows open in a new tab.
  equal(await page.getAttribute("#videos a[href='/videos/entanglement']", "target"), "_blank");
  // One premium plate per module, in bronze, gold and platinum batches.
  const premium = page.locator("#masterclass a[href='/masterclass?module=1#module-1']");
  equal(await premium.getAttribute("target"), "_blank");
  equal(await premium.textContent().then((t) => t.includes("Getting started and the maths toolkit") && t.includes("10 of 10 videos")), true);
  equal(await page.locator("#masterclass a[href^='/masterclass?module=']").count(), 14);
  // The last module has no videos yet.
  equal(await page.locator("#masterclass a[href='/masterclass?module=14#module-14'] >> text=Coming soon").count(), 1);
  for (const batch of ["Beginner batch", "Intermediate batch", "Advanced batch"]) equal(await page.locator(`#masterclass >> text=${batch}`).count(), 1);
  equal(await page.getAttribute("#masterclass a[href='/masterclass']", "target"), "_blank");
  equal(await page.locator("#masterclass >> text=Quantum Lab Masterclass").count(), 1);
  const [tab] = await Promise.all([page.context().waitForEvent("page"), page.click("#videos a[href='/videos/entanglement']")]);
  await tab.waitForURL("**/videos/entanglement");
  await tab.close();
  await page.goto(B + "/videos/entanglement");
  equal(await page.locator("ol[aria-label=Playlist] a").count(), 9);
  equal(await page.locator("a[href='/learn/entanglement']").count() > 0, true);
  await page.click("ol[aria-label=Playlist] a[href$=ZuvK-od647c]");
  await page.waitForSelector("iframe[src*='ZuvK-od647c']");
  await page.waitForSelector("iframe[src*='enablejsapi']");
  await page.waitForTimeout(4000);
  await page.keyboard.press("Escape");
  await page.locator("[aria-label='New note']").pressSequentially("first");
  equal(await page.inputValue("[aria-label='Note 1']"), "first");
  await page.keyboard.press("Enter");
  await page.locator("[aria-label='New note']").pressSequentially("second");
  await page.waitForSelector("p[role=status]:has-text('Saved')");
  equal((await db("/state")).videoNotes.entries.map((e) => e.text), ["first", "second"]);
  await page.reload();
  equal(await page.inputValue("[aria-label='Note 2']"), "second");
  await page.click("[aria-label='Delete note'] >> nth=0");
  await page.waitForTimeout(1500);
  equal((await db("/state")).videoNotes.entries.map((e) => e.text), ["second"]);
});

test("AI tutor starts a chat from a suggestion and keeps it in the history", async ({ page }) => {
  const sent = [];
  let list = [];
  await page.route("**/api/ai-tutor/conversations", (route) => route.fulfill({ json: { conversations: list } }));
  await page.route("**/api/ai-tutor/conversations/c1", (route) => route.fulfill({ json: { messages: [{ id: "u1", role: "user", content: "Why does measuring a qubit change it?" }, { id: "a1", role: "assistant", content: "Measurement gives $|0\rangle$ or $|1\rangle$." }] } }));
  await page.route("**/api/ai-tutor/chat", async (route) => {
    const body = route.request().postDataJSON();
    sent.push(body);
    await new Promise((done) => setTimeout(done, 400));
    const conversation = { id: "c1", title: sent[0].message.slice(0, 60), context_type: "general", context: {} };
    list = [{ ...conversation, created_at: "2026-11-26T10:00:00Z", updated_at: "2026-11-26T10:00:00Z" }];
    route.fulfill({ json: { conversation, userMessage: { id: "u" + sent.length, role: "user", content: body.message }, assistantMessage: { id: "a" + sent.length, role: "assistant", content: "A **qubit** is $x^2 + y^2 = 1$." } } });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(B + "/ai-tutor");
  await page.waitForSelector("canvas");
  await page.click("text=Why does measuring a qubit change it?");
  await page.waitForSelector("text=Thinking");
  await page.waitForSelector("ol[aria-label=Conversation] .katex");
  equal(sent[0].conversationId, null);
  await page.waitForSelector("aside >> text=Why does measuring a qubit change it?");
  await page.fill("[aria-label='Message the AI Tutor']", "And entanglement?");
  await page.keyboard.press("Enter");
  await page.waitForSelector("text=Copy answer >> nth=1", { state: "attached" }).catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll("ol[aria-label=Conversation] > li").length === 4);
  equal(sent[1].conversationId, "c1");
  equal(await page.locator("aside li").count(), 1);
  await page.click("header >> text=New chat");
  await page.waitForSelector("text=What shall we explore?");
  await page.click("aside >> text=Why does measuring");
  await page.waitForSelector("ol[aria-label=Conversation] .katex");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click("[aria-label='Open chat history']");
  await page.waitForSelector("[role=dialog] >> text=Why does measuring");
  await page.click("[role=dialog] >> text=New chat");
  await page.waitForSelector("text=What shall we explore?");
  equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
});

test("lesson notes save themselves", async ({ page }) => {
  await page.goto(B + "/learn/s1");
  await page.fill("[aria-label='My notes for this lesson']", "hello");
  await page.waitForSelector("text=Not saved yet");
  await page.waitForSelector("p[role=status]:has-text('Saved')");
});

test("students can't teach, review, moderate or open admin", async ({ page }) => {
  await ctl({ role: "student" });
  await page.goto(B + "/status");
  equal((await api(page, "/api/classes", "POST", { name: "x" })).status, 403);
  equal((await api(page, "/api/projects", "PATCH", { id: ID, status: "approved", feedback: "x" })).status, 403);
  equal((await api(page, "/api/admin/reviews", "PATCH", { id: ID, hidden: true })).status, 403);
  equal((await api(page, "/api/admin/errors")).status, 403);
  equal((await api(page, `/api/admin/users/${ID}/suspension`, "POST", { suspended: true, reason: "x" })).status, 403);
  equal((await api(page, "/api/projects", "POST", { courseId: ID, title: "t", url: "javascript:alert(1)", description: "d" })).status, 400);
});

test("answer keys never reach the browser", async ({ page }) => {
  await page.goto(B + "/status");
  const { body } = await api(page, "/api/assessment/quantum-fundamentals-final/questions");
  equal(body.data.length, 20);
  equal(body.data.some((q) => "correctAnswer" in q || "explanation" in q), false);
});

test("lesson quiz grades, explains, saves and offers flashcards", async ({ page }) => {
  await page.goto(B + "/learn/s1");
  const box = page.locator("section", { has: page.locator("text=Check your understanding") }).last();
  for (const group of await box.locator("fieldset").all()) await group.locator("label").first().click();
  await box.locator("text=Check answers").click();
  await box.locator("text=/of 3 right/").waitFor();
  const { quiz } = await db("/state");
  equal([quiz.total, quiz.attempts], [3, 1]);
  if (quiz.correct < 3) {
    await box.locator("text=Add missed to flashcards").click();
    await box.locator("text=Added to flashcards").waitFor();
  }
  const { body } = await api(page, "/api/lessons/entanglement/quiz");
  equal(body.questions.some((q) => "correct" in q || "explanation" in q), false);
});

test("a lesson can be read in another language", async ({ page }) => {
  await page.goto(B + "/learn/s1");
  await page.selectOption("select", "hi");
  await page.waitForSelector("text=namaste");
  await page.waitForSelector("text=Translated by AI");
  equal((await api(page, "/api/lessons/s1/translation?language=xx&part=0")).status, 400);
});

test("topic report and tutor accuracy pages load", async ({ page }) => {
  await page.goto(B + "/progress");
  await page.waitForSelector("text=Lesson One");
  await page.goto(B + "/admin/tutor-accuracy");
  await page.waitForSelector("text=Wrong in the newest check");
  await ctl({ role: "student" });
  equal((await api(page, "/api/admin/tutor-accuracy")).status, 403);
});

test("AI features fail politely when the AI is off", async ({ page }) => {
  await page.goto(B + "/status");
  equal((await api(page, "/api/flashcards/suggest", "POST", { slug: "entanglement" })).status, 503);
});

test("final test papers are random, stable, and refuse stale answers", async ({ page }) => {
  await page.goto(B + "/status");
  const url = "/api/assessment/quantum-fundamentals-final";
  const ids = async () => (await api(page, url + "/questions")).body.data.map((q) => q.id);
  const first = await ids();
  equal(await ids(), first);
  const answers = Object.fromEntries(first.map((id) => [id, "A"]));
  equal((await api(page, url + "/submit", "POST", { answers })).status, 200);
  const { lastAttempt } = await db("/state");
  equal(Object.values(lastAttempt.topic_results).reduce((sum, [, total]) => sum + total, 0), 20);
  if (JSON.stringify(await ids()) === JSON.stringify(first)) throw new Error("the paper did not change");
  equal((await api(page, url + "/submit", "POST", { answers })).status, 409);
});

test("lesson previews are public and described for search engines", async ({ anonymous }) => {
  await anonymous.goto(B + "/lessons/entanglement");
  // The site-wide organisation block is also on every page; find the lesson's own.
  const blocks = await anonymous.locator("script[type='application/ld+json']").allTextContents();
  const data = blocks.map((text) => JSON.parse(text)).find((block) => block["@type"] === "LearningResource");
  equal([data["@type"], data.name], ["LearningResource", "Lesson One"]);
  equal(await anonymous.locator("h1").count(), 1);
  const map = await fetch(B + "/sitemap.xml").then((r) => r.text());
  equal([map.includes("/lessons/entanglement"), map.includes("/glossary/qubit"), map.includes("/learn/")], [true, true, false]);
  equal((await anonymous.goto(B + "/glossary/not-a-term")).status(), 404);
});

test("learners join and leave the leaderboard by choice", async ({ page }) => {
  await ctl({ role: "student" });
  await page.goto(B + "/status");
  const join = (nickname) => api(page, "/api/leaderboard", "POST", { nickname });
  equal((await join("<b>x</b>")).status, 400);
  await page.goto(B + "/leaderboard");
  await page.fill("[aria-label=Nickname]", "Qubit Fan");
  await page.click("button:has-text('Join')");
  await page.waitForSelector("text=Qubit Fan (you)");
  equal((await api(page, "/api/leaderboard")).body.rows[0].userId, undefined);
  equal((await api(page, `/api/leaderboard?user=${ID}`, "DELETE")).status, 403);
  await page.click("text=Leave the leaderboard");
  await page.waitForSelector("text=Take part");
});

test("invitation links work", async ({ page }) => {
  await page.goto(B + "/invite");
  const link = await page.inputValue("[aria-label='Your invitation link']");
  if (!/\/signup\?ref=[A-Z0-9]{8}$/.test(link)) throw new Error(link);
});

test("reminders need the secret, and unsubscribing needs a press", async ({ anonymous }) => {
  equal((await fetch(B + "/api/cron/reminders")).status, 403);
  equal((await fetch(B + "/api/cron/reminders", { headers: { authorization: "Bearer wrong" } })).status, 403);

  const sign = createHmac("sha256", "dummy").update(`unsubscribe:${UID}`).digest("base64url");
  await anonymous.goto(`${B}/unsubscribe?u=${UID}&s=bad`);
  await anonymous.waitForSelector("text=This link isn't valid");
  await anonymous.goto(`${B}/unsubscribe?u=${UID}&s=${sign}`);
  equal((await db("/state")).settings.notification_preferences, undefined);
  await anonymous.click("button:has-text('Stop reminders')");
  await anonymous.waitForSelector("text=Reminders are off");
  equal((await db("/state")).settings.notification_preferences.study_reminders, false);
});

// Razorpay's checkout window, faked: it only remembers what it was asked to open.
const fakeRazorpay = (page) =>
  page.route("https://checkout.razorpay.com/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "window.Razorpay=function(o){this.on=function(){};this.open=function(){window.__rzp=o}}" }),
  );
const coupon = (fields) => ({ id: "77777777-7777-4777-8777-777777777777", amount_off_paise: null, percent_off: null, product_id: null, max_uses: null, ends_at: null, active: true, note: "", ...fields });

test("paying grants access once Razorpay confirms it", async ({ page }) => {
  await fakeRazorpay(page);
  await ctl({ coupons: [coupon({ code: "WELCOME20", percent_off: 20 })] });
  await page.goto(B + "/pricing");
  await page.click("a:has-text('Get Plus')");
  await page.waitForURL(`**/checkout/${ID}`);
  await page.waitForSelector("text=Pay ₹199");

  await page.click("text=Have a coupon code?");
  await page.fill("[aria-label='Coupon code']", "nope-code");
  await page.click("button:text-is('Apply')");
  await page.waitForSelector("text=That code isn't valid.");
  await page.fill("[aria-label='Coupon code']", "welcome20");
  await page.click("button:text-is('Apply')");
  const pay = page.locator("button:has-text('Pay ₹160')");
  await pay.waitFor();
  equal(await pay.isDisabled(), true);
  await page.check("input[type=checkbox]");
  await pay.click();
  await page.waitForFunction(() => window.__rzp);
  equal(await page.evaluate(() => [window.__rzp.key, window.__rzp.order_id, window.__rzp.amount]), ["test", "order_1", 16000]);
  equal([(await db("/state")).order.coupon_code, (await db("/state")).order.amount_paise], ["WELCOME20", 16000]);

  // The window saying "paid" proves nothing: the server asks Razorpay.
  await page.evaluate(() => window.__rzp.handler({ razorpay_payment_id: "pay_1", razorpay_order_id: "order_1", razorpay_signature: "x" }));
  await page.waitForSelector("text=Waiting for Razorpay", { timeout: 20_000 });
  equal((await db("/state")).order.status, "created");

  const raw = JSON.stringify({ event: "order.paid", payload: { order: { entity: { id: "order_1", receipt: ID } }, payment: { entity: { id: "pay_1", order_id: "order_1" } } } });
  const hook = (signature) => fetch(B + "/api/billing/webhook", { method: "POST", body: raw, headers: { "x-razorpay-signature": signature } }).then((r) => r.status);
  equal(await hook("bad"), 403);
  const signature = createHmac("sha256", "hook").update(raw).digest("hex");
  equal(await hook(signature), 200);
  equal((await db("/state")).order.status, "created");
  await ctl({ paid: true });
  equal(await hook(signature), 200);
  equal([(await db("/state")).order.status, (await db("/state")).order.payment_method], ["paid", "upi"]);

  await page.click("button:text-is('Check again')");
  await page.waitForSelector("text=Payment received");
  await page.click("[aria-label='Dismiss cookie notice']");
  await page.click("text=See receipt");
  await page.waitForSelector("text=not a tax invoice");
  await page.waitForSelector("text=/QL-\\d{4}-000042/");
  await page.waitForSelector("text=Coupon WELCOME20");

  await page.goto(`${B}/billing`);
  await page.waitForSelector("text=higher daily AI limit");
  await page.waitForSelector("text=WELCOME20: saved ₹39");
  await ctl({ role: "student" });
  equal((await api(page, "/api/admin/payments", "PATCH", { refund: ID })).status, 403);
  await ctl({ role: "admin" });
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(B + "/admin/payments");
  await page.click("button:text-is('Refund')");
  await page.click("button:text-is('Yes, refund')");
  await page.waitForSelector("button:text-is('Refund')", { state: "detached" });
  equal((await db("/state")).order.status, "refunded");
  await ctl({ coupons: [] });
});

test("a coupon for the whole price gives access without a payment", async ({ page }) => {
  await fakeRazorpay(page);
  await ctl({ coupons: [coupon({ code: "FREEPASS", percent_off: 100, max_uses: 5 })] });
  await page.goto(`${B}/checkout/${ID}`);
  await page.click("text=Have a coupon code?");
  await page.fill("[aria-label='Coupon code']", " freepass ");
  await page.click("button:text-is('Apply')");
  await page.check("input[type=checkbox]");
  await page.click("button:has-text('Get it free')");
  await page.waitForSelector("text=It's yours");
  const { order } = await db("/state");
  equal([order.status, order.amount_paise, order.discount_paise, order.payment_id, order.payment_method], ["paid", 0, 19900, null, "coupon"]);
  equal(await page.evaluate(() => Boolean(window.__rzp)), false);
  await ctl({ coupons: [] });
});

test("admins make coupon codes", async ({ page }) => {
  await ctl({ coupons: [] });
  await page.goto(B + "/admin/payments");
  await page.click("button:has-text('New coupon')");
  await page.fill("[aria-label=Code]", "launch-50");
  await page.fill("[aria-label='Discount value']", "50");
  await page.click("button:has-text('Make coupon')");
  await page.waitForSelector("text=Coupon made");
  const [made] = (await db("/state")).coupons;
  equal([made.code, made.percent_off, made.amount_off_paise, made.max_uses, made.ends_at, made.product_id], ["LAUNCH-50", 50, null, null, null, null]);
  equal((await api(page, "/api/admin/coupons", "POST", { code: "x", kind: "percent", value: 10 })).status, 400);
  equal((await api(page, "/api/admin/coupons", "POST", { code: "TOO-MUCH", kind: "percent", value: 101 })).status, 400);
  await ctl({ role: "student" });
  equal((await api(page, "/api/admin/coupons")).status, 403);
  await ctl({ role: "admin", coupons: [] });
});

test("support requests get answers", async ({ page }) => {
  await ctl({ role: "student" });
  await page.goto(B + "/support");
  await page.selectOption("select", "technical");
  await page.fill("[aria-label=Subject]", "Lab is slow");
  await page.fill("[aria-label=Message]", "<b>It hangs</b>");
  await page.click("button:has-text('Send')");
  await page.click("a:has-text('Lab is slow')");
  await page.waitForSelector("text=<b>It hangs</b>");
  equal((await api(page, "/api/admin/support")).status, 403);
  await ctl({ role: "admin" });
  await page.goto(B + "/admin/support");
  await page.click("button:has-text('Lab is slow')");
  await page.fill("[aria-label=Answer]", "Fixed now");
  await page.click("text=Send answer");
  await page.waitForSelector("text=QuantumLearn support");
  // The status is saved just after the answer shows; give it a moment.
  for (let i = 0; i < 20 && (await db("/state")).ticket.status !== "answered"; i++) await new Promise((done) => setTimeout(done, 100));
  equal((await db("/state")).ticket.status, "answered");
});

test("live classes open on time and record who joined", async ({ page }) => {
  await page.goto(`${B}/classes/${ID}`);
  const url = `/api/classes/${ID}/sessions`;
  const later = (minutes) => new Date(Date.now() + minutes * 60000).toISOString();
  const plan = (link, minutes) => api(page, url, "POST", { title: "Gates", startsAt: later(minutes), minutes: 60, url: link });
  for (const link of ["https://evil.example/x", "javascript:alert(1)", "https://zoom.us.evil.example/x", "http://meet.google.com/x"]) equal([link, (await plan(link, 60)).status], [link, 400]);
  equal((await plan("https://meet.google.com/abc", -5)).status, 400);
  equal((await plan("https://meet.google.com/abc", 600)).status, 200);
  equal((await api(page, `/api/sessions/${ID}`, "POST")).status, 403);
  if (JSON.stringify((await api(page, "/api/classes")).body).includes("meet.google")) throw new Error("the meeting link is visible early");
  equal((await plan("https://meet.google.com/abc", 10)).status, 200);
  await page.goto(B + "/classes");
  await page.click("button:text-is('Join') >> nth=-1");
  equal(await page.locator("text=Open meeting").getAttribute("href"), "https://meet.google.com/abc");
  equal((await db("/state")).attended, 1);
  await page.goto(`${B}/classes/${ID}`);
  await page.waitForSelector("text=1 of 1 joined");
});

test("a lab task in a class is checked on the server and shown to the teacher", async ({ page }) => {
  const gate = (gate, qubit, column, extra) => ({ gate, qubit, column, ...extra });
  const task = { v: 1, title: "Bell pair", goal: "Entangle q0 and q1.", qubits: 2, check: "state", reference: [gate("H", 0, 0), gate("X", 1, 1, { controls: [0] })], start: [], hints: [], explanation: "Entangled at last.", showSolution: false };
  const link = `${B}/quantum-lab#assignment=${Buffer.from(JSON.stringify(task)).toString("base64url")}`;
  await page.goto(`${B}/classes/${ID}`);
  equal((await api(page, `/api/classes/${ID}`, "POST", { kind: "lab", link: "https://example.com" })).status, 400);
  await page.fill("[aria-label='Assignment link from the Quantum Lab']", link);
  await page.click("button:text-is('Add task')");
  await page.waitForSelector("li:has-text('Lab: Bell pair')");

  // From here on, the same person as a learner in someone else's class.
  await ctl({ otherTeacher: true });
  await page.goto(B + "/classes");
  const href = await page.locator("a:has-text('Lab: Bell pair')").getAttribute("href");
  const url = `/api/classes/tasks/${href.split("/lab-task/")[1]}`;
  const seen = JSON.stringify((await api(page, url)).body);
  equal([seen.includes("Entangle q0"), seen.includes("controls"), seen.includes("at last")], [true, false, false]);

  await page.goto(B + href);
  const check = page.locator("button:text-is('Check my circuit') >> visible=true");
  await check.click();
  await page.waitForSelector("text=Not yet >> visible=true");
  equal((await api(page, url, "POST", { document: { qubits: 2, ops: task.reference } })).body.result.passed, true);
  await page.goto(B + "/classes");
  await page.waitForSelector("a:has-text('Lab: Bell pair') [aria-label='Done']");

  await ctl({ notMember: true });
  equal((await api(page, url)).status, 404);
  await ctl({ otherTeacher: false, notMember: false });
  await page.goto(`${B}/classes/${ID}`);
  await page.waitForSelector("text=/[12]\\/2 done/");
});

test("Coding says when the code server is asleep, and only then", async ({ page }) => {
  let engine = "ready";
  await page.route("**/api/coding/status", (route) => route.fulfill({ json: { engine, codeExecution: engine === "ready" ? "ready" : "unknown" } }));
  await page.goto(B + "/coding", { waitUntil: "networkidle" });
  equal(await page.locator("text=code server").count(), 0);

  engine = "starting";
  await page.clock.install();
  await page.goto(B + "/coding/challenges");
  await page.waitForSelector("text=usually ready in about 1 minute");
  await page.clock.runFor(85_000);
  await page.waitForSelector("text=taking longer than usual");
  engine = "ready";
  await page.clock.runFor(6_000);
  await page.waitForSelector("text=The code server is awake");
  await page.clock.runFor(8_000);
  await page.waitForSelector("text=The code server is awake", { state: "detached" });

  // It never wakes: we stop asking and offer to check again.
  engine = "starting";
  await page.goto(B + "/coding");
  await page.waitForSelector("text=usually ready in about 1 minute");
  await page.clock.runFor(205_000);
  await page.click("button:text-is('Check again')");
  await page.waitForSelector("text=usually ready in about 1 minute");
  engine = "ready";
  await page.clock.runFor(6_000);
  await page.waitForSelector("text=The code server is awake");
});

test("people ask for a role and an admin decides", async ({ page }) => {
  await ctl({ role: "student", roleRequest: null, otherRole: null });
  await page.goto(B + "/settings#profile");
  // The same choices as the admin app's Approve buttons, without the one they have.
  await page.waitForSelector("label:text-is('Tutor')");
  equal(await page.locator("input[name=designation]").evaluateAll((all) => all.map((one) => one.value)), ["Tutor", "Researcher"]);
  await page.click("label:text-is('Tutor')");
  await page.fill("[aria-label='College or company (optional)']", "Test Institute");
  await page.click("button:text-is('Send request')");
  await page.waitForSelector("text=You asked to be: Tutor");
  let { roleRequest } = await db("/state");
  equal([roleRequest.designation, roleRequest.organisation, roleRequest.status], ["Tutor", "Test Institute", "pending"]);

  // Asking again changes the open request.
  await page.goto(B + "/teachers");
  await page.click("label:text-is('Researcher')");
  await page.click("button:text-is('Send request')");
  await page.waitForSelector("text=You asked to be: Researcher");
  equal((await api(page, "/api/account/role-request", "POST", { designation: "admin" })).status, 400);
  equal((await api(page, "/api/account/role-request", "POST", { designation: "Student" })).status, 400);

  // Only an admin can answer, and an administrator's own role isn't changed here.
  const answer = (action) => api(page, `/api/admin/resource/roleRequests?action=${action}`, "POST", { id: ID });
  equal((await answer("approve_tutor")).status, 403);
  await ctl({ role: "admin" });
  equal((await answer("approve_tutor")).status, 409);
  ({ roleRequest } = await db("/state"));
  equal(roleRequest.status, "pending");

  await ctl({ roleRequest: { ...roleRequest, user_id: "33333333-3333-4333-8333-333333333333" } });
  equal((await answer("approve_tutor")).status, 200);
  const state = await db("/state");
  equal([state.roleRequest.status, state.roleRequest.granted_role, state.otherRole], ["approved", "tutor", "tutor"]);
  equal((await answer("decline")).status, 409);
  await ctl({ roleRequest: null, otherRole: null });
});

test("a new account is announced once, with the role chosen at sign-up", async ({ page }) => {
  await ctl({ newAccount: "Researcher", announced: false, role: "student", roleRequest: null });
  await page.goto(B + "/settings");
  // Sent after the page has its answer.
  let state;
  for (let tries = 0; tries < 40 && !state?.roleRequest; tries++) {
    await page.waitForTimeout(250);
    state = await db("/state");
  }
  await ctl({ newAccount: null });
  equal([state.announced, state.roleRequest?.designation, state.roleRequest?.status], [true, "Researcher", "pending"]);
  await ctl({ roleRequest: null });
});

test("teachers can ask for access for their college", async ({ page }) => {
  await page.goto(B + "/teachers");
  await page.click("button:text-is('Ask for my college')");
  await page.fill("[aria-label='College or school']", "Test Institute");
  await page.fill("[aria-label='Your position']", "Professor, Physics");
  await page.click("button:text-is('Send request')");
  await page.waitForSelector("text=College access request: we have it");
  equal((await db("/state")).ticket.subject, "College access request");
});

test("college managers see progress, students don't", async ({ page }) => {
  await page.goto(B + "/organization");
  await page.click("text=Open dashboard");
  await page.waitForSelector("text=1 of 5");
  const csv = await page.evaluate((u) => fetch(u).then((r) => r.text()), `/api/organizations/${ID}?format=csv`);
  equal(csv.includes("'=cmd()"), true);
  await ctl({ orgRole: "student" });
  equal((await api(page, `/api/organizations/${ID}`)).status, 404);
  equal((await api(page, "/api/organizations", "POST", { code: "ABCD2345" })).status, 400);
  await ctl({ orgRole: "manager" });
});

test("an LMS launch is checked and connects an account by choice", async ({ page, context }) => {
  const start = await fetch(`${B}/api/lti/login?iss=https://lms.example&login_hint=h`, { redirect: "manual" });
  const to = new URL(start.headers.get("location"));
  equal([to.origin, to.searchParams.get("prompt"), to.searchParams.get("response_mode")], ["https://lms.example", "none", "form_post"]);
  const state = to.searchParams.get("state");
  const cookies = start.headers.get("set-cookie").split(";")[0];
  const claim = "https://purl.imsglobal.org/spec/lti/claim/";
  const now = Math.floor(Date.now() / 1000);
  const { token: jwt } = await db("/lti-sign", {
    iss: "https://lms.example", aud: "client", sub: "lms-user", nonce: to.searchParams.get("nonce"), iat: now, exp: now + 300,
    [claim + "version"]: "1.3.0", [claim + "message_type"]: "LtiResourceLinkRequest", [claim + "deployment_id"]: "d1",
    [claim + "target_link_uri"]: "https://quantumlearnai.vercel.app/learn/entanglement",
  });
  const post = (headers) => fetch(B + "/api/lti/launch", { method: "POST", redirect: "manual", headers, body: new URLSearchParams({ id_token: jwt, state }) });
  equal((await post({})).status, 401);
  const done = await post({ cookie: cookies });
  equal([done.status, new URL(done.headers.get("location")).pathname], [303, `/lti/${ID}`]);
  equal((await post({ cookie: cookies })).status, 401);
  equal((await db("/state")).launch.target, "/learn/entanglement");

  // Another browser can't use the launch.
  await page.goto(`${B}/lti/${ID}`);
  await page.waitForSelector("text=This link has expired");
  const [name, value] = /(lti_launch_[^=]+)=([^;]+)/.exec(done.headers.get("set-cookie")).slice(1);
  await context.addCookies([{ name, value, url: B + "/api/lti" }]);
  await page.reload();
  equal((await db("/state")).ltiLink, null);
  await page.check("input[type=checkbox]");
  await page.click("button:has-text('Connect')");
  await page.waitForSelector("a:text-is('Open')");
  equal((await db("/state")).ltiLink.user_id, UID);
});

test("data download works", async ({ page }) => {
  await page.goto(B + "/status");
  const { status, body } = await api(page, "/api/account/export");
  equal([status, body.account.email], [200, "a@b.c"]);
});

test("admins with two-factor must pass it, everywhere", async ({ page, context }) => {
  await ctl({ mfa: true });
  await page.goto(B + "/admin/enrollments");
  equal(new URL(page.url()).pathname, "/two-factor");
  for (const name of ["errors", "courses", "overview", "resources"]) equal([name, (await api(page, `/api/admin/${name}`)).status], [name, 403]);
  await context.addCookies([cookie("aal2")]);
  await page.goto(B + "/admin/enrollments");
  equal(new URL(page.url()).pathname, "/admin/enrollments");
  for (const name of ["errors", "courses", "overview", "resources"]) equal([name, (await api(page, `/api/admin/${name}`)).status], [name, 200]);
});

test("recovery codes need two-factor to create and work once", async ({ page, context }) => {
  await ctl({ mfa: true });
  await page.goto(B + "/status");
  equal((await api(page, "/api/account/recovery-codes", "POST")).status, 403);
  await context.addCookies([cookie("aal2")]);
  const { body } = await api(page, "/api/account/recovery-codes", "POST");
  equal(body.codes.length, 8);

  await context.addCookies([cookie("aal1")]);
  equal((await api(page, "/api/account/recovery-codes", "PUT", { code: "AAAA-AAAA-AAAA-AAAA" })).status, 400);
  equal((await db("/state")).mfa, true);
  await page.goto(B + "/two-factor");
  await page.click("text=Lost your phone?");
  await page.fill("[aria-label='Recovery code']", body.codes[0].toLowerCase());
  await page.click("text=Use recovery code");
  await page.waitForURL("**/settings");
  equal(await db("/state").then(({ mfa, codes }) => ({ mfa, codes })), { mfa: false, codes: 0 });
  equal((await api(page, "/api/account/recovery-codes", "PUT", { code: body.codes[0] })).status, 400);
});

test("signed-in visitors skip the sign-in pages", async ({ page, anonymous }) => {
  await page.goto(B + "/login");
  equal(new URL(page.url()).pathname, "/dashboard");
  await page.goto(B + "/signup?next=/notes");
  equal(new URL(page.url()).pathname, "/notes");
  // Signed-out visitors still see the forms.
  await anonymous.goto(B + "/login");
  await anonymous.waitForSelector("text=Sign in to QuantumLearn");
});

test("two-factor can't be skipped after the password step", async ({ page, context }) => {
  await ctl({ mfa: true });
  // The browser's copy of the account lists the authenticator app (as after a real sign-in).
  const half = cookie("aal1");
  const session = JSON.parse(Buffer.from(half.value.slice(7), "base64url").toString());
  session.user.factors = [{ id: "f", status: "verified", factor_type: "totp" }];
  await context.addCookies([{ ...half, value: "base64-" + b64(session) }]);

  await page.goto(B + "/notes");
  equal([new URL(page.url()).pathname, new URL(page.url()).searchParams.get("next")], ["/two-factor", "/notes"]);
  await page.goto(B + "/login");
  equal(new URL(page.url()).pathname, "/two-factor");
  await page.waitForSelector("text=Open your authenticator app");
  // API routes refuse a password-only session too.
  equal((await api(page, "/api/account/export")).status, 403);

  await context.addCookies([cookie("aal2")]);
  await page.goto(B + "/notes");
  equal(new URL(page.url()).pathname, "/notes");
  equal((await api(page, "/api/account/export")).status, 200);
});

test("sign-in and sign-up forms check fields before sending", async ({ anonymous }) => {
  await anonymous.goto(B + "/login");
  await anonymous.click("button[type=submit]");
  await anonymous.waitForSelector("text=Enter your email address.");
  await anonymous.fill("#email", "not-an-email");
  await anonymous.click("button[type=submit]");
  await anonymous.waitForSelector("text=Enter a valid email address.");

  await anonymous.goto(B + "/signup");
  await anonymous.fill("#password", "abc");
  await anonymous.waitForSelector("text=Weak");
  await anonymous.click("button[type=submit]");
  await anonymous.waitForSelector("text=Enter your full name.");
  await anonymous.waitForSelector("text=Please confirm you are 18+ and agree to the terms.");
});

test("under-18s and unknown ages are stopped by the server", async ({ page }) => {
  await ctl({ age: 17, role: "student" });
  for (const p of ["/dashboard", "/learn/s1"]) {
    await page.goto(B + p);
    equal(new URL(page.url()).pathname, "/age-check");
  }
  equal((await api(page, "/api/classes")).status, 403);
  equal((await api(page, "/api/questions", "POST", { title: "t", description: "d" })).status, 403);
  equal((await api(page, "/api/flashcards/suggest", "POST", { slug: "entanglement" })).status, 403);
  equal((await api(page, "/api/age", "POST", { age: 30 })).status, 409);
  equal((await api(page, "/api/account/export")).status, 200);
  await ctl({ noAge: true });
  equal((await api(page, "/api/age", "POST", { age: 17 })).status, 400);
  await page.goto(B + "/dashboard");
  equal(new URL(page.url()).pathname, "/age-check");
  await page.fill("#age", "18");
  await ctl({ noAge: false, age: 18 });
  equal((await api(page, "/api/age")).body.status, "ok");
});

test("legal pages name the rules, and AI replies can be reported", async ({ anonymous, page }) => {
  for (const [p, text] of [["/privacy", "data fiduciary"], ["/terms", "not a degree"], ["/guidelines", "zero tolerance"], ["/grievance", "within 24 hours"]]) {
    await anonymous.goto(B + p);
    await anonymous.waitForSelector(`text=${text}`);
  }
  await page.goto(B + "/support");
  equal((await api(page, "/api/support", "POST", { subject: "x", category: "grievance", message: "m" })).status, 200);
  equal((await db("/state")).messages.some((m) => m.from_staff && m.body.startsWith("We received")), true);
});

test("error reports need this site or a signed-in app", async () => {
  const send = (headers) =>
    fetch(`${B}/api/errors`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ message: "x" }) }).then((r) => r.status);
  equal(await send({}), 403);
  equal(await send({ origin: "https://evil.example" }), 403);
  equal(await send({ origin: B }), 204);
  equal(await send({ authorization: `Bearer ${token("aal1")}` }), 204);
});

test("the Masterclass lists all lectures and plays one with chapters, quiz and lab", async ({ anonymous, page }) => {
  await anonymous.goto(B + "/masterclass");
  equal(await anonymous.locator("a[href^='/masterclass/L']").count() >= 150, true);
  // How many are published grows as videos are added.
  await anonymous.waitForSelector("text=/\\d+ of 150/");
  // The roadmap plates open a module by number, with its YouTube playlist.
  await anonymous.goto(B + "/masterclass?module=6#module-6");
  equal(await anonymous.locator("details#module-6[open]").count(), 1);
  equal(await anonymous.locator("details#module-1[open]").count(), 0);
  await anonymous.goto(B + "/masterclass?module=1");
  equal(await anonymous.getAttribute("details#module-1 a[href*='youtube.com/playlist']", "href"), "https://www.youtube.com/playlist?list=PLcmvcMBoU2Ig");
  await anonymous.click("a[href='/masterclass/L002']");
  // Signed-out visitors (and search engines) see what the lecture teaches, without the video, and the way to sign in.
  await anonymous.waitForURL("**/masterclass/L002");
  await anonymous.waitForSelector("text=What you will learn");
  equal(await anonymous.locator("iframe").count(), 0);
  equal(await anonymous.getAttribute("a:has-text('Sign in to watch')", "href"), "/login?next=%2Fmasterclass%2FL002");
  const ld = JSON.parse(await anonymous.locator("script[type='application/ld+json']").last().textContent());
  equal(ld["@graph"][0]["@type"], "LearningResource");
  equal(await anonymous.locator("meta[name=robots]").getAttribute("content").then((c) => c.startsWith("index")), true);
  await anonymous.click("a:has-text('Sign in to watch')");
  await anonymous.waitForURL((url) => url.pathname === "/login");

  await page.goto(B + "/masterclass/L001");
  // The table's L001 row is older than the built-in list, so the new upload plays.
  await page.waitForSelector("iframe[src*='892tgZos5FQ'][src*='enablejsapi']");
  equal(await page.locator("nav[aria-label=Chapters] button").count(), 12);
  equal(await page.locator("section[aria-labelledby=quiz] fieldset").count(), 5);
  await page.waitForSelector("text=Lab exercise");
  equal(await page.getAttribute("section[aria-labelledby=lab] a", "href"), "/quantum-lab?template=bell-state");
  equal(await page.locator("a[href='/masterclass/L002']").count() > 0, true);

  // A wrong quiz: score and which were wrong, never the key.
  for (let i = 0; i < 5; i++) await page.locator("section[aria-labelledby=quiz] fieldset").nth(i).locator("label").first().click();
  await page.click("text=Check answers");
  await page.waitForSelector("section[aria-labelledby=quiz] p[role=status]");
  const graded = await api(page, "/api/masterclass/L001/quiz", "POST", { answers: {} });
  equal([graded.status, graded.body.score, graded.body.passed, JSON.stringify(graded.body).includes("explanation")], [200, 0, false, false]);
  equal((await db("/state")).mcProgress.L001.quiz_attempts > 0, true);

  const lab = await api(page, "/api/masterclass/L001/lab", "POST", { answer: "Z" });
  equal(lab.body, { right: false });
  equal((await api(page, "/api/masterclass/L999/quiz")).status, 404);

  // The end of the video counts as watched.
  equal((await api(page, "/api/masterclass/L001/watched", "POST")).body, { saved: true });
  equal(Boolean((await db("/state")).mcProgress.L001.watched_at), true);
});

test("the lecture player is ours, and the side bar reaches every section, in full screen too", async ({ page }) => {
  page.on("dialog", (dialog) => dialog.accept());
  // A learner, not the team: no Team badge, and only their own comments to delete.
  await ctl({ role: "student" });
  try {
  // On phones the bar shows only in full screen, so it doesn't cover the page.
  await page.goto(B + "/masterclass/L001");
  equal(await page.locator("nav[aria-label='Lecture sections']").isVisible(), false);
  await page.setViewportSize({ width: 1280, height: 800 });
  // YouTube plays the video, with its own controls off; L001 is in the bronze batch.
  await page.waitForSelector("iframe[src*='892tgZos5FQ'][src*='controls=0'][src*='enablejsapi']");
  equal(await page.locator("main").getAttribute("style").then((style) => style.includes("--tier:#dc9f6a") || style.includes("--tier: #dc9f6a")), true);
  await page.waitForSelector("text=Bronze batch");
  await page.waitForSelector("button[aria-label='Play Why quantum computing?']");

  const bar = page.locator("nav[aria-label='Lecture sections']");
  equal(await bar.locator("button").evaluateAll((buttons) => buttons.map((b) => b.getAttribute("aria-label"))), [
    "Video", "Chapters", "Comments & doubts", "My notes", "Lecture quiz", "Lab exercise", "In this lecture",
  ]);
  await bar.locator("button[aria-label='Lab exercise']").click();
  await page.waitForFunction(() => {
    const box = document.getElementById("mc-lab").getBoundingClientRect();
    return box.top >= 0 && box.top < window.innerHeight / 2;
  });

  // A doubt at a moment of the video, a reply, and marking it answered.
  await bar.locator("button[aria-label='Comments & doubts']").click();
  // Before the migration runs, the team is told what to run.
  await ctl({ mcNoComments: true });
  await page.reload();
  await page.waitForSelector("#mc-comments >> text=aren't switched on yet");
  equal(await page.locator("#mc-comments >> text=20261203000000").count(), 0);
  await ctl({ role: null });
  await page.reload();
  await page.waitForSelector("#mc-comments >> text=20261203000000_masterclass_comments.sql");
  await ctl({ mcNoComments: false, role: "student" });
  await page.reload();
  await page.waitForSelector("#mc-comments >> text=No comments yet");
  await page.click("#mc-comments [role=radio]:has-text('Doubt')");
  // Typed the way a person does: click into the box, then type.
  await page.click("textarea[aria-label='Your doubt']");
  await page.keyboard.type("Why is the Bell state entangled?");
  equal(await page.inputValue("textarea[aria-label='Your doubt']"), "Why is the Bell state entangled?");
  await page.click("#mc-comments button[type=submit]:has-text('Ask')");
  const doubt = page.locator("article[aria-label='Doubt by Test User']");
  await doubt.locator("text=Why is the Bell state entangled?").waitFor();
  await doubt.locator("button:has-text('Reply')").click();
  await page.click("textarea[aria-label='Your reply']");
  await page.keyboard.type("Because it can't be written as a product.");
  await page.click("#mc-comments form button[type=submit]:has-text('Reply')");
  await page.waitForSelector("article[aria-label='Comment by Test User'] >> text=can't be written as a product");
  await doubt.locator("button:has-text('Mark answered')").click();
  await doubt.locator("button:has-text('Mark not answered')").waitFor();
  const stored = (await db("/state")).mcComments;
  equal([stored.length, stored[0].kind, Boolean(stored[0].resolved_at), stored[1].parent_id === stored[0].id], [2, "doubt", true, true]);
  // Nobody reports their own comment.
  equal(await doubt.locator("button:has-text('Report')").count(), 0);
  equal((await api(page, `/api/masterclass/comments/${stored[0].id}/report`, "POST")).status, 400);
  equal((await api(page, "/api/masterclass/L001/comments", "POST", { body: "x".repeat(1001) })).status, 400);
  equal((await api(page, "/api/masterclass/L001/comments", "POST", { body: "late", t: 99999 })).status, 400);
  equal((await api(page, "/api/masterclass/L099/comments", "POST", { body: "no video yet" })).status, 404);

  // Someone else's comment can be reported.
  await db("/mc-comment", { body: "Spam spam spam" });
  await page.reload();
  const other = page.locator("article", { hasText: "Spam spam spam" });
  await other.locator("button:has-text('Report')").click();
  await other.locator("button:has-text('Reported')").waitFor();
  equal(await other.locator("button:has-text('Delete')").count(), 0);

  // Full screen: the bar stays; a section drops down on the right, the rest stays out of sight.
  await page.evaluate(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press("f");
  await page.waitForSelector(".mc-shell[data-full]");
  await bar.locator("button[aria-label='Comments & doubts']").click();
  await page.waitForSelector(".mc-shell[data-panel=comments] .mc-panel-head >> text=Comments & doubts");
  equal(await page.locator("#mc-comments").isVisible(), true);
  equal(await page.locator("#mc-quiz").isVisible(), false);
  equal(await bar.locator("button[aria-label='Video']").count(), 0);
  await page.click("button[aria-label='Close Comments & doubts']");
  await page.waitForSelector(".mc-shell:not([data-panel])");
  await bar.locator("button[aria-label='My notes']").click();
  await page.waitForSelector(".mc-shell[data-panel=notes]");
  await page.keyboard.press("Escape");
  await page.waitForSelector(".mc-shell[data-full]:not([data-panel])");
  await page.keyboard.press("Escape");
  await page.waitForSelector(".mc-shell:not([data-full])");

  // The author deletes it, with its reply.
  await doubt.locator("button:has-text('Delete')").first().click();
  await doubt.waitFor({ state: "detached" });
  equal((await db("/state")).mcComments.map((c) => c.body), ["Spam spam spam"]);
  } finally {
    await ctl({ role: null });
    await page.setViewportSize({ width: 390, height: 844 });
  }
});

test("Masterclass lectures need the pass once it is on sale, except module 01", async ({ page }) => {
  const PASS = "33333333-3333-4333-8333-333333333333";
  // Nothing on sale: open to everyone.
  await page.goto(B + "/masterclass");
  equal((await api(page, "/api/masterclass/L011/quiz")).status, 200);
  await ctl({ mcSale: true, mcPass: false });
  try {
    // A premium lecture's video never reaches the page; pressing play offers the pass.
    await page.goto(B + "/masterclass/L011");
    await page.waitForSelector("text=Get the pass");
    equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    equal(await page.locator("iframe").count(), 0);
    equal((await page.content()).includes("youtube.com/watch"), false);
    await page.click("a[aria-label^='Unlock']");
    const box = page.locator("[role=dialog]");
    await box.locator("text=Unlock the Quantum Lab Masterclass").waitFor();
    equal(await box.locator(`a[href='/checkout/${PASS}']`).innerText(), "Get the pass · ₹999");
    await page.keyboard.press("Escape");
    await box.waitFor({ state: "detached" });
    equal((await api(page, "/api/masterclass/L011/quiz")).status, 402);
    equal((await api(page, "/api/masterclass/L011/quiz")).body.premium.kind, "masterclass");
    equal((await api(page, "/api/masterclass/L011/lab", "POST", { answer: "A" })).status, 402);
    equal((await api(page, "/api/masterclass/L011/watched", "POST")).body, { saved: false });
    equal((await api(page, "/api/masterclass/L001/quiz")).status, 200);

    // In the list, a premium lecture opens the box instead of the page.
    await page.goto(B + "/masterclass?module=2");
    await page.waitForSelector("text=Masterclass pass");
    await page.click("details#module-2 a[href='/masterclass/L011']");
    await box.locator(`a[href='/checkout/${PASS}']`).waitFor();
    equal(new URL(page.url()).pathname, "/masterclass");
    await box.locator("button[aria-label=Close]").click();
    await box.waitFor({ state: "detached" });
    // The free module still plays.
    await page.goto(B + "/masterclass?module=1");
    await page.click("details#module-1 a[href='/masterclass/L001']");
    await page.waitForURL("**/masterclass/L001");
    await page.waitForSelector("iframe[src*='enablejsapi']");

    // With the pass, everything opens.
    await ctl({ mcPass: true });
    await page.goto(B + "/masterclass/L011");
    await page.waitForSelector("iframe[src*='enablejsapi']");
    equal(await page.locator("text=Get the pass").count(), 0);
  } finally {
    await ctl({ mcSale: false, mcPass: false });
  }
});

test("Premium is offered on the home page, and Plus when the free AI runs out", async ({ anonymous, page }) => {
  // Only what is on sale: Plus here, then the Masterclass pass as well.
  await anonymous.goto(B + "/");
  const premium = anonymous.locator("section#premium");
  await premium.locator("h3", { hasText: "Plus month" }).waitFor();
  equal(await premium.locator(`a[href='/checkout/${ID}']`).count(), 1);
  equal(await premium.locator("h3", { hasText: "Masterclass pass" }).count(), 0);
  await ctl({ mcSale: true });
  try {
    await anonymous.reload();
    await premium.locator("h3", { hasText: "Masterclass pass" }).waitFor();
    // Pricing no longer promises every Masterclass video for free.
    await anonymous.goto(B + "/pricing");
    await anonymous.waitForSelector("text=Masterclass module 01, with its quizzes and labs");
  } finally {
    await ctl({ mcSale: false });
  }

  // Out of free AI questions: the box offers Plus, to a learner without it
  // (the payment test earlier bought it, so that order is set aside for now).
  const bought = (await db("/state")).order;
  const setOrder = (status) => fetch(`${DB}/rest/v1/orders?id=eq.${bought.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
  if (bought) await setOrder("refunded");
  await ctl({ aiLimited: true });
  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(B + "/ai-tutor");
    await page.fill("[aria-label='Message the AI Tutor']", "What is a qubit?");
    await page.keyboard.press("Enter");
    const box = page.locator("[role=dialog]");
    await box.locator("text=Get more from the AI tutor").waitFor();
    equal(await box.locator(`a[href='/checkout/${ID}']`).innerText(), "Get Plus · ₹199");
    await page.waitForSelector("text=You've used today's free AI questions");
  } finally {
    await ctl({ aiLimited: false });
    if (bought) await setOrder(bought.status);
    await page.setViewportSize({ width: 390, height: 844 });
  }
});

test("Premium and Premium Pro: offered side by side, AI limits by plan, and the members' look", async ({ page }) => {
  const PREMIUM = "88888888-8888-4888-8888-888888888888";
  const PRO = "99999999-9999-4999-8999-999999999999";
  // A learner without any plan: the payment test bought Plus, which counts as Premium Pro.
  const bought = (await db("/state")).order;
  const setOrder = (status) => fetch(`${DB}/rest/v1/orders?id=eq.${bought.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
  if (bought) await setOrder("refunded");
  await ctl({ tierSale: true, tier: null });
  try {
    // The home page offers both plans.
    await page.goto(B + "/");
    const premium = page.locator("section#premium");
    await premium.locator("h3", { hasText: "Premium Pro" }).waitFor();
    equal(await premium.locator(`a[href='/checkout/${PREMIUM}']`).innerText().then((t) => t.includes("Get Premium")), true);

    // A locked lecture offers both, Premium first; choosing Pro changes the button.
    await page.goto(B + "/masterclass/L011");
    await page.waitForSelector("text=Unlock this lecture with Premium");
    await page.click("a[aria-label^='Unlock']");
    const box = page.locator("[role=dialog]");
    equal(await box.locator("[role=radio]").count(), 2);
    equal(await box.locator(`a[href='/checkout/${PREMIUM}']`).innerText(), "Get Premium · ₹299");
    await box.locator("[role=radio]", { hasText: "Premium Pro" }).click();
    equal(await box.locator(`a[href='/checkout/${PRO}']`).innerText(), "Get Premium Pro · ₹799");
    await page.keyboard.press("Escape");

    // AI messages a day: 10 free, then 30 with Premium, 100 with Premium Pro; out of them, the next plan is offered.
    await ctl({ aiLimited: true });
    const ask = () => api(page, "/api/ai-tutor/chat", "POST", { message: "What is a qubit?" });
    let answer = await ask();
    equal([answer.status, answer.body.premium?.kind, (await db("/state")).lastAiLimit], [429, "premium", 10]);
    await ctl({ tier: "premium" });
    answer = await ask();
    equal([answer.status, answer.body.premium?.kind, (await db("/state")).lastAiLimit], [429, "pro", 30]);
    await ctl({ tier: "pro" });
    answer = await ask();
    equal([answer.status, answer.body.premium, (await db("/state")).lastAiLimit], [429, undefined, 100]);
    await ctl({ aiLimited: false });

    // Members: the bar, the home page and the dashboard wear the plan.
    await page.goto(B + "/");
    await page.waitForSelector("header[data-premium='pro']");
    equal(await page.locator("header .ql-nav-wordmark-premium").innerText(), "Pro");
    await page.waitForSelector("text=Welcome back to");
    await page.locator("section#premium >> text=You're on").waitFor();
    equal(await page.locator("section#premium h2").innerText().then((t) => t.includes("Premium Pro")), true);
    // The lecture plays for a member.
    await page.goto(B + "/masterclass/L011");
    await page.waitForSelector("iframe[src*='enablejsapi']");
    await page.goto(B + "/dashboard");
    await page.waitForSelector("a[href='/settings#billing'] >> text=Premium Pro");
  } finally {
    await ctl({ tierSale: false, tier: null, aiLimited: false });
    if (bought) await setOrder(bought.status);
  }
  // Nothing on sale: the old generous limit.
  await api(page, "/api/ai-tutor/chat", "POST", { message: "x" });
  equal((await db("/state")).lastAiLimit, 300);
});

test("admins add a lecture video with chapters", async ({ page }) => {
  await page.goto(B + "/admin/masterclass");
  const counter = page.locator("text=/[1-9]\\d* of 150 lectures published/");
  await counter.waitFor();
  const before = Number((await counter.innerText()).match(/(\d+) of 150/)[1]);
  // The very last lecture, which has no video yet.
  const row = page.locator("li", { hasText: "Where to go next" });
  await row.locator("text=Add video").click();
  await row.locator("[aria-label='YouTube link']").fill("https://www.youtube.com/watch?v=_TJu0Fov7cs&list=PLWso827Lsw6U");
  await row.locator("[aria-label=Length]").fill("7:49");
  await row.locator("[aria-label=Chapters]").fill(["Chapters", "0:00 Opening the Lab", "0:45 The layout in one look"].join("\n"));
  await row.locator("text=Save").click();
  await page.waitForSelector(`text=${before + 1} of 150 lectures published`);
  const saved = (await db("/state")).mcVideos.find((v) => v.code === "L150");
  equal([saved.youtube_id, saved.duration_seconds, saved.chapters.length], ["_TJu0Fov7cs", 469, 2]);
  equal((await api(page, "/api/admin/masterclass", "PUT", { code: "L150", youtube: "https://example.com/x" })).status, 400);
  equal((await api(page, "/api/admin/masterclass", "PUT", { code: "L999", youtube: "_TJu0Fov7cs" })).status, 400);
  equal((await api(page, "/api/admin/masterclass", "DELETE", { code: "L150" })).status, 200);
  equal((await db("/state")).mcVideos.length, 1);
  // Built-in videos show as published, and say so.
  await page.reload();
  await page.waitForSelector("li:has-text('A tour of the Quantum Lab') >> text=built in");
  // So does L001, whose old row predates the built-in list.
  await page.waitForSelector("li:has-text('Why quantum computing?') >> text=built in");
  // Comments to look after: the reported one, which the admin hides.
  const reported = page.locator("section[aria-labelledby=admin-comments] li", { hasText: "Spam spam spam" });
  await reported.waitFor();
  await reported.locator("button:has-text('Hide')").click();
  await reported.locator("text=Hidden").first().waitFor();
  equal(Boolean((await db("/state")).mcComments.find((c) => c.body === "Spam spam spam").hidden_at), true);
});

test("every admin console page loads without errors", async ({ page }) => {
  const problems = [];
  page.on("pageerror", (e) => problems.push(`${page.url()}: ${e.message}`));
  await page.goto(B + "/admin");
  const links = await page.locator("nav[aria-label=Admin] a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  equal(links.length > 25, true);
  for (const href of links) {
    await page.goto(B + href, { waitUntil: "networkidle" });
    await page.waitForSelector("main h1");
    const alerts = await page.locator("main [role=alert]").allTextContents();
    equal([href, alerts], [href, []]);
  }
  equal(problems, []);
  // Old addresses still lead somewhere useful.
  await page.goto(B + "/admin/practice-questions");
  equal(new URL(page.url()).pathname, "/admin/question-bank");
});

test("the account centre shows real state, saves preferences and refuses bad values", async ({ page }) => {
  await page.goto(B + "/settings");
  await page.waitForSelector("text=Security check-up");
  await page.waitForSelector("text=Turn on two-factor sign-in");
  await page.waitForSelector("text=Signed in on 3 devices");

  // Old links still open the right section.
  await page.goto(B + "/settings?tab=notifications");
  await page.waitForSelector("h1:has-text('Notifications')");
  await page.click("button[role=switch][aria-label='Achievements']");
  await page.waitForSelector("text=Saved.");
  const saved = (await db("/state")).settings.notification_preferences;
  equal([saved.achievements, saved.practice_results], [false, true]);

  // The server keeps what is stored, drops unknown keys and rejects bad values.
  const patch = (body) => api(page, "/api/account/profile", "PATCH", body);
  equal((await patch({ notification_preferences: { hacked: "<script>", practice_results: false } })).status, 200);
  const after = (await db("/state")).settings.notification_preferences;
  equal([after.achievements, after.practice_results, "hacked" in after], [false, false, false]);
  equal((await patch({ learning_preferences: { daily_goal_minutes: 2 } })).status, 400);
  equal((await patch({ ai_tutor_preferences: { language: "xx" } })).status, 400);
  equal((await patch({ privacy_settings: "public" })).status, 400);
  equal((await patch({ avatar_url: "https://tracker.example/pixel.png" })).status, 400);
  equal((await patch({ full_name: "" })).status, 400);
  equal((await api(page, "/api/account/username?u=a")).body.available, false);

  await page.goto(B + "/settings#learning");
  await page.click("button:has-text('45 min')");
  await page.waitForSelector("text=Saved.");
  equal((await db("/state")).settings.learning_preferences.daily_goal_minutes, 45);

  await page.goto(B + "/settings#delete");
  await page.waitForSelector("h1:has-text('Your data')");
  await page.waitForSelector("text=Delete your account");
  await ctl({ aiCleared: false });
});

test("changing the password or email, or deleting the account, needs the current password", async ({ page }) => {
  await page.goto(B + "/status");
  const password = (body) => api(page, "/api/account/password", "POST", body);
  equal((await password({ current: "Right-pass1", next: "weak" })).status, 400);
  equal((await password({ current: "Wrong-pass1", next: "Newpass12" })).status, 403);
  equal((await password({ current: "Newpass12", next: "Newpass12" })).status, 400);
  equal((await password({ current: "Right-pass1", next: "Newpass12" })).status, 200);
  const state = await db("/state");
  equal([state.lastPassword, state.events[0].event_type], ["Newpass12", "password_changed"]);

  const email = (body) => api(page, "/api/account/email", "POST", body);
  equal((await email({ current: "Right-pass1", email: "nope" })).status, 400);
  equal((await email({ current: "Right-pass1", email: "a@b.c" })).status, 400);
  equal((await email({ current: "Wrong-pass1", email: "new@b.co" })).status, 403);
  equal((await email({ current: "Right-pass1", email: "New@B.co" })).body, { pendingEmail: "new@b.co" });
  await page.goto(B + "/settings#security");
  await page.waitForSelector("text=Waiting for you to open the link sent to");

  const remove = (body) => api(page, "/api/account/delete", "DELETE", body);
  equal((await remove({ confirmation: "delete" })).status, 400);
  equal((await remove({ confirmation: "DELETE MY ACCOUNT" })).status, 400);
  equal((await remove({ confirmation: "DELETE MY ACCOUNT", password: "Wrong-pass1" })).status, 403);

  // A page can't invent entries in the activity list.
  await api(page, "/api/account/security", "POST", { event_type: "security_activity", metadata: { action: "two_factor_enabled" } });
  equal((await db("/state")).events[0].metadata.action, undefined);
});

test("devices can be signed out one at a time or all at once", async ({ page }) => {
  await page.goto(B + "/settings#devices");
  await page.waitForSelector("text=This device");
  await page.click("li:has-text('Safari on iPhone') >> text=Sign out");
  await page.click("[role=dialog] button:has-text('Sign out')");
  await page.waitForSelector("text=That device was signed out.");
  equal((await db("/state")).sessions, 2);
  equal(await page.locator("li:has-text('Safari on iPhone')").count(), 0);

  // This device signs out from the menu, not from the list.
  equal((await api(page, "/api/account/sessions", "DELETE", { id: "44444444-4444-4444-8444-444444444444" })).status, 400);
  equal((await api(page, "/api/account/sessions", "DELETE", { id: ID })).status, 404);

  await page.click("button:has-text('Sign out all others')");
  await page.click("[role=dialog] button:has-text('Sign out')");
  await page.waitForSelector("button:has-text('Sign out all others')", { state: "detached" });
  const state = await db("/state");
  equal([state.sessions, state.events[0].metadata.action], [1, "other_sessions_revoked"]);
  equal(await page.locator("button:has-text('Sign out all others')").count(), 0);
});

test("the profile saves and AI tutor history can be cleared", async ({ page }) => {
  await page.goto(B + "/settings#profile");
  await page.waitForSelector("text=Everything is saved.");
  await page.fill("input[autocomplete=name]", "Ada Lovelace");
  await page.waitForSelector("text=You have unsaved changes.");
  await page.click("button:has-text('Save changes')");
  await page.waitForSelector("text=Profile saved.");

  await page.goto(B + "/settings#ai");
  await page.waitForSelector("text=1 saved conversation");
  await page.click("button:has-text('Delete all')");
  await page.click("[role=dialog] button:has-text('Delete all')");
  await page.waitForSelector("text=1 conversation deleted.");
  equal((await db("/state")).aiCleared, true);
  await page.waitForSelector("text=No saved conversations");
  await ctl({ aiCleared: false });
});

test("search engines and AI assistants can find and read the site", async ({ anonymous }) => {
  // Crawlers are told what they may read, and AI ones are named.
  const robots = await fetch(B + "/robots.txt").then((r) => r.text());
  for (const text of ["User-Agent: *", "User-Agent: GPTBot", "User-Agent: ClaudeBot", "User-Agent: PerplexityBot", "Disallow: /settings", "Sitemap:"]) {
    equal([text, robots.includes(text)], [text, true]);
  }

  // The plain-text map for assistants lists the guides; the full file carries the steps.
  const llms = await fetch(B + "/llms.txt");
  const index = await llms.text();
  equal([llms.status, llms.headers.get("content-type").startsWith("text/markdown")], [200, true]);
  equal([index.startsWith("# QuantumLearn AI"), index.includes("/help/change-password"), index.includes("/quantum-lab")], [true, true, true]);
  const full = await fetch(B + "/llms-full.txt").then((r) => r.text());
  equal([full.includes("5. Press Change password."), full.includes("**Qubit**")], [true, true]);

  const map = await fetch(B + "/sitemap.xml").then((r) => r.text());
  equal([map.includes("/help/two-factor-sign-in"), map.includes("/help/delete-account"), map.includes("/settings")], [true, true, false]);

  // Every guide is a real link in the Help Centre's HTML, without running scripts.
  const html = await fetch(B + "/help").then((r) => r.text());
  equal(new Set(html.match(/href="\/help\/[a-z-]+"/g)).size >= 30, true);
  equal(html.includes('rel="canonical" href="https://'), true);

  // A guide page answers its question in the HTML and describes its steps to machines.
  const guide = await fetch(B + "/help/change-password");
  const page = await guide.text();
  equal([guide.status, page.includes("<title>How do I change my password?"), page.includes("Press Change password.")], [200, true, true]);
  equal(/rel="canonical" href="[^"]+\/help\/change-password"/.test(page), true);
  await anonymous.goto(B + "/help/change-password");
  const blocks = (await anonymous.locator("script[type='application/ld+json']").allTextContents()).map((text) => JSON.parse(text));
  const types = blocks.flatMap((block) => (block["@graph"] ?? [block]).map((item) => [item["@type"]].flat().join("+")));
  for (const type of ["HowTo", "FAQPage", "BreadcrumbList", "WebSite", "Organization+EducationalOrganization"]) equal([type, types.includes(type)], [type, true]);
  equal(blocks.flatMap((block) => block["@graph"] ?? []).find((item) => item["@type"] === "HowTo").step.length, 5);
  equal((await fetch(B + "/help/not-a-guide")).status, 404);

  // The home page says what the product is, and pages share a preview image.
  await anonymous.goto(B + "/");
  const home = (await anonymous.locator("script[type='application/ld+json']").allTextContents()).flatMap((text) => JSON.parse(text)["@graph"] ?? []);
  equal(home.some((item) => item["@type"] === "WebApplication") && home.some((item) => item["@type"] === "FAQPage"), true);
  equal((await anonymous.locator("meta[property='og:image']").getAttribute("content")).includes("/opengraph-image"), true);
  equal((await fetch(B + "/opengraph-image")).headers.get("content-type"), "image/png");

  // Searching the Help Centre finds the right guide first.
  await anonymous.goto(B + "/help");
  await anonymous.fill("#help-search", "delete account");
  await anonymous.waitForSelector("a[href='/help/delete-account']");
  equal(await anonymous.locator("ul a[href^='/help/']").first().getAttribute("href"), "/help/delete-account");
});

test("security headers are set", async () => {
  const { headers } = await fetch(B);
  for (const name of ["content-security-policy", "x-frame-options", "x-content-type-options", "referrer-policy"]) equal([name, headers.has(name)], [name, true]);
});

async function waitFor(url) {
  for (let i = 0; i < 60; i++) {
    try {
      await fetch(url);
      return;
    } catch {
      await new Promise((done) => setTimeout(done, 500));
    }
  }
  throw new Error(`${url} did not start`);
}

(async () => {
  const children = [];
  let failed = 0;
  let browser;
  // E2E_ONLY=dashboard runs only the tests whose name contains it.
  const only = process.env.E2E_ONLY;
  const chosen = only ? tests.filter((t) => t.name.includes(only)) : tests;
  try {
    if (!process.env.E2E_BASE_URL) children.push(spawn(process.execPath, [path.join(__dirname, "mock-supabase.cjs")], { stdio: "ignore" }));
    if (!process.env.E2E_BASE_URL) children.push(spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(PORT)], { cwd: ROOT, env, stdio: "ignore" }));
    await waitFor(DB + "/state");
    await waitFor(B + "/robots.txt");
    browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });

    for (const { name, run } of chosen) {
      await ctl({ mfa: false, role: "admin", age: 20, noAge: false });
      const viewport = { width: 390, height: 844 };
      const context = await browser.newContext({ viewport });
      await context.addCookies([cookie("aal1")]);
      const other = await browser.newContext({ viewport });
      const [page, anonymous] = [await context.newPage(), await other.newPage()];
      for (const p of [page, anonymous]) p.setDefaultTimeout(10_000);
      try {
        await run({ page, context, anonymous });
        console.log("PASS", name);
      } catch (error) {
        failed++;
        console.log("FAIL", name, "\n    ", String(error.message).split("\n").slice(0, process.env.E2E_VERBOSE ? 30 : 4).join("\n     "));
      }
      await context.close();
      await other.close();
    }
  } finally {
    await browser?.close();
    for (const child of children) child.kill();
  }
  console.log(failed ? `${failed} FAILED` : `ALL ${chosen.length} PASSED`);
  process.exit(failed ? 1 : 0);
})();
