// Route smoke test: opens every page as every demo role in a real browser and reports
// render errors, console errors and failed API calls (5xx). Needs the API (8000) and this app running.
//
//   node scripts/smoke.mjs [--base http://localhost:5173] [--api http://127.0.0.1:8000] [--role landlord] [--mobile]
//
// --mobile opens every page at 375x812 (a small phone) and also fails any page that scrolls sideways.
import { chromium } from "@playwright/test";
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
};
const BASE = arg("base", "http://localhost:5173");
const API = arg("api", "http://127.0.0.1:8000");
const ONLY = arg("role", null);
const MOBILE = process.argv.includes("--mobile");
const ROLES = ["super_admin", "organisation_admin", "landlord", "tenant", "support_worker", "maintenance_contractor"];
const COOKIE = "hmore_spa_demo_token";

const appDir = join(fileURLToPath(new URL("..", import.meta.url)), "src", "app");
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : name === "page.tsx" ? [full] : [];
  });
}
const patterns = walk(appDir).map((file) => {
  const parts = relative(appDir, file).split(sep).slice(0, -1).filter((p) => !/^\(.*\)$/.test(p));
  return "/" + parts.join("/");
});

async function demoLogin(role) {
  const res = await fetch(`${API}/api/v1/auth/demo/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ role }),
  });
  if (!res.ok) throw new Error(`demo login failed for ${role}: ${res.status}`);
  return (await res.json()).access_token;
}

// Real record ids for [param] routes, taken from the API as an organisation admin.
async function sampleIds() {
  const token = await demoLogin("organisation_admin");
  const get = async (path) => {
    try {
      const res = await fetch(`${API}/api/v1${path}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) return null;
      const body = await res.json();
      const first = Array.isArray(body) ? body[0] : body.items?.[0];
      return first?.id ?? null;
    } catch {
      return null;
    }
  };
  return {
    id: {
      "/dashboard/maintenance/[id]": await get("/maintenance?page_size=1"),
      "/dashboard/complaints/[id]": await get("/complaints?page_size=1"),
      "/dashboard/housing-applications/[id]": await get("/housing-applications?page_size=1"),
      "/dashboard/incidents/[id]": await get("/incidents?page_size=1"),
      "/properties/[id]": await get("/properties?page_size=1"),
      "/dashboard/community-directory/[id]": await get("/community-services/admin?page_size=1"),
      "/dashboard/community-directory/[id]/edit": await get("/community-services/admin?page_size=1"),
      "/dashboard/documents/[id]": await get("/documents?page_size=1"),
      "/dashboard/handovers/[handoverId]": await get("/handovers?page_size=1"),
      "/dashboard/caseload/[tenantId]": await get("/tenants?page_size=1"),
    },
  };
}

function resolve(pattern, ids) {
  if (!pattern.includes("[")) return { url: pattern, missing: false };
  const id = ids.id[pattern] ?? null;
  return { url: id ? pattern.replace(/\[[^\]]+\]/, id) : pattern, missing: !id };
}

// Runs in the page: reports content wider than the screen that is not inside its own scroll area.
function sidewaysOverflow() {
  const vw = document.documentElement.clientWidth;
  const doc = document.documentElement.scrollWidth;
  if (doc <= vw + 1) return null;
  const offenders = [];
  for (const el of document.body.querySelectorAll("*")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.right <= vw + 1) continue;
    let p = el.parentElement;
    let clipped = false;
    while (p && p !== document.body) {
      if (getComputedStyle(p).overflowX !== "visible") {
        clipped = true;
        break;
      }
      p = p.parentElement;
    }
    if (clipped) continue;
    const cls = typeof el.className === "string" ? el.className.split(" ").filter(Boolean).slice(0, 3).join(".") : "";
    offenders.push(`${el.tagName.toLowerCase()}${cls ? "." + cls : ""}@${Math.round(r.right)}`);
    if (offenders.length >= 3) break;
  }
  return { doc, vw, offenders };
}

const BAD_TEXT = /Something went wrong|Page not found|is not defined|Cannot read prop/i;
const ids = await sampleIds();
const browser = await chromium.launch();
const summary = [];
let failures = 0;

for (const role of ONLY ? [ONLY] : ROLES) {
  const token = await demoLogin(role);
  const context = await browser.newContext({ viewport: MOBILE ? { width: 375, height: 812 } : { width: 1280, height: 800 }, hasTouch: MOBILE, isMobile: MOBILE });
  await context.addCookies([{ name: COOKIE, value: token, url: BASE }]);
  const page = await context.newPage();
  let consoleErrors = [];
  let apiFailures = [];
  page.on("console", (m) => m.type() === "error" && !/REDIRECT|Failed to load resource/.test(m.text()) && consoleErrors.push(m.text().slice(0, 140)));
  page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message.slice(0, 140)}`));
  page.on("response", (r) => r.status() >= 500 && apiFailures.push(`${r.status()} ${new URL(r.url()).pathname}`));

  let ok = 0;
  let redirected = 0;
  let skipped = 0;
  const problems = [];
  for (const pattern of patterns) {
    const { url, missing } = resolve(pattern, ids);
    if (missing) {
      skipped++;
      continue;
    }
    consoleErrors = [];
    apiFailures = [];
    await page.goto(`${BASE}${url}`, { waitUntil: "load" });
    await page
      .waitForFunction(() => !document.querySelector('[role="status"] .animate-spin') && document.body.innerText.trim().length > 60, null, { timeout: 15000 })
      .catch(() => undefined);
    await page.waitForTimeout(300);
    const text = (await page.locator("body").innerText()).replace(/\s+/g, " ");
    const path = new URL(page.url()).pathname;
    if (path !== url) redirected++;
    // Detail pages use a sample record picked as an admin; other roles may not own it, so an error message there is correct.
    const scoped = pattern.includes("[") && !["super_admin", "organisation_admin"].includes(role);
    const bad = !scoped && BAD_TEXT.test(text) &&!/stays off until|Access denied|could not be loaded|Missing permission|Not found|not found for/.test(text);
    const overflow = MOBILE ? await page.evaluate(sidewaysOverflow) : null;
    if (bad || consoleErrors.length || apiFailures.length || text.length < 30 || overflow) {
      problems.push(`${url}: ${[bad ? text.slice(0, 80) : "", ...consoleErrors, ...apiFailures, text.length < 30 ? "blank page" : "", overflow ? `scrolls sideways (${overflow.doc}px wide on ${overflow.vw}px) via ${overflow.offenders.join(", ")}` : ""].filter(Boolean).join(" | ")}`);
    } else if (path === url) ok++;
  }
  failures += problems.length;
  summary.push({ role, ok, redirected, skipped, problems });
  await context.close();
}
await browser.close();

for (const s of summary) {
  console.log(`
${s.role}: ${s.ok} ok, ${s.redirected} permission redirects, ${s.skipped} skipped (no sample record), ${s.problems.length} problems`);
  for (const p of s.problems) console.log(`  - ${p}`);
}
process.exit(failures ? 1 : 0);
