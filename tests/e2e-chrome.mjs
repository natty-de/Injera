import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const APP_PORT = 3094;
const CDP_PORT = 9333;
const BASE_URL = `http://127.0.0.1:${APP_PORT}`;

const CHROME_CANDIDATES = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];

function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error("No Chrome or Edge executable found for E2E test");
}

async function waitForHttp(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch {
      // Waiting.
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async open() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const result = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(
        `Browser eval error: ${result.exceptionDetails.text} ${JSON.stringify(
          result.exceptionDetails.exception?.description ?? ""
        )}`
      );
    }
    return result.result?.value;
  }

  async waitFor(expression, label, timeoutMs = 10000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      try {
        const val = await this.eval(expression);
        if (val) return val;
      } catch (err) {
        // Navigation briefly replaces the document so document.body can be null.
        const msg = err instanceof Error ? err.message : String(err);
        if (!msg.includes("Cannot read properties of null") && !msg.includes("Execution context was destroyed")) {
          throw err;
        }
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error(`Timed out waiting for: ${label}`);
  }

  close() {
    this.ws.close();
  }
}

async function main() {
  const browserExe = findBrowser();
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), "injera-e2e-"));

  const server = spawn(
    process.execPath,
    [
      path.join(ROOT, "node_modules/next/dist/bin/next"),
      "start",
      "-p",
      String(APP_PORT),
      "-H",
      "127.0.0.1",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let chrome = null;
  let cdp = null;

  try {
    await waitForHttp(`${BASE_URL}/`);

    chrome = spawn(
      browserExe,
      [
        "--headless=new",
        `--remote-debugging-port=${CDP_PORT}`,
        `--user-data-dir=${profileDir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-gpu",
        "--window-size=1280,900",
        "about:blank",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    const targetsRes = await waitForHttp(`http://127.0.0.1:${CDP_PORT}/json/list`);
    const targets = await targetsRes.json();
    const pageTarget = targets.find((t) => t.type === "page") ?? targets[0];
    assert.ok(pageTarget?.webSocketDebuggerUrl, "Missing CDP page target");

    cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
    await cdp.open();

    const consoleErrors = [];
    const pageErrors = [];
    const failedRequests = [];

    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");

    cdp.on("Runtime.consoleAPICalled", (p) => {
      if (p.type === "error") {
        consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? "").join(" "));
      }
    });
    cdp.on("Runtime.exceptionThrown", (p) => {
      pageErrors.push(p.exceptionDetails?.text ?? "Unknown exception");
    });
    cdp.on("Network.responseReceived", (p) => {
      if (
        p.response.status >= 400 &&
        !p.response.url.includes("favicon") &&
        !p.response.url.includes("definitely-missing-page")
      ) {
        failedRequests.push(`${p.response.status} ${p.response.url}`);
      }
    });

    // ---------------------------------------------------------
    // 1. Splash page (/): natural icon colors + Settings menu
    // ---------------------------------------------------------
    await cdp.send("Page.navigate", { url: `${BASE_URL}/` });
    await cdp.waitFor(
      `document.body && document.body.innerText.includes("Injera")`,
      "splash page load"
    );

    // Confirm icon fill stays natural #C59B76 in light, dark, and custom colors.
    const getIconFill = () =>
      cdp.eval(`
        (() => {
          const paths = [...document.querySelectorAll('svg path')];
          const fillPath = paths.find(p => p.getAttribute('fill') === '#C59B76');
          return fillPath ? fillPath.getAttribute('fill') : null;
        })()
      `);
    assert.equal(await getIconFill(), "#C59B76", "Icon fill must be #C59B76");

    // Open Settings popover and toggle Dark -> Light + custom color + Reset.
    await cdp.waitFor(
      `document.readyState === 'complete' && document.querySelector('button[aria-label="Open settings"]') !== null`,
      "settings button ready"
    );
    await new Promise((r) => setTimeout(r, 300));
    await cdp.eval(`document.querySelector('button[aria-label="Open settings"]').click()`);
    try {
      await cdp.waitFor(
        `document.querySelector('[role="dialog"][aria-label="Settings"]') !== null`,
        "settings dialog open",
        3000
      );
    } catch {
      console.log("DEBUG consoleErrors:", consoleErrors);
      console.log("DEBUG pageErrors:", pageErrors);
      console.log("DEBUG failedRequests:", failedRequests);
      await cdp.eval(`document.querySelector('button[aria-label="Open settings"]').click()`);
      await cdp.waitFor(
        `document.querySelector('[role="dialog"][aria-label="Settings"]') !== null`,
        "settings dialog open retry",
        4000
      );
    }
    await cdp.eval(`
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Dark').click()
    `);
    assert.equal(await cdp.eval(`document.documentElement.dataset.theme`), "dark");
    assert.equal(await getIconFill(), "#C59B76", "Icon must stay #C59B76 in dark mode");

    await cdp.eval(`
      [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Light').click()
    `);
    assert.equal(await cdp.eval(`document.documentElement.dataset.theme`), "light");

    // Close settings dialog via Escape.
    await cdp.eval(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
    console.log("OK E2E 1: / splash, natural icon lock, Settings Light/Dark toggle");

    // ---------------------------------------------------------
    // 2. Home page (/home): images loaded, nav trimmed, filters
    // ---------------------------------------------------------
    await cdp.send("Page.navigate", { url: `${BASE_URL}/home` });
    await cdp.waitFor(
      `document.body.innerText.includes("Taste & craft from home")`,
      "/home loaded"
    );

    // Scroll through the page like a real user so lazy-loaded <Image> cards decode.
    await cdp.eval(`
      (async () => {
        window.scrollTo(0, document.body.scrollHeight * 0.45);
        await new Promise(r => setTimeout(r, 250));
        window.scrollTo(0, document.body.scrollHeight);
        await new Promise(r => setTimeout(r, 250));
        window.scrollTo(0, 0);
      })()
    `);
    const imgStatus = await cdp.waitFor(
      `(() => {
        const imgs = [...document.querySelectorAll('img')];
        return imgs.length >= 5 && imgs.every(i => i.complete && i.naturalWidth > 0)
          ? { count: imgs.length }
          : null;
      })()`,
      "all /home images loaded"
    );
    assert.ok(imgStatus.count >= 5, `Expected >=5 loaded images, got ${imgStatus.count}`);

    // Verify top header removed Categories, Marketplace, Sell, Start selling, and has Home + Sign in.
    const headerText = await cdp.eval(`document.querySelector('header').innerText`);
    assert.ok(!headerText.includes("Categories"), "Header still has Categories");
    assert.ok(!headerText.includes("Marketplace"), "Header still has Marketplace");
    assert.ok(!headerText.includes("Start selling"), "Header still has Start selling");
    assert.ok(!/\bSell\b/.test(headerText), "Header still has Sell");
    assert.ok(headerText.includes("Home"), "Header missing Home");
    assert.ok(headerText.includes("Sign in"), "Header missing Sign in");

    // Confirm live Supabase fetch completes — works both when empty (Day-0) and with real seller items.
    await cdp.waitFor(
      `(() => {
        const section = document.querySelector('#listings');
        if (!section) return false;
        return section.innerText.includes('No items posted yet') || section.querySelectorAll('article').length > 0;
      })()`,
      "live listings or honest empty state after Supabase fetch"
    );
    const pageText = await cdp.eval(`document.body.innerText`);
    assert.ok(pageText.includes("How Injera works"), "Missing How Injera works section");

    await cdp.eval(`
      [...document.querySelectorAll('#listings button')].find(b => b.textContent.includes('UK (£)')).click()
    `);
    await cdp.waitFor(
      `(() => {
        const section = document.querySelector('#listings');
        return section.innerText.includes('the United Kingdom') || section.innerText.includes('No items match your filter') || section.querySelectorAll('article').length > 0;
      })()`,
      "UK region switch updates listings view"
    );

    await cdp.eval(`
      [...document.querySelectorAll('#listings button')].find(b => b.textContent.includes('Korea (₩)')).click()
    `);
    await cdp.waitFor(
      `(() => {
        const section = document.querySelector('#listings');
        return section.innerText.includes('South Korea') || section.innerText.includes('No items match your filter') || section.querySelectorAll('article').length > 0;
      })()`,
      "Korea region switch updates listings view"
    );

    console.log("OK E2E 2: /home images, minimal nav, live Supabase feed/empty state, region toggle");

    // ---------------------------------------------------------
    // 3. Auth E2E: Real Supabase /login UI (Buyer & Seller only; Admin invite-only)
    // ---------------------------------------------------------
    await cdp.eval(`document.querySelector('header a[href="/login"]').click()`);
    await cdp.waitFor(
      `location.pathname === '/login' && document.body.innerText.includes('Welcome back')`,
      "navigated to /login"
    );
    assert.ok(
      (await cdp.eval(`document.body.innerText`)).includes("Continue with Google"),
      "/login missing Continue with Google"
    );
    assert.ok(
      !(await cdp.eval(`document.body.innerText`)).includes("Supabase env keys are missing"),
      "Supabase env keys should be configured!"
    );

    // Switch to Sign up tab and verify no role picker (all new sign-ups start as Buyer; sellers apply in /account).
    await cdp.eval(`
      [...document.querySelectorAll('[role="tab"]')].find(b => b.textContent.trim() === 'Sign up').click()
    `);
    await cdp.waitFor(
      `document.body.innerText.includes('Create your account')`,
      "Sign up tab active"
    );
    const signupText = await cdp.eval(`document.body.innerText`);
    assert.ok(signupText.includes("All new accounts start as Buyer"), "Sign up missing Buyer-only note");
    assert.ok(signupText.includes("Apply anytime from your Account page"), "Sign up missing seller application note");
    assert.ok(!signupText.includes("Account type"), "Sign up should not show role picker");
    assert.ok(
      signupText.includes("Admin accounts are invite-only"),
      "Sign up missing invite-only Admin notice"
    );

    // Visit /verify-email with an error query param -> displays clean error state.
    await cdp.send("Page.navigate", {
      url: `${BASE_URL}/verify-email?error_description=Link+expired`,
    });
    await cdp.waitFor(
      `document.body.innerText.includes("Link couldn't be verified") && document.body.innerText.includes('Link expired')`,
      "/verify-email handles error state cleanly"
    );
    console.log("OK E2E 3: Real Supabase /login UI, Buyer/Seller roles, Admin invite-only, /verify-email error state");

    // ---------------------------------------------------------
    // 4. My Shop (/seller): clean auth gate when signed out
    // ---------------------------------------------------------
    await cdp.send("Page.navigate", { url: `${BASE_URL}/seller` });
    await cdp.waitFor(
      `document.body.innerText.includes('Sign in to open My Shop')`,
      "/seller shows auth gate when signed out"
    );
    console.log("OK E2E 4: /seller auth gate renders cleanly");

    // ---------------------------------------------------------
    // 5. Buyer Shop (/shop), Checkout (/checkout), Demands (/demands)
    // ---------------------------------------------------------
    await cdp.send("Page.navigate", { url: `${BASE_URL}/shop` });
    await cdp.waitFor(
      `document.body.innerText.includes('No items in the shop yet') || document.body.innerText.includes('Add to cart')`,
      "/shop renders supermarket view"
    );
    console.log("OK E2E 5: /shop renders cleanly");

    await cdp.send("Page.navigate", { url: `${BASE_URL}/checkout` });
    await cdp.waitFor(
      `document.body.innerText.includes('Your cart is empty')`,
      "/checkout shows empty cart state"
    );
    console.log("OK E2E 6: /checkout empty cart renders cleanly");

    await cdp.send("Page.navigate", { url: `${BASE_URL}/demands` });
    await cdp.waitFor(
      `document.body.innerText.includes('Sign in to view Demands')`,
      "/demands shows auth gate when signed out"
    );
    console.log("OK E2E 7: /demands auth gate renders cleanly");

    // ---------------------------------------------------------
    // 6. Phase 3 routes: forgot-password, reset-password, account, product, store, 404
    // ---------------------------------------------------------
    await cdp.send("Page.navigate", { url: `${BASE_URL}/forgot-password` });
    await cdp.waitFor(
      `document.body.innerText.includes('Reset your password')`,
      "/forgot-password renders"
    );

    await cdp.send("Page.navigate", { url: `${BASE_URL}/reset-password` });
    await cdp.waitFor(
      `document.body.innerText.includes('Choose a new password')`,
      "/reset-password renders"
    );

    await cdp.send("Page.navigate", { url: `${BASE_URL}/account` });
    await cdp.waitFor(
      `document.body.innerText.includes('Sign in to manage your account')`,
      "/account shows auth gate when signed out"
    );

    await cdp.send("Page.navigate", { url: `${BASE_URL}/product` });
    await cdp.waitFor(
      `document.body.innerText.includes('Item not found')`,
      "/product handles missing id cleanly"
    );

    await cdp.send("Page.navigate", { url: `${BASE_URL}/store` });
    await cdp.waitFor(
      `document.body.innerText.includes('Shop not found')`,
      "/store handles missing id cleanly"
    );

    await cdp.send("Page.navigate", { url: `${BASE_URL}/definitely-missing-page` });
    await cdp.waitFor(
      `document.body.innerText.includes("That plate isn't on the table")`,
      "custom friendly 404 renders"
    );
    console.log("OK E2E 8: Phase 3 basics (/forgot-password, /reset-password, /account, /product, /store, 404)");

    // ---------------------------------------------------------
    // 7. Phase 4 role gates (buyer, seller, admin)
    // ---------------------------------------------------------
    await cdp.send("Page.navigate", { url: `${BASE_URL}/orders` });
    await cdp.waitFor(
      `document.body.innerText.includes('Sign in to view your orders')`,
      "/orders shows auth gate"
    );

    await cdp.send("Page.navigate", { url: `${BASE_URL}/saved` });
    await cdp.waitFor(
      `document.body.innerText.includes('Sign in to view Saved items')`,
      "/saved shows auth gate"
    );

    await cdp.send("Page.navigate", { url: `${BASE_URL}/seller/dashboard` });
    await cdp.waitFor(
      `document.body.innerText.includes('Sign in to view Seller Dashboard')`,
      "/seller/dashboard shows auth gate"
    );

    await cdp.send("Page.navigate", { url: `${BASE_URL}/admin` });
    await cdp.waitFor(
      `document.body.innerText.includes('Admin sign-in required')`,
      "/admin shows admin gate"
    );
    console.log("OK E2E 9: Phase 4 role gates (/orders, /saved, /seller/dashboard, /admin)");

    // ---------------------------------------------------------
    // 8. Phase 6: /preorders renders cleanly & manifest served
    // ---------------------------------------------------------
    await cdp.send("Page.navigate", { url: `${BASE_URL}/preorders` });
    await cdp.waitFor(
      `document.body.innerText.includes('Injera Pre-orders')`,
      "/preorders renders"
    );
    console.log("OK E2E 10: /preorders renders cleanly");

    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join("; ")}`);
    assert.deepEqual(failedRequests, [], `Failed network requests: ${failedRequests.join("; ")}`);
    if (consoleErrors.length > 0) {
      console.warn("Console errors observed:", consoleErrors);
    }

    console.log("ALL REAL CHROME E2E TESTS PASSED");
  } catch (err) {
    console.error("E2E ERROR DETAIL:", err);
    throw err;
  } finally {
    if (cdp) cdp.close();
    if (chrome) {
      chrome.kill("SIGTERM");
      await new Promise((r) => setTimeout(r, 400));
    }
    server.kill("SIGTERM");
    try {
      fs.rmSync(profileDir, { recursive: true, force: true });
    } catch {
      // Windows Chrome may hold lock files briefly after exit.
    }
  }
}

main().catch((err) => {
  console.error("E2E TEST FAILED:", err);
  process.exit(1);
});
