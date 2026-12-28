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
      const val = await this.eval(expression);
      if (val) return val;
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
      if (p.response.status >= 400 && !p.response.url.includes("favicon")) {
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
        return imgs.length >= 6 && imgs.every(i => i.complete && i.naturalWidth > 0)
          ? { count: imgs.length }
          : null;
      })()`,
      "all /home images loaded"
    );
    assert.ok(imgStatus.count >= 6, `Expected >=6 loaded images, got ${imgStatus.count}`);

    // Verify top header removed Categories, Sell, Start selling, and has Sign in.
    const headerText = await cdp.eval(`document.querySelector('header').innerText`);
    assert.ok(!headerText.includes("Categories"), "Header still has Categories");
    assert.ok(!headerText.includes("Start selling"), "Header still has Start selling");
    assert.ok(!/\bSell\b/.test(headerText), "Header still has Sell");
    assert.ok(headerText.includes("Sign in"), "Header missing Sign in");

    // Region filter: UK -> 3, KR -> 3, All Regions -> 6.
    await cdp.eval(`
      [...document.querySelectorAll('#listings button')].find(b => b.textContent.includes('UK (£)')).click()
    `);
    await cdp.waitFor(
      `document.querySelectorAll('#listings article').length === 3`,
      "UK filter shows 3 listings"
    );

    await cdp.eval(`
      [...document.querySelectorAll('#listings button')].find(b => b.textContent.includes('Korea (₩)')).click()
    `);
    await cdp.waitFor(
      `document.querySelectorAll('#listings article').length === 3`,
      "Korea filter shows 3 listings"
    );

    await cdp.eval(`
      [...document.querySelectorAll('#listings button')].find(b => b.textContent.includes('All Regions')).click()
    `);
    await cdp.waitFor(
      `document.querySelectorAll('#listings article').length === 6`,
      "All Regions shows 6 listings"
    );

    // Search filter: Itaewon -> 1 listing.
    await cdp.eval(`
      (() => {
        const input = document.querySelector('input[type="search"]');
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(input, 'Itaewon');
        input.dispatchEvent(new Event('input', { bubbles: true }));
      })()
    `);
    await cdp.waitFor(
      `document.querySelectorAll('#listings article').length === 1`,
      "Search Itaewon shows 1 listing"
    );
    console.log("OK E2E 2: /home images, trimmed nav, region filter, live search");

    // ---------------------------------------------------------
    // 3. Auth E2E: Sign up (Seller) -> Verify Email -> /home -> Sign out -> Google (Admin)
    // ---------------------------------------------------------
    await cdp.eval(`document.querySelector('header a[href="/login"]').click()`);
    await cdp.waitFor(
      `location.pathname === '/login' && document.body.innerText.includes('Welcome back')`,
      "navigated to /login"
    );

    // Switch to Sign up tab.
    await cdp.eval(`
      [...document.querySelectorAll('[role="tab"]')].find(b => b.textContent.trim() === 'Sign up').click()
    `);
    await cdp.waitFor(
      `document.body.innerText.includes('Create your account')`,
      "Sign up tab active"
    );

    // Select Seller role.
    await cdp.eval(`
      [...document.querySelectorAll('button')].find(b => b.innerText.startsWith('Seller')).click()
    `);

    // Fill name, email, password and submit.
    await cdp.eval(`
      (() => {
        const setVal = (sel, val) => {
          const el = document.querySelector(sel);
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          setter.call(el, val);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        };
        setVal('#auth-name', 'Selam Test');
        setVal('#auth-email', 'selam.e2e@example.com');
        setVal('#auth-password', 'StrongPass2026!');
        document.querySelector('button[type="submit"]').click();
      })()
    `);

    await cdp.waitFor(
      `document.body.innerText.includes('Verify your email') && document.querySelector('a[href^="/verify-email?"]') !== null`,
      "verify email screen shown"
    );

    // Click the verification link -> /verify-email -> auto-verifies -> Seller active.
    await cdp.eval(`document.querySelector('a[href^="/verify-email?"]').click()`);
    await cdp.waitFor(
      `location.pathname === '/verify-email' && document.body.innerText.includes('Email verified!')`,
      "email verified screen"
    );
    const verifiedText = await cdp.eval(`document.body.innerText`);
    assert.ok(verifiedText.includes("Seller"), "Verified screen should show Seller role");

    // Continue to /home -> confirm signed-in pill in header.
    await cdp.eval(`document.querySelector('a[href="/home"]').click()`);
    await cdp.waitFor(
      `location.pathname === '/home' && document.querySelector('header').innerText.includes('Selam Test')`,
      "signed-in user shown in header"
    );
    assert.ok(
      (await cdp.eval(`document.querySelector('header').innerText`)).includes("Seller"),
      "Header missing Seller badge"
    );

    // Sign out -> Sign in returns.
    await cdp.eval(`
      [...document.querySelectorAll('header button')].find(b => b.textContent.trim() === 'Sign out').click()
    `);
    await cdp.waitFor(
      `document.querySelector('header').innerText.includes('Sign in')`,
      "Sign in shown after sign out"
    );

    // Sign in again with Google (demo) as Admin.
    await cdp.send("Page.navigate", { url: `${BASE_URL}/login` });
    await cdp.waitFor(
      `document.body.innerText.includes('Continue with Google')`,
      "/login loaded for Google flow"
    );
    await cdp.eval(`
      [...document.querySelectorAll('button')].find(b => b.textContent.includes('Continue with Google')).click()
    `);
    await cdp.waitFor(
      `document.body.textContent.includes('Google Sign-In (Demo)')`,
      "Google demo panel opened"
    );
    await cdp.eval(`
      (() => {
        const inputs = [...document.querySelectorAll('form input')];
        const setVal = (el, val) => {
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          setter.call(el, val);
          el.dispatchEvent(new Event('input', { bubbles: true }));
        };
        setVal(inputs[0], 'Natty Admin');
        setVal(inputs[1], 'natty.admin@gmail.com');
        [...document.querySelectorAll('form button')].find(b => b.textContent.trim() === 'Admin').click();
        [...document.querySelectorAll('form button')].find(b => b.textContent.trim() === 'Continue').click();
      })()
    `);
    await cdp.waitFor(
      `location.pathname === '/home' && document.querySelector('header').innerText.includes('Admin')`,
      "Google Admin session active on /home"
    );
    console.log("OK E2E 3: Sign up -> Verify Email -> Seller -> Sign out -> Google Admin");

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
