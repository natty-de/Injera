import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const PORT = 3095;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function checkStaticAssets() {
  // 1. Check natural injera icon colors are locked in both icon.svg and InjeraLogo.tsx.
  const iconSvg = fs.readFileSync(path.join(ROOT, "src/app/icon.svg"), "utf8");
  for (const hex of ["#C59B76", "#7A5438", "#4E3320"]) {
    assert.ok(iconSvg.includes(hex), `icon.svg missing natural injera color ${hex}`);
  }
  assert.ok(!iconSvg.includes("prefers-color-scheme"), "icon.svg must not change with theme");

  const logoTsx = fs.readFileSync(
    path.join(ROOT, "src/components/InjeraLogo.tsx"),
    "utf8"
  );
  for (const hex of ["#C59B76", "#7A5438", "#4E3320"]) {
    assert.ok(logoTsx.includes(hex), `InjeraLogo.tsx missing natural injera color ${hex}`);
  }

  // 2. Check top nav uses role-aware AppHeader, and StandardHome has no fake listings.
  const homeTsx = fs.readFileSync(
    path.join(ROOT, "src/components/StandardHome.tsx"),
    "utf8"
  );
  assert.ok(homeTsx.includes("<AppHeader"), "StandardHome.tsx missing <AppHeader />");
  assert.ok(!homeTsx.includes("SAMPLE_LISTINGS"), "StandardHome.tsx should not contain fake SAMPLE_LISTINGS");

  const headerTsx = fs.readFileSync(
    path.join(ROOT, "src/components/AppHeader.tsx"),
    "utf8"
  );
  assert.ok(headerTsx.includes('nav.home'), "AppHeader missing nav.home link");
  assert.ok(headerTsx.includes('nav.myShop'), "AppHeader missing nav.myShop link");
  assert.ok(headerTsx.includes('nav.shop'), "AppHeader missing nav.shop link");
  assert.ok(headerTsx.includes('nav.demands'), "AppHeader missing nav.demands link");
  assert.ok(headerTsx.includes("Sign in"), "AppHeader missing Sign in link");
  assert.ok(!headerTsx.includes("Categories"), "AppHeader should not contain Categories link");
  assert.ok(!headerTsx.includes("Marketplace"), "AppHeader should not contain Marketplace link");
  assert.ok(!headerTsx.includes("Start selling"), "AppHeader should not contain Start selling button");

  // 3. Check all 4 generated marketplace images exist and are substantial JPEGs.
  for (const img of [
    "hero-injera.jpg",
    "cat-food-spices.jpg",
    "cat-traditional.jpg",
    "cat-mix.jpg",
  ]) {
    const file = path.join(ROOT, "public/images", img);
    const stat = fs.statSync(file);
    assert.ok(stat.size > 100_000, `${img} looks too small (${stat.size} bytes)`);
  }

  console.log("OK static asset & source invariants");
}

async function waitForServer(timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/`, { redirect: "manual" });
      if (res.status === 200) return;
    } catch {
      // Server still booting.
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error("next start did not become ready within timeout");
}

async function main() {
  checkStaticAssets();

  const server = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(PORT), "-H", "127.0.0.1"],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  let stderr = "";
  server.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  try {
    await waitForServer();

    const pageChecks = [
      { path: "/", mustInclude: ["Injera", "Open settings"] },
      {
        path: "/home",
        mustInclude: [
          "Taste &amp; craft from home",
          "hero-injera.jpg",
          "cat-food-spices.jpg",
          "cat-traditional.jpg",
          "cat-mix.jpg",
          "Open settings",
        ],
      },
      {
        path: "/login",
        mustInclude: ["Welcome back", "Continue with Google", "Sign in", "Sign up"],
      },
      { path: "/verify-email", mustInclude: ["Open settings"] },
      { path: "/seller", mustInclude: ["Open settings", "Injera"] },
      { path: "/shop", mustInclude: ["Open settings", "Shop Injera", "Cart &amp; Checkout"] },
      { path: "/checkout", mustInclude: ["Open settings", "Cart &amp; Orders"] },
      { path: "/demands", mustInclude: ["Open settings", "Injera"] },
      { path: "/forgot-password", mustInclude: ["Reset your password"] },
      { path: "/reset-password", mustInclude: ["Choose a new password"] },
      { path: "/product", mustInclude: ["Open settings"] },
      { path: "/store", mustInclude: ["Open settings"] },
      { path: "/account", mustInclude: ["Open settings"] },
      { path: "/orders", mustInclude: ["Open settings"] },
      { path: "/saved", mustInclude: ["Open settings"] },
      { path: "/my-demands", mustInclude: ["Open settings"] },
      { path: "/seller/dashboard", mustInclude: ["Open settings"] },
      { path: "/seller/orders", mustInclude: ["Open settings"] },
      { path: "/seller/offers", mustInclude: ["Open settings"] },
      { path: "/admin", mustInclude: ["Open settings"] },
      { path: "/admin/sellers", mustInclude: ["Open settings"] },
      { path: "/admin/moderation", mustInclude: ["Open settings"] },
      { path: "/admin/users", mustInclude: ["Open settings"] },
      { path: "/preorders", mustInclude: ["Open settings", "Injera Pre-orders"] },
    ];

    for (const check of pageChecks) {
      const res = await fetch(`${BASE_URL}${check.path}`);
      assert.equal(res.status, 200, `${check.path} returned HTTP ${res.status}`);
      const html = await res.text();
      for (const token of check.mustInclude) {
        assert.ok(html.includes(token), `${check.path} missing expected text "${token}"`);
      }
      console.log(`OK 200 ${check.path} (${html.length} B)`);
    }

    // Check favicon and images are served properly.
    const iconRes = await fetch(`${BASE_URL}/icon.svg`);
    assert.equal(iconRes.status, 200);
    const iconBody = await iconRes.text();
    assert.ok(iconBody.includes("#C59B76"), "Served /icon.svg missing #C59B76");
    console.log(`OK 200 /icon.svg (${iconBody.length} B)`);

    for (const img of [
      "hero-injera.jpg",
      "cat-food-spices.jpg",
      "cat-traditional.jpg",
      "cat-mix.jpg",
    ]) {
      const res = await fetch(`${BASE_URL}/images/${img}`);
      assert.equal(res.status, 200, `/images/${img} returned HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      assert.ok(buf.byteLength > 100_000, `/images/${img} unexpectedly small`);
      console.log(`OK 200 /images/${img} (${buf.byteLength} B)`);
    }

    // Confirm unknown route returns 404.
    const notFound = await fetch(`${BASE_URL}/this-route-does-not-exist`);
    assert.equal(notFound.status, 404, `Expected 404 for unknown route, got ${notFound.status}`);
    console.log("OK 404 /this-route-does-not-exist");

    console.log("ALL SMOKE CHECKS PASSED");
  } finally {
    server.kill("SIGTERM");
    if (stderr.trim()) {
      console.warn("Server stderr:", stderr.trim());
    }
  }
}

main().catch((err) => {
  console.error("SMOKE TEST FAILED:", err);
  process.exit(1);
});
