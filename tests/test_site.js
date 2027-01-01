"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");

const {
  escapeHtml,
  sanitizeUrl,
  assertNoForbiddenBrand,
  readJsonFile,
  readImageDimensions
} = require("../scripts/utils");
const { buildSite, buildVideoGameJsonLd } = require("../scripts/build");
const { validateDist } = require("../scripts/validate");
const { createStaticServer } = require("../scripts/serve");
const {
  hasActiveDownloads,
  isReleasedProject,
  getPlatformKeys,
  getStatusClass,
  sortActiveStores,
  getStoreTrackTarget,
  pickRelatedProjects
} = require("../src/templates/pages");

const ROOT_DIR = path.resolve(__dirname, "..");

function httpGet(port, reqPath) {
  return new Promise((resolve, reject) => {
    const req = http.get(
      { hostname: "127.0.0.1", port, path: reqPath },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => {
          resolve({ status: res.statusCode, headers: res.headers, body });
        });
      }
    );
    req.on("error", reject);
  });
}

async function runTests() {
  const tests = [];
  const test = (name, fn) => tests.push({ name, fn });

  test("escapeHtml neutralizes HTML and quote payloads", () => {
    assert.equal(
      escapeHtml(`<script>alert("x")</script> & 'ok'`),
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;ok&#39;"
    );
    assert.equal(escapeHtml(null), "");
    assert.equal(escapeHtml(undefined), "");
  });

  test("sanitizeUrl allows safe schemes and blocks unsafe vectors", () => {
    assert.equal(sanitizeUrl("https://velavant.ru/privacy/"), "https://velavant.ru/privacy/");
    assert.equal(sanitizeUrl("mailto:velavant@yandex.ru"), "mailto:velavant@yandex.ru");
    assert.equal(sanitizeUrl("/projects/porubezhye/"), "/projects/porubezhye/");
    assert.equal(sanitizeUrl("#releases"), "#releases");
    assert.equal(sanitizeUrl("javascript:alert(1)"), "");
    assert.equal(sanitizeUrl("data:text/html,<script>alert(1)</script>"), "");
    assert.equal(sanitizeUrl("http://insecure.example"), "");
    assert.equal(sanitizeUrl("//evil.example/a.js"), "");
  });

  test("assertNoForbiddenBrand rejects configured forbidden brand patterns", () => {
    const patterns = ["external-brand", "сторонний бренд"];
    assert.throws(() => assertNoForbiddenBrand("Project external-brand demo", "test", patterns), /Brand isolation/);
    assert.throws(() => assertNoForbiddenBrand("Сторонний бренд Плюс", "test", patterns), /Brand isolation/);
    assert.doesNotThrow(() => assertNoForbiddenBrand("Velavant Porubezhye Clockwork Vault", "test", patterns));

    const prevEnv = process.env.VELAVANT_FORBIDDEN_BRANDS;
    try {
      process.env.VELAVANT_FORBIDDEN_BRANDS = "blocked-partner, закрытый-проект";
      assert.throws(() => assertNoForbiddenBrand("blocked-partner release", "env-test"), /Brand isolation/);
      assert.throws(() => assertNoForbiddenBrand("Закрытый-проект v1", "env-test"), /Brand isolation/);
      assert.doesNotThrow(() => assertNoForbiddenBrand("Velavant Studio", "env-test"));
    } finally {
      if (prevEnv === undefined) {
        delete process.env.VELAVANT_FORBIDDEN_BRANDS;
      } else {
        process.env.VELAVANT_FORBIDDEN_BRANDS = prevEnv;
      }
    }
  });

  test("readImageDimensions detects PNG, JPEG, and WebP sizes", () => {
    const pngDims = readImageDimensions(path.join(ROOT_DIR, "assets", "brand", "velavant_logo_512.png"));
    assert.deepEqual(pngDims, { width: 512, height: 512 });

    const ogDims = readImageDimensions(path.join(ROOT_DIR, "assets", "brand", "velavant_og_1200x630.jpg"));
    assert.deepEqual(ogDims, { width: 1200, height: 630 });

    const porOg = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", "porubezhye", "og.jpg"));
    assert.deepEqual(porOg, { width: 1200, height: 630 });

    const cdOg = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", "crimson-dossier", "og.jpg"));
    assert.deepEqual(cdOg, { width: 1200, height: 630 });

    const clOg = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", "chasovoy-lar", "og.jpg"));
    assert.deepEqual(clOg, { width: 1200, height: 630 });

    const clCoverRu = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", "chasovoy-lar", "cover_ru.webp"));
    assert.deepEqual(clCoverRu, { width: 1024, height: 500 });

    const clCoverEn = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", "chasovoy-lar", "cover_en.webp"));
    assert.deepEqual(clCoverEn, { width: 1024, height: 500 });

    const clIcon = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", "chasovoy-lar", "icon.webp"));
    assert.deepEqual(clIcon, { width: 256, height: 256 });

    for (const shotName of [
      "01_chronometer.webp",
      "02_monocle.webp",
      "03_engraver.webp",
      "04_astrolabe.webp",
      "05_runes.webp",
      "06_pendulum.webp"
    ]) {
      const dims = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", "chasovoy-lar", shotName));
      assert.deepEqual(dims, { width: 1280, height: 720 }, `Unexpected dims for ${shotName}`);
    }

    for (const catalogSlug of ["trassa-0", "proba-999", "shlyuz-7", "rune-blast", "gear-bastion", "vyshe-borta", "shred-yard", "pickup-rush"]) {
      const projOg = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", catalogSlug, "og.jpg"));
      assert.deepEqual(projOg, { width: 1200, height: 630 }, `Unexpected OG dims for ${catalogSlug}`);
      const projCoverRu = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", catalogSlug, "cover_ru.webp"));
      assert.deepEqual(projCoverRu, { width: 1024, height: 500 }, `Unexpected RU cover dims for ${catalogSlug}`);
      const projCoverEn = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", catalogSlug, "cover_en.webp"));
      assert.deepEqual(projCoverEn, { width: 1024, height: 500 }, `Unexpected EN cover dims for ${catalogSlug}`);
      const projIcon = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", catalogSlug, "icon.webp"));
      assert.deepEqual(projIcon, { width: 256, height: 256 }, `Unexpected icon dims for ${catalogSlug}`);
    }

    const webpDims = readImageDimensions(path.join(ROOT_DIR, "assets", "projects", "porubezhye", "icon.webp"));
    assert.ok(webpDims && webpDims.width > 0 && webpDims.height > 0, "Expected valid WebP dimensions");
  });

  test("buildSite + validateDist pass cleanly in isolated temp dir", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-studio-test-"));
    try {
      const built = buildSite({ rootDir: ROOT_DIR, distDir: tmpDir });
      assert.ok(built.routesCount >= 38, `Expected >= 38 routes, got ${built.routesCount}`);
      assert.equal(fs.readFileSync(path.join(tmpDir, "CNAME"), "utf8").trim(), "velavant.ru");

      const homeHtml = fs.readFileSync(path.join(tmpDir, "index.html"), "utf8");
      assert.ok(homeHtml.includes("velavant_og_1200x630.jpg"), "Home should use 1200x630 OG image");
      assert.ok(homeHtml.includes('property="og:image:width" content="1200"'));
      assert.ok(homeHtml.includes('property="og:image:height" content="630"'));

      const report = validateDist({ rootDir: ROOT_DIR, distDir: tmpDir });
      assert.equal(report.ok, true, `Validation errors: ${report.errors.join("; ")}`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("buildSite escapes XSS payloads injected in project data", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-xss-test-"));
    try {
      const site = readJsonFile(path.join(ROOT_DIR, "data", "site.json"));
      const projects = readJsonFile(path.join(ROOT_DIR, "data", "projects.json"));
      const mutated = JSON.parse(JSON.stringify(projects));
      mutated[0].ru.shortDesc = `Safe <script>alert("xss")</script> description`;
      mutated[0].stores.push({
        id: "evil",
        type: `"><script>alert(2)</script>`,
        available: true,
        primary: false,
        url: "javascript:alert(1)",
        sublabel: { ru: `<b>sub</b>`, en: `<b>sub</b>` },
        label: { ru: "Evil", en: "Evil" }
      });
      mutated[0].stores.push({
        id: "safe-url-xss-sub",
        type: `" onclick="alert(3)`,
        available: true,
        primary: false,
        url: "https://example.com/store",
        sublabel: { ru: `<script>alert(4)</script>`, en: `<script>alert(4)</script>` },
        label: { ru: "Store", en: "Store" }
      });
      mutated[0].storeBadges = [
        {
          id: "xss-badge",
          store: `" onmouseover="alert(5)`,
          tone: "review",
          label: { ru: `<img src=x onerror="alert(1)">`, en: `<img src=x onerror="alert(1)">` }
        }
      ];

      buildSite({ rootDir: ROOT_DIR, distDir: tmpDir, site, projects: mutated });
      const html = fs.readFileSync(path.join(tmpDir, "index.html"), "utf8");
      const projHtml = fs.readFileSync(path.join(tmpDir, "projects", "porubezhye", "index.html"), "utf8");
      for (const page of [html, projHtml]) {
        assert.ok(!page.includes(`<script>alert("xss")</script>`), "Raw script tag leaked into HTML");
        assert.ok(!page.includes("javascript:alert(1)"), "Unsafe javascript: URL leaked into HTML");
        assert.ok(!page.includes(`onclick="alert(3)`), "Unsafe store type leaked into HTML attribute");
        assert.ok(!page.includes(`<script>alert(4)</script>`), "Unescaped store sublabel leaked into HTML");
        assert.ok(!page.includes(`onmouseover="alert(5)`), "Unsafe store badge type leaked into HTML attribute");
        assert.ok(!page.includes(`<img src=x onerror="alert(1)">`), "Unescaped storeBadge payload leaked into HTML");
      }
      assert.ok(html.includes(`&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;`));
      assert.ok(projHtml.includes(`&lt;script&gt;alert(4)&lt;/script&gt;`));
      assert.ok(projHtml.includes(`&lt;img src=x onerror=&quot;alert(1)&quot;&gt;`));
      assert.ok(projHtml.includes(`\\u003cscript\\u003ealert(\\"xss\\")\\u003c/script\\u003e`), "JSON-LD must safely escape angle brackets");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("validateDist catches broken internal links and forbidden brand mentions", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-neg-test-"));
    try {
      buildSite({ rootDir: ROOT_DIR, distDir: tmpDir });
      const indexFile = path.join(tmpDir, "index.html");
      const original = fs.readFileSync(indexFile, "utf8");

      fs.writeFileSync(
        indexFile,
        original.replace("</body>", `<a href="/does-not-exist/">Broken</a><p>ExternalBrand Demo</p></body>`),
        "utf8"
      );

      const report = validateDist({
        rootDir: ROOT_DIR,
        distDir: tmpDir,
        forbiddenPatterns: ["ExternalBrand"]
      });
      assert.equal(report.ok, false);
      assert.ok(report.errors.some((e) => e.includes("/does-not-exist/")));
      assert.ok(report.errors.some((e) => e.includes("Brand isolation")));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("buildSite skips orphan project asset folders and validateDist catches them", () => {
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-orphan-test-"));
    try {
      const tmpAssets = path.join(tmpBase, "assets");
      const tmpDist = path.join(tmpBase, "dist");
      fs.cpSync(path.join(ROOT_DIR, "assets"), tmpAssets, { recursive: true });
      const orphanSrc = path.join(tmpAssets, "projects", "archived-sample");
      fs.mkdirSync(orphanSrc, { recursive: true });
      fs.writeFileSync(path.join(orphanSrc, "cover.webp"), "stub");

      buildSite({ rootDir: ROOT_DIR, assetsDir: tmpAssets, distDir: tmpDist });
      assert.equal(
        fs.existsSync(path.join(tmpDist, "assets", "projects", "archived-sample")),
        false,
        "buildSite must not copy project asset folders absent from data/projects.json"
      );

      const injectedOrphan = path.join(tmpDist, "assets", "projects", "archived-sample");
      fs.mkdirSync(injectedOrphan, { recursive: true });
      const report = validateDist({ rootDir: ROOT_DIR, distDir: tmpDist });
      assert.equal(report.ok, false);
      assert.ok(report.errors.some((e) => e.includes("Orphan project assets directory")));
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });

  test("validateDist catches missing EN section and placeholder text on legal pages", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-legal-neg-test-"));
    try {
      buildSite({ rootDir: ROOT_DIR, distDir: tmpDir });
      const termsFile = path.join(tmpDir, "terms", "index.html");
      const original = fs.readFileSync(termsFile, "utf8");
      fs.writeFileSync(
        termsFile,
        original.replace(/lang="en"/gi, 'lang="xx"').replace("</body>", "<p>Lorem ipsum TODO: fill</p></body>"),
        "utf8"
      );

      const report = validateDist({ rootDir: ROOT_DIR, distDir: tmpDir });
      assert.equal(report.ok, false);
      assert.ok(report.errors.some((e) => e.includes("both RU and EN")));
      assert.ok(report.errors.some((e) => e.includes("Placeholder text")));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("data-driven privacy template auto-generates valid RU+EN policy for new projects", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-newproj-test-"));
    try {
      const site = readJsonFile(path.join(ROOT_DIR, "data", "site.json"));
      const projects = readJsonFile(path.join(ROOT_DIR, "data", "projects.json"));
      const extended = JSON.parse(JSON.stringify(projects));
      const base = JSON.parse(JSON.stringify(projects[0]));
      base.slug = "iron-horizon";
      base.order = 3;
      base.packageId = "ru.velavant.ironhorizon";
      base.ru.title = "Железный горизонт";
      base.ru.fullTitle = "Железный горизонт";
      base.en.title = "Iron Horizon";
      base.en.fullTitle = "Iron Horizon";
      base.privacy = {
        collectsData: false,
        offlineOnly: true,
        hasAccounts: false,
        hasAds: false,
        hasIap: false,
        hasThirdPartySdk: false,
        permissionsCount: 0,
        summary: {
          ru: "Тестовая автономная игра без сбора данных.",
          en: "Test offline title with zero data collection."
        }
      };
      extended.push(base);

      buildSite({ rootDir: ROOT_DIR, distDir: tmpDir, site, projects: extended });
      const privHtml = fs.readFileSync(path.join(tmpDir, "privacy", "iron-horizon", "index.html"), "utf8");
      assert.ok(privHtml.includes("ru.velavant.ironhorizon"));
      assert.ok(privHtml.includes('lang="ru"') && privHtml.includes('lang="en"'));
      assert.ok(privHtml.includes("152-ФЗ") && privHtml.includes("GDPR"));

      const report = validateDist({ rootDir: ROOT_DIR, distDir: tmpDir, site, projects: extended });
      assert.equal(report.ok, true, `Auto-generated project validation failed: ${report.errors.join("; ")}`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("store buttons render branded icons and auto-hide superseded status badges", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-stores-test-"));
    try {
      const site = readJsonFile(path.join(ROOT_DIR, "data", "site.json"));
      const projects = readJsonFile(path.join(ROOT_DIR, "data", "projects.json"));
      const mutated = JSON.parse(JSON.stringify(projects));
      const por = mutated.find((p) => p.slug === "porubezhye");
      for (const st of por.stores) {
        if (st.id === "appgallery") {
          st.available = true;
          st.url = "https://appgallery.huawei.com/app/C123456789";
        }
        if (st.id === "rustore") {
          st.available = true;
          st.type = "   "; // whitespace type must fall back to id
          st.url = "https://www.rustore.ru/catalog/app/ru.porubezhye.game";
        }
        if (st.id === "vkplay") {
          st.available = true;
          st.url = "https://vkplay.ru/play/game/porubezhye-demo/";
        }
      }
      // Custom store outside whitelist with different id/badge id but matching type/store
      por.stores.push({
        id: "custom-itch-btn",
        type: " ItchIO ",
        available: true,
        primary: false,
        url: "https://velavant.itch.io/porubezhye",
        label: { ru: "itch.io", en: "itch.io" }
      });
      por.storeBadges.push({
        id: "custom-itch-badge",
        store: "itchio",
        tone: "soon",
        label: { ru: "Скоро на itch.io", en: "Coming soon to itch.io" }
      });

      // Crimson Dossier edge cases: available=true with empty/unsafe URL and available=false with valid URL must NOT hide badges or render buttons
      const cd = mutated.find((p) => p.slug === "crimson-dossier");
      cd.storeBadges = [
        {
          id: "appgallery",
          store: "appgallery",
          tone: "review",
          label: {
            ru: "На модерации в Huawei AppGallery · скоро в сторе",
            en: "In Huawei AppGallery review · coming soon"
          }
        },
        {
          id: "rustore",
          store: "rustore",
          tone: "soon",
          label: {
            ru: "Готовится к релизу в RuStore",
            en: "Preparing for RuStore release"
          }
        },
        ...cd.storeBadges.filter((b) => b.id !== "appgallery" && b.id !== "rustore")
      ];
      for (const st of cd.stores) {
        if (st.id === "appgallery") {
          st.available = true;
          st.url = "";
        }
        if (st.id === "rustore") {
          st.available = false;
          st.url = "https://www.rustore.ru/catalog/app/ru.velavant.crimson_dossier";
        }
      }
      cd.stores.push({
        id: "appgallery-unsafe",
        type: "appgallery",
        available: true,
        primary: false,
        url: "javascript:alert(1)",
        label: { ru: "Unsafe", en: "Unsafe" }
      });

      buildSite({ rootDir: ROOT_DIR, distDir: tmpDir, site, projects: mutated });
      const homeRu = fs.readFileSync(path.join(tmpDir, "index.html"), "utf8");
      const homeEn = fs.readFileSync(path.join(tmpDir, "en", "index.html"), "utf8");
      const porRu = fs.readFileSync(path.join(tmpDir, "projects", "porubezhye", "index.html"), "utf8");
      const porEn = fs.readFileSync(path.join(tmpDir, "en", "projects", "porubezhye", "index.html"), "utf8");
      const cdRu = fs.readFileSync(path.join(tmpDir, "projects", "crimson-dossier", "index.html"), "utf8");

      assert.ok(porRu.includes("btn-store-appgallery") && porRu.includes("https://appgallery.huawei.com/app/C123456789"));
      assert.ok(porRu.includes("btn-store-rustore") && porRu.includes("https://www.rustore.ru/catalog/app/ru.porubezhye.game"));
      assert.ok(porRu.includes("btn-store-vkplay") && porRu.includes("https://vkplay.ru/play/game/porubezhye-demo/"));
      assert.ok(porRu.includes("Доступно в") && porRu.includes("Huawei AppGallery"));
      assert.ok(porRu.includes("<svg class=\"btn-icon\""), "Branded store button should render SVG icon");
      assert.ok(porEn.includes("Explore it on") && porEn.includes("Download on") && porEn.includes("Play on PC"));
      assert.ok(homeRu.includes("btn-store-appgallery") && homeEn.includes("Explore it on"));

      assert.ok(!porRu.includes("На модерации в RuStore"), "Active RuStore link should hide RuStore review badge");
      assert.ok(!porRu.includes("На модерации в Huawei AppGallery"), "Active AppGallery link should hide AppGallery review badge");
      assert.ok(!porRu.includes("На модерации в VK Play"), "Active VK Play link should hide VK Play review badge");
      assert.ok(!porRu.includes("Скоро на itch.io"), "Custom store type should auto-hide matching badge");
      assert.ok(!porEn.includes("In RuStore review") && !porEn.includes("In Huawei AppGallery review") && !porEn.includes("In VK Play review"));

      assert.ok(cdRu.includes("На модерации в Huawei AppGallery · скоро в сторе"), "Empty/unsafe URL must keep AppGallery review badge");
      assert.ok(cdRu.includes("Готовится к релизу в RuStore"), "available:false with valid URL must keep RuStore soon badge");
      assert.ok(cdRu.includes("store-badge-icon"), "Status item should render store SVG icon");
      assert.ok(!cdRu.includes("store-status-dot"), "Editorial status items should not render glowing status dots");
      const cdMainHtml = cdRu.split('id="related"')[0];
      assert.ok(!cdMainHtml.includes("btn-store-appgallery") && !cdMainHtml.includes("btn-store-rustore"), "Inactive or invalid store slots must not render buttons");

      const report = validateDist({ rootDir: ROOT_DIR, distDir: tmpDir, site, projects: mutated });
      assert.equal(report.ok, true, `Activated store validation errors: ${report.errors.join("; ")}`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("serve.js serves built routes, 404 page, and blocks path traversal", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-srv-test-"));
    const server = createStaticServer(tmpDir);
    try {
      buildSite({ rootDir: ROOT_DIR, distDir: tmpDir });
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      const { port } = server.address();

      const homeRu = await httpGet(port, "/");
      assert.equal(homeRu.status, 200);
      assert.ok(homeRu.body.includes("Порубежье"));
      assert.ok(homeRu.body.includes("Багровое досье"));
      assert.ok(homeRu.body.includes("Часовой Ларь"));
      assert.ok(!homeRu.body.includes('data-game-card="subterra"'), "Subterra should stay hidden while in rework");
      assert.ok(homeRu.body.includes("velavant_mark_flat.svg"), "Header should use matte flat SVG mark");
      assert.ok(homeRu.body.includes('rel="preload" href="/assets/fonts/pt-serif-700.woff2"'), "Head should preload local PT Serif WOFF2");
      assert.ok(homeRu.body.includes('rel="preload" href="/assets/fonts/alegreya-sans-400.woff2"'), "Head should preload local Alegreya Sans WOFF2");
      assert.ok(!homeRu.body.includes("ambient-grid") && !homeRu.body.includes("hero-emblem-card") && !homeRu.body.includes("eyebrow-star"), "Home must be free of SaaS/AI slop markup");
      assert.ok(homeRu.body.includes("btn-store-rustore") && homeRu.body.includes("https://www.rustore.ru/catalog/app/ru.porubezhye.game"), "Live Porubezhye RuStore CTA should render on home spotlight");
      assert.ok(homeRu.body.includes("https://www.rustore.ru/catalog/app/ru.velavant.crimson_dossier"), "Live Crimson Dossier RuStore CTA should render on home page");
      assert.ok(homeRu.body.includes("btn-store-appgallery") && homeRu.body.includes("https://appgallery.huawei.com/app/C120199129"), "Live Crimson Dossier AppGallery link should render on home page");
      assert.ok(homeRu.body.includes("https://appgallery.huawei.com/app/C120187991") && homeRu.body.includes("https://appgallery.huawei.com/app/C120269291") && homeRu.body.includes("https://appgallery.huawei.com/app/C120269299"), "Live AppGallery links for Clockwork Vault, Proba 999, and Shlyuz-7 should render on home page");
      assert.ok(homeRu.body.includes("На модерации: Huawei AppGallery"), "Spotlight should show compact quiet moderation status line");
      assert.ok(homeRu.body.includes("catalog-media-link"), "Catalog cards should link covers to project pages");
      assert.ok(homeRu.body.includes('id="shelfDesktopMobile"') && !homeRu.body.includes('id="shelfWeb"'), "Home should render Android/PC release shelf and omit empty Web release shelf");
      assert.ok(homeRu.body.includes('id="comingSoonGrid"') && homeRu.body.includes("В разработке"), "In Development section should render for the 8 in-dev titles");
      assert.ok(homeRu.body.includes('data-platform-filter="all"') && homeRu.body.includes('data-platform-filter="android"') && homeRu.body.includes('data-platform-filter="pc"') && homeRu.body.includes('data-platform-filter="web"'), "Home should render platform filter tabs");
      assert.ok(homeRu.body.includes('data-game-card="porubezhye" data-bucket="spotlight"'), "Porubezhye should be the featured spotlight release");
      assert.ok(homeRu.body.includes('data-game-card="chasovoy-lar" data-bucket="desktop"') && homeRu.body.includes('data-game-card="trassa-0" data-bucket="desktop"') && homeRu.body.includes('data-game-card="crimson-dossier" data-bucket="desktop"') && homeRu.body.includes('data-game-card="prismforge" data-bucket="desktop"') && homeRu.body.includes('data-game-card="proba-999" data-bucket="desktop"') && homeRu.body.includes('data-game-card="shlyuz-7" data-bucket="desktop"'), "Released titles should be in Android/PC release shelf");
      assert.equal((homeRu.body.match(/data-bucket="desktop"/g) || []).length, 6, "Exactly 6 non-spotlight games should be in release shelf");
      assert.equal((homeRu.body.match(/data-bucket="soon"/g) || []).length, 8, "Exactly 8 games should be in In Development section");
      assert.ok(homeRu.body.includes('data-game-card="gear-bastion" data-bucket="soon"') && homeRu.body.includes('data-game-card="vyshe-borta" data-bucket="soon"') && homeRu.body.includes('data-game-card="shred-yard" data-bucket="soon"') && homeRu.body.includes('data-game-card="pickup-rush" data-bucket="soon"') && homeRu.body.includes('data-game-card="rune-blast" data-bucket="soon"'), "Web titles should be in In Development section");
      assert.ok(homeRu.body.includes("https://github.com/velavant-studio/velavant-studio/releases/download/builds/Porubezhye.apk"), "Porubezhye APK CTA should render on spotlight");
      assert.ok(homeRu.body.includes("https://github.com/velavant-studio/velavant-studio/releases/download/builds/ChasovoyLar.apk"), "Released Chasovoy Lar APK CTA should render on home page");
      const cdPageRu = await httpGet(port, "/projects/crimson-dossier/");
      assert.equal(cdPageRu.status, 200);
      assert.ok(cdPageRu.body.includes("https://www.rustore.ru/catalog/app/ru.velavant.crimson_dossier"), "Crimson Dossier page should link to RuStore");
      assert.ok(cdPageRu.body.includes("https://github.com/velavant-studio/velavant-studio/releases/download/builds/CrimsonDossier.apk"), "Crimson Dossier page should keep direct APK CTA");
      assert.ok(homeRu.body.includes("https://github.com/velavant-studio/velavant-studio/releases/download/builds/Trassa0.apk"));
      assert.ok(homeRu.body.includes("https://github.com/velavant-studio/velavant-studio/releases/download/builds/Prismforge.apk"));
      assert.ok(homeRu.body.includes("https://github.com/velavant-studio/velavant-studio/releases/download/builds/Proba999.apk"));
      assert.ok(homeRu.body.includes("https://github.com/velavant-studio/velavant-studio/releases/download/builds/Shlyuz7.apk"));
      assert.ok(homeRu.body.includes("Трасса-0") && homeRu.body.includes("Лучелом"));
      // Verify RuStore comes before direct APK on Porubezhye spotlight (Primary CTA priority)
      assert.ok(
        homeRu.body.indexOf("https://www.rustore.ru/catalog/app/ru.porubezhye.game") <
          homeRu.body.indexOf("https://github.com/velavant-studio/velavant-studio/releases/download/builds/Porubezhye.apk"),
        "Official RuStore CTA must come before direct APK on Porubezhye spotlight"
      );

      const homeEn = await httpGet(port, "/en/");
      assert.equal(homeEn.status, 200);
      assert.ok(homeEn.body.includes("Porubezhye"));
      assert.ok(homeEn.body.includes("Crimson Dossier"));
      assert.ok(homeEn.body.includes("Clockwork Vault"));
      assert.ok(homeEn.body.includes('data-platform-filter="all"') && homeEn.body.includes('data-platform-filter="pc"') && homeEn.body.includes("Android &amp; PC"), "EN home should render platform filter tabs and Android & PC shelf");
      assert.ok(homeEn.body.includes("In Development") && homeEn.body.includes('id="comingSoonGrid"'), "EN home should render In Development section");
      assert.ok(homeEn.body.includes("/assets/projects/prismforge/cover_en.webp") && homeEn.body.includes("/assets/projects/proba-999/cover_en.webp"), "EN home should use localized cover_en.webp assets");
      assert.ok(homeEn.body.includes("https://www.rustore.ru/catalog/app/ru.porubezhye.game"), "Live Porubezhye RuStore CTA should render on EN spotlight");
      assert.ok(homeEn.body.includes("https://www.rustore.ru/catalog/app/ru.velavant.crimson_dossier"), "Live Crimson Dossier RuStore CTA should render on EN home");
      assert.ok(homeEn.body.includes("https://appgallery.huawei.com/app/C120199129"));
      assert.ok(homeEn.body.includes("APK · 67 MB"));
      const cdPageEn = await httpGet(port, "/en/projects/crimson-dossier/");
      assert.equal(cdPageEn.status, 200);
      assert.ok(cdPageEn.body.includes("75 MB") && cdPageEn.body.includes("https://www.rustore.ru/catalog/app/ru.velavant.crimson_dossier"));
      assert.ok(homeEn.body.includes("APK · 46 MB"));
      assert.ok(homeEn.body.includes("APK · 60 MB"));

      const proj = await httpGet(port, "/projects/porubezhye/");
      assert.equal(proj.status, 200);
      assert.ok(proj.body.includes("Колесо умений"));
      assert.ok(proj.body.includes("https://www.rustore.ru/catalog/app/ru.porubezhye.game"));
      assert.ok(proj.body.includes("На модерации в Huawei AppGallery · скоро в сторе"));
      assert.ok(proj.body.includes("Porubezhye.apk"));
      assert.ok(proj.body.includes("Porubezhye-Windows.zip"));

      const pfProj = await httpGet(port, "/projects/prismforge/");
      assert.equal(pfProj.status, 200);
      assert.ok(pfProj.body.includes("Лучелом") && pfProj.body.includes("Prismforge.apk") && pfProj.body.includes("https://appgallery.huawei.com/app/C120299595"));
      const sh7Proj = await httpGet(port, "/projects/shlyuz-7/");
      assert.equal(sh7Proj.status, 200);
      assert.ok(sh7Proj.body.includes("https://appgallery.huawei.com/app/C120269299") && sh7Proj.body.includes("Shlyuz7-Windows.zip"));
      const pfPrivacy = await httpGet(port, "/privacy/prismforge/");
      assert.equal(pfPrivacy.status, 200);
      assert.ok(pfPrivacy.body.includes("ru.velavant.prismforge"));

      const cdProj = await httpGet(port, "/projects/crimson-dossier/");
      assert.equal(cdProj.status, 200);
      assert.ok(cdProj.body.includes("Алая Пломба"));
      assert.ok(cdProj.body.includes("https://www.rustore.ru/catalog/app/ru.velavant.crimson_dossier"));
      assert.ok(cdProj.body.includes("btn-store-rustore"));
      assert.ok(cdProj.body.includes("https://appgallery.huawei.com/app/C120199129"));
      assert.ok(cdProj.body.includes("btn-store-appgallery"));
      assert.ok(cdProj.body.includes("CrimsonDossier-Windows.zip"));
      assert.ok(!cdProj.body.includes("На модерации в Huawei AppGallery"));
      assert.ok(!cdProj.body.includes("Готовится к релизу в RuStore"));
      assert.ok(cdProj.body.includes("CrimsonDossier.apk"));
      assert.ok(cdProj.body.includes("ru.velavant.crimson_dossier"));

      const cdPriv = await httpGet(port, "/privacy/crimson-dossier/");
      assert.equal(cdPriv.status, 200);
      assert.ok(cdPriv.body.includes('lang="ru"') && cdPriv.body.includes('lang="en"'));
      assert.ok(cdPriv.body.includes("ru.velavant.crimson_dossier") && cdPriv.body.includes("152-ФЗ") && cdPriv.body.includes("GDPR"));

      const clProj = await httpGet(port, "/projects/chasovoy-lar/");
      assert.equal(clProj.status, 200);
      assert.ok(clProj.body.includes("Янтарный Монокль"));
      assert.ok(clProj.body.includes("gallery-grid-landscape"));
      assert.ok(clProj.body.includes("com.velavant.chasovoylar"));
      assert.ok(clProj.body.includes("На модерации в VK Play (ПК, v1.0.0) · скоро в каталоге"));
      assert.ok(clProj.body.includes("https://appgallery.huawei.com/app/C120187991"));
      assert.ok(!clProj.body.includes("На модерации в Huawei AppGallery"));
      const clMainHtml = clProj.body.split('id="related"')[0];
      assert.ok(clMainHtml.includes("btn-store-appgallery"), "Live Huawei AppGallery button should render on Clockwork Vault page");
      assert.ok(!clMainHtml.includes("btn-store-vkplay") && !clMainHtml.includes("btn-store-rustore"), "Inactive store slots must not render store buttons");
      assert.ok(!clProj.body.includes('href=""'), "Page must not contain empty href attributes");

      const promoCat = await httpGet(port, "/promo/catalog.json");
      assert.equal(promoCat.status, 200);
      assert.equal(JSON.parse(promoCat.body).games.length, 7, "serve.js should serve promo/catalog.json with 7 released games");

      const clProjEn = await httpGet(port, "/en/projects/chasovoy-lar/");
      assert.equal(clProjEn.status, 200);
      assert.ok(clProjEn.body.includes("Clockwork Vault"));
      assert.ok(clProjEn.body.includes("Amber Monocle"));
      assert.ok(clProjEn.body.includes("In VK Play review (PC, v1.0.0) · coming soon"));
      assert.ok(clProjEn.body.includes("https://appgallery.huawei.com/app/C120187991"));

      const clPriv = await httpGet(port, "/privacy/chasovoy-lar/");
      assert.equal(clPriv.status, 200);
      assert.ok(clPriv.body.includes('lang="ru"') && clPriv.body.includes('lang="en"'));
      assert.ok(clPriv.body.includes("com.velavant.chasovoylar") && clPriv.body.includes("152-ФЗ") && clPriv.body.includes("GDPR"));
      assert.ok(clPriv.body.includes("VK Play") && clPriv.body.includes("6+") && clPriv.body.includes("0 разрешений"));
      assert.ok(clPriv.body.includes("обновлена до их публикации") && clPriv.body.includes("updated prior to release"));

      const privIndex = await httpGet(port, "/privacy/");
      assert.equal(privIndex.status, 200);
      assert.ok(privIndex.body.includes("/privacy/chasovoy-lar/"));
      assert.ok(privIndex.body.includes("/privacy/trassa-0/"));
      assert.ok(privIndex.body.includes("/privacy/proba-999/"));
      assert.ok(privIndex.body.includes("/privacy/shlyuz-7/"));
      assert.ok(privIndex.body.includes("/privacy/rune-blast/"));
      assert.ok(privIndex.body.includes("/privacy/gear-bastion/"));
      assert.ok(privIndex.body.includes("/privacy/vyshe-borta/"));
      assert.ok(privIndex.body.includes("/privacy/shred-yard/"));
      assert.ok(privIndex.body.includes("/privacy/pickup-rush/"));

      // Catalog projects: RU/EN detail pages + honest RU/EN privacy policies + sitemap + badges
      for (const check of [
        {
          slug: "trassa-0",
          ruWord: "Трасса-0",
          enWord: "Trassa-0",
          pkg: "com.trassa0.bronekonvoi",
          privCheck: "VIBRATE",
          modeCheck: "1 разр. (без сети)",
          badgeStore: "rustore",
          hasAdsOrSdk: false
        },
        {
          slug: "proba-999",
          ruWord: "Проба 999",
          enWord: "Proba 999",
          pkg: "com.proba999.game",
          privCheck: "VIBRATE",
          modeCheck: "1 разр. (без сети)",
          badgeStore: "rustore",
          hasAdsOrSdk: false
        },
        {
          slug: "shlyuz-7",
          ruWord: "Ночной шлюз-7",
          enWord: "Night Airlock-7",
          pkg: "ru.kravtsov.shlyuz7",
          privCheck: "VIBRATE",
          modeCheck: "1 разр. (без сети)",
          badgeStore: "vkplay",
          hasAdsOrSdk: false
        },
        {
          slug: "rune-blast",
          ruWord: "Рунная Доска 8×8",
          enWord: "Rune Board 8×8",
          pkg: "web.velavant.rune_blast",
          privCheck: "YaGames",
          modeCheck: "SDK площадки · без сервера Velavant",
          badgeStore: "telegram",
          hasAdsOrSdk: true,
          playgamaUrl: "https://playgama.ai/play/7bmzzizssrqiji"
        },
        {
          slug: "gear-bastion",
          ruWord: "Шестерни и Волны",
          enWord: "Gear Bastion",
          pkg: "web.velavant.gear_bastion",
          privCheck: "bastion_high_score",
          modeCheck: "SDK площадки · без сервера Velavant",
          badgeStore: "yandex",
          hasAdsOrSdk: true
        },
        {
          slug: "vyshe-borta",
          ruWord: "Выше борта",
          enWord: "Over the Brim",
          pkg: "web.velavant.vyshe_borta",
          privCheck: "vb_save_v1",
          modeCheck: "SDK площадки · без сервера Velavant",
          badgeStore: "yandex",
          hasAdsOrSdk: true
        },
        {
          slug: "shred-yard",
          ruWord: "Шредер-Магнат",
          enWord: "Shred Yard",
          pkg: "web.velavant.shred_yard",
          privCheck: "shredyard_save_v1",
          modeCheck: "SDK площадки · без сервера Velavant",
          badgeStore: "yandex",
          hasAdsOrSdk: true
        },
        {
          slug: "pickup-rush",
          ruWord: "ПВЗ в час пик",
          enWord: "Pickup Point Rush",
          pkg: "web.velavant.pickup_rush",
          privCheck: "pickup_rush_save_v1",
          modeCheck: "SDK площадки · без сервера Velavant",
          badgeStore: "vk",
          hasAdsOrSdk: true
        },
        {
          slug: "bolt-sort",
          ruWord: "Механический Разбор",
          enWord: "Bolt Sort",
          pkg: "web.velavant.bolt_sort",
          privCheck: "velavant_bolt_sort_save_v3",
          modeCheck: "SDK площадки · без сервера Velavant",
          badgeStore: "vk",
          hasAdsOrSdk: true,
          playgamaUrl: "https://playgama.ai/play/hzdmwzw53uh7hz"
        },
        {
          slug: "sand-cascade",
          ruWord: "Песочный Каскад",
          enWord: "Sand Cascade",
          pkg: "web.velavant.sand_cascade",
          privCheck: "sand_cascade_save_v1",
          modeCheck: "SDK площадки · без сервера Velavant",
          badgeStore: "vk",
          hasAdsOrSdk: true,
          playgamaUrl: "https://playgama.ai/play/4wnbrczq4zlcc4"
        },
        {
          slug: "token-cascade",
          ruWord: "Жетонный Крах",
          enWord: "Token Cascade",
          pkg: "web.velavant.token_cascade",
          privCheck: "tc_save_v1",
          modeCheck: "SDK площадки · без сервера Velavant",
          badgeStore: "vk",
          hasAdsOrSdk: true,
          playgamaUrl: "https://playgama.ai/play/62l5kbhl7iq624"
        }
      ]) {
        const pRu = await httpGet(port, `/projects/${check.slug}/`);
        assert.equal(pRu.status, 200, `Expected 200 for /projects/${check.slug}/`);
        assert.ok(pRu.body.includes(check.ruWord), `Missing RU title on /projects/${check.slug}/`);
        assert.ok(!pRu.body.includes('href=""'), `Empty href on /projects/${check.slug}/`);
        assert.ok(pRu.body.includes(`store-badge-${check.badgeStore}`), `Missing ${check.badgeStore} badge class on ${check.slug}`);
        if (check.playgamaUrl) {
          assert.ok(pRu.body.includes(check.playgamaUrl), `Missing Playgama URL ${check.playgamaUrl} on ${check.slug}`);
        }
        const pEn = await httpGet(port, `/en/projects/${check.slug}/`);
        assert.equal(pEn.status, 200, `Expected 200 for /en/projects/${check.slug}/`);
        assert.ok(pEn.body.includes(check.enWord), `Missing EN title on /en/projects/${check.slug}/`);
        const pPriv = await httpGet(port, `/privacy/${check.slug}/`);
        assert.equal(pPriv.status, 200, `Expected 200 for /privacy/${check.slug}/`);
        assert.ok(pPriv.body.includes('lang="ru"') && pPriv.body.includes('lang="en"'));
        assert.ok(pPriv.body.includes(check.pkg) && pPriv.body.includes("152-ФЗ") && pPriv.body.includes("GDPR"));
        assert.ok(pPriv.body.includes(check.privCheck), `Missing privacy disclosure ${check.privCheck} on /privacy/${check.slug}/`);
        assert.ok(pPriv.body.includes(check.modeCheck), `Missing mode summary ${check.modeCheck} on /privacy/${check.slug}/`);
        assert.ok(!pPriv.body.includes("`"), `Raw markdown backtick leaked into /privacy/${check.slug}/`);
        assert.ok(!pPriv.body.includes("sensitive permissions requested"), `VIBRATE/normal perms must not be labeled sensitive on /privacy/${check.slug}/`);
        if (check.hasAdsOrSdk) {
          assert.ok(!pPriv.body.includes("рекламный ID): <strong>не собираются</strong>"), `Contradictory ad ID denial on /privacy/${check.slug}/`);
          assert.ok(!pPriv.body.includes("advertising ID): <strong>not collected</strong>"), `Contradictory EN ad ID denial on /privacy/${check.slug}/`);
        }
      }

      const sitemapXml = fs.readFileSync(path.join(tmpDir, "sitemap.xml"), "utf8");
      assert.ok(sitemapXml.includes("https://velavant.ru/projects/chasovoy-lar/"));
      assert.ok(sitemapXml.includes("https://velavant.ru/en/projects/chasovoy-lar/"));
      assert.ok(sitemapXml.includes("https://velavant.ru/privacy/chasovoy-lar/"));
      for (const catalogSlug of ["trassa-0", "proba-999", "shlyuz-7", "rune-blast", "gear-bastion", "vyshe-borta", "shred-yard", "pickup-rush", "bolt-sort", "sand-cascade", "token-cascade"]) {
        assert.ok(sitemapXml.includes(`https://velavant.ru/projects/${catalogSlug}/`), `Missing ${catalogSlug} RU route in sitemap.xml`);
        assert.ok(sitemapXml.includes(`https://velavant.ru/en/projects/${catalogSlug}/`), `Missing ${catalogSlug} EN route in sitemap.xml`);
        assert.ok(sitemapXml.includes(`https://velavant.ru/privacy/${catalogSlug}/`), `Missing ${catalogSlug} privacy route in sitemap.xml`);
      }
      assert.ok(!sitemapXml.includes("subterra"), "Removed project Subterra must not appear in sitemap.xml");

      const priv = await httpGet(port, "/privacy/porubezhye/");
      assert.equal(priv.status, 200);
      assert.ok(priv.body.includes('lang="ru"') && priv.body.includes('lang="en"'));
      assert.ok(priv.body.includes("ru.porubezhye.game") && priv.body.includes("152-ФЗ"));

      const terms = await httpGet(port, "/terms/");
      assert.equal(terms.status, 200);
      assert.ok(terms.body.includes('lang="ru"') && terms.body.includes('lang="en"'));

      const support = await httpGet(port, "/support/");
      assert.equal(support.status, 200);
      assert.ok(support.body.includes("faq-item") && support.body.includes("velavant@yandex.ru"));

      const press = await httpGet(port, "/press/");
      assert.equal(press.status, 200);
      assert.ok(press.body.includes("velavant_logo_1024.png") && press.body.includes("Deep Indigo"));
      assert.ok(press.body.includes('class="facts-table"') && press.body.includes('class="palette-strip"'), "Press page should render left-aligned facts table and compact palette strip");
      assert.ok(!press.body.includes("Subterra"), "Press page should not list Subterra while in rework");

      const subProj = await httpGet(port, "/projects/subterra/");
      assert.equal(subProj.status, 404);

      const missing = await httpGet(port, "/no-such-route/");
      assert.equal(missing.status, 404);
      assert.ok(missing.body.includes("404"));

      const traversal = await httpGet(port, "/..%2f.gitignore");
      assert.equal(traversal.status, 403);
    } finally {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("availability, store priority, and anti-AI style invariants hold", () => {
    assert.equal(hasActiveDownloads({ stores: [{ available: true, url: "https://velavant.ru/a.apk" }] }), true);
    assert.equal(hasActiveDownloads({ stores: [{ available: true, url: "javascript:alert(1)" }] }), false);
    assert.equal(hasActiveDownloads({ stores: [{ available: false, url: "https://velavant.ru/a.apk" }] }), false);
    assert.equal(isReleasedProject({ status: "released", stores: [{ available: true, url: "https://velavant.ru/a.apk" }] }), true);
    assert.equal(isReleasedProject({ status: "in_dev", stores: [{ available: true, url: "https://velavant.ru/a.apk" }] }), false);
    assert.equal(isReleasedProject({ status: "released", stores: [] }), false);
    assert.equal(getStatusClass({ status: "released", stores: [{ available: true, url: "https://velavant.ru/a.apk" }] }), "status-released");
    assert.equal(getStatusClass({ status: "in_dev", stores: [{ available: true, url: "https://velavant.ru/a.apk" }] }), "status-rc");
    assert.equal(getStatusClass({ status: "released", stores: [] }), "status-indev");
    assert.deepEqual(getPlatformKeys({ platforms: ["Android", "PC", "Web (HTML5)"] }), ["android", "pc", "web"]);

    // Official stores always outrank direct APK as the single Primary CTA
    const sortedWithOfficial = sortActiveStores({
      stores: [
        { id: "apk-direct", type: "apk", available: true, primary: true, url: "https://velavant.ru/app.apk" },
        { id: "rustore", type: "rustore", available: true, primary: false, url: "https://www.rustore.ru/catalog/app/test" }
      ]
    });
    assert.equal(sortedWithOfficial[0].storeType, "rustore");
    assert.equal(sortedWithOfficial[0].isPrimary, true);
    assert.equal(sortedWithOfficial[1].storeType, "apk");
    assert.equal(sortedWithOfficial[1].isPrimary, false);

    // Direct APK is Primary only when no official store is live
    const sortedApkOnly = sortActiveStores({
      stores: [
        { id: "apk-direct", type: "apk", available: true, primary: true, url: "https://velavant.ru/app.apk" },
        { id: "rustore", type: "rustore", available: false, primary: false, url: "" }
      ]
    });
    assert.equal(sortedApkOnly.length, 1);
    assert.equal(sortedApkOnly[0].storeType, "apk");
    assert.equal(sortedApkOnly[0].isPrimary, true);

    // Anti-AI CSS invariants (zero blur, zero radial orbs, zero neon aura, zero bare 1fr grids, local WOFF2 fonts)
    const cssRaw = fs.readFileSync(path.join(ROOT_DIR, "src", "styles", "main.css"), "utf8");
    const css = cssRaw.replace(/\/\*[\s\S]*?\*\//g, "");
    assert.ok(!/backdrop-filter/i.test(css), "CSS must not use backdrop-filter blur");
    assert.ok(!/radial-gradient/i.test(css), "CSS must not use radial-gradient orbs");
    assert.ok(!/velavantAura/i.test(css), "CSS must not contain velavantAura animation");
    assert.ok(!/background-clip:\s*text/i.test(css), "CSS must not use gradient text-clip");
    assert.ok(!/grid-template-columns:\s*1fr\b/i.test(css), "CSS must use minmax(0, 1fr) instead of bare 1fr");
    assert.ok(css.includes("/assets/fonts/pt-serif-700.woff2"), "CSS must self-host PT Serif WOFF2");
    assert.ok(css.includes("/assets/fonts/alegreya-sans-400.woff2"), "CSS must self-host Alegreya Sans WOFF2");
    assert.ok(css.includes("/assets/fonts/ibm-plex-mono-400.woff2"), "CSS must self-host IBM Plex Mono WOFF2");
    assert.ok(css.includes("opacity: 0.048"), "CSS film grain overlay should be opacity 0.048");
  });

  test("real project dist/ passes validateDist and has zero em-dash in <title> tags", () => {
    buildSite({ rootDir: ROOT_DIR });
    const report = validateDist({ rootDir: ROOT_DIR });
    assert.equal(report.ok, true, `Real dist errors: ${report.errors.join("; ")}`);

    const distPages = [
      "index.html",
      "en/index.html",
      "press/index.html",
      "support/index.html",
      "privacy/index.html",
      "terms/index.html",
      "projects/porubezhye/index.html",
      "privacy/porubezhye/index.html"
    ];
    for (const rel of distPages) {
      const html = fs.readFileSync(path.join(ROOT_DIR, "dist", rel), "utf8");
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      assert.ok(titleMatch, `Missing <title> in ${rel}`);
      assert.ok(!titleMatch[1].includes(" — "), `Unexpected em-dash in <title> of ${rel}: ${titleMatch[1]}`);
    }
  });

  test("conversion upgrades: 6/9 counters, footer Telegram, related games, JSON-LD, and promo catalog", () => {
    const projects = readJsonFile(path.join(ROOT_DIR, "data", "projects.json"));
    const trassa = projects.find((p) => p.slug === "trassa-0");
    const relatedForTrassa = pickRelatedProjects(trassa, projects, 3);
    assert.equal(relatedForTrassa.length, 3, "Should pick 3 related games");
    assert.ok(relatedForTrassa.every((p) => p.slug !== "trassa-0" && p.status === "released"), "Related games must exclude current game and only include released titles");

    const homeRu = fs.readFileSync(path.join(ROOT_DIR, "dist", "index.html"), "utf8");
    const homeEn = fs.readFileSync(path.join(ROOT_DIR, "dist", "en", "index.html"), "utf8");
    const pressRu = fs.readFileSync(path.join(ROOT_DIR, "dist", "press", "index.html"), "utf8");
    const pressEn = fs.readFileSync(path.join(ROOT_DIR, "dist", "en", "press", "index.html"), "utf8");
    const projRu = fs.readFileSync(path.join(ROOT_DIR, "dist", "projects", "trassa-0", "index.html"), "utf8");
    const projEn = fs.readFileSync(path.join(ROOT_DIR, "dist", "en", "projects", "trassa-0", "index.html"), "utf8");
    const soonProjRu = fs.readFileSync(path.join(ROOT_DIR, "dist", "projects", "gear-bastion", "index.html"), "utf8");

    assert.ok(homeRu.includes("7 релизов и 8 игр в разработке") && homeRu.includes("В разработке"), "RU home should reflect 7 releases and 8 in-dev titles");
    assert.ok(homeEn.includes("7 Releases &amp; 8 Games in Development") && homeEn.includes("In Development"), "EN home should reflect 7 releases and 8 in-dev titles");
    assert.ok(pressRu.includes("Каталог (15 проектов)") && pressRu.includes("7 проектов вышли в релиз"), "RU press page should reflect 7 released / 8 in-dev split");
    assert.ok(pressEn.includes("Catalog (15 Titles)") && pressEn.includes("Seven titles are released"), "EN press page should reflect 7 released / 8 in-dev split");
    assert.ok(!homeRu.includes("12 игр для Android"), "RU home must not contain stale 12-game counter");
    assert.ok(!homeEn.includes("12 Games for Android"), "EN home must not contain stale 12-game counter");

    for (const page of [homeRu, homeEn, projRu, projEn]) {
      const footerMatch = page.match(/<footer class="site-footer">[\s\S]*?<\/footer>/);
      assert.ok(footerMatch && footerMatch[0].includes("https://t.me/velavant_studio"), "Footer must include studio Telegram link");
      assert.ok(footerMatch && footerMatch[0].includes("https://vk.ru/velavant_studio"), "Footer must include studio VK link");
    }

    assert.ok(projRu.includes('id="related"') && projRu.includes("Другие игры Velavant"), "RU project page should render related games block");
    assert.ok(projEn.includes('id="related"') && projEn.includes("More Games by Velavant"), "EN project page should render related games block");
    assert.equal((projRu.match(/data-bucket="related"/g) || []).length, 3, "Related games section should render 3 cards");

    const extractJsonLd = (html) =>
      Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)).map((m) =>
        JSON.parse(m[1])
      );

    const homeSchemas = extractJsonLd(homeRu);
    const orgSchema = homeSchemas.find((s) => s["@type"] === "Organization");
    assert.ok(orgSchema, "Home should include Organization JSON-LD");
    assert.ok(Array.isArray(orgSchema.sameAs) && orgSchema.sameAs.includes("https://t.me/velavant_studio") && orgSchema.sameAs.includes("https://vk.ru/velavant_studio"), "Organization JSON-LD must include Telegram and VK links");
    assert.ok(homeSchemas.some((s) => s["@type"] === "WebSite"), "Home should include WebSite JSON-LD");

    const gameSchemas = extractJsonLd(projRu);
    assert.equal(gameSchemas.length, 1, "Project page should include 1 VideoGame JSON-LD block");
    assert.equal(gameSchemas[0]["@type"], "VideoGame");
    assert.equal(gameSchemas[0].url, "https://velavant.ru/projects/trassa-0/");
    assert.equal(gameSchemas[0].offers.availability, "https://schema.org/InStock");
    assert.ok(Array.isArray(gameSchemas[0].sameAs) && gameSchemas[0].sameAs.includes("https://appgallery.huawei.com/app/C120284811"));

    const site = readJsonFile(path.join(ROOT_DIR, "data", "site.json"));
    const gbSchemas = extractJsonLd(soonProjRu);
    assert.equal(gbSchemas.length, 1);
    assert.equal(gbSchemas[0].offers, undefined, "In-dev title must not emit InStock Offer");
    assert.ok(gbSchemas[0].sameAs.includes("https://velavant.itch.io/gear-bastion"));

    const mockSoonSchema = buildVideoGameJsonLd(site, { ...trassa, stores: [] }, "ru", site.brandAssets.ogImage);
    assert.equal(mockSoonSchema.offers, undefined, "Coming-soon title without active links must not emit Offer");

    const catalog = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "dist", "promo", "catalog.json"), "utf8"));
    assert.equal(catalog.schemaVersion, 1);
    assert.equal(catalog.gamesCount, catalog.games.length);
    assert.equal(catalog.games.length, 7, "Promo catalog should include only the 7 released games");
    assert.deepEqual(
      catalog.games.map((g) => g.slug),
      ["porubezhye", "crimson-dossier", "chasovoy-lar", "trassa-0", "prismforge", "proba-999", "shlyuz-7"],
      "Promo catalog should contain strictly the 7 released games"
    );
    assert.ok(catalog.games.some((g) => g.slug === "porubezhye" && g.spotlight === true));
    const probaEntry = catalog.games.find((g) => g.slug === "proba-999");
    const shlyuzEntry = catalog.games.find((g) => g.slug === "shlyuz-7");
    assert.ok(probaEntry && probaEntry.stores.apk && probaEntry.stores.pc, "Promo catalog must preserve both APK and PC ZIP for Proba 999");
    assert.ok(shlyuzEntry && shlyuzEntry.stores.apk && shlyuzEntry.stores.pc, "Promo catalog must preserve both APK and PC ZIP for Shlyuz-7");
  });

  test("Velavant Hit: data-stats-url, data-track mapping, honest /privacy/ disclosure, and unsafe URL guard", () => {
    assert.equal(getStoreTrackTarget({ id: "rustore" }, "rustore"), "rustore");
    assert.equal(getStoreTrackTarget({ id: "appgallery" }, "appgallery"), "appgallery");
    assert.equal(getStoreTrackTarget({ id: "apk-direct" }, "apk"), "apk");
    assert.equal(getStoreTrackTarget({ id: "pc-direct" }, "apk"), "pc");
    assert.equal(getStoreTrackTarget({ id: "itch" }, "itch"), "itch");
    assert.equal(getStoreTrackTarget({ id: "playgama" }, "playgama"), "playgama");
    assert.equal(getStoreTrackTarget({ id: "vkplay" }, "vkplay"), "vkplay");
    assert.equal(getStoreTrackTarget({ id: "vk" }, "vk"), "vk");
    assert.equal(getStoreTrackTarget({ id: "telegram" }, "telegram"), "tg");
    assert.equal(getStoreTrackTarget({ id: "unknown" }, "generic"), "other");

    const site = readJsonFile(path.join(ROOT_DIR, "data", "site.json"));
    assert.equal(site.statsIngestUrl, "https://functions.yandexcloud.net/d4el161ms2km79hghbit");

    const homeRu = fs.readFileSync(path.join(ROOT_DIR, "dist", "index.html"), "utf8");
    const homeEn = fs.readFileSync(path.join(ROOT_DIR, "dist", "en", "index.html"), "utf8");
    const porRu = fs.readFileSync(path.join(ROOT_DIR, "dist", "projects", "porubezhye", "index.html"), "utf8");
    const supportRu = fs.readFileSync(path.join(ROOT_DIR, "dist", "support", "index.html"), "utf8");
    const pressRu = fs.readFileSync(path.join(ROOT_DIR, "dist", "press", "index.html"), "utf8");
    const privacyIndex = fs.readFileSync(path.join(ROOT_DIR, "dist", "privacy", "index.html"), "utf8");
    const termsPage = fs.readFileSync(path.join(ROOT_DIR, "dist", "terms", "index.html"), "utf8");
    const notFoundPage = fs.readFileSync(path.join(ROOT_DIR, "dist", "404.html"), "utf8");
    const porPrivacy = fs.readFileSync(path.join(ROOT_DIR, "dist", "privacy", "porubezhye", "index.html"), "utf8");

    const expectedBodyAttr = `data-stats-url="${site.statsIngestUrl}"`;
    for (const [name, html, expectedPage] of [
      ["index.html", homeRu, "/"],
      ["en/index.html", homeEn, "/en/"],
      ["projects/porubezhye/index.html", porRu, "/projects/porubezhye/"],
      ["support/index.html", supportRu, "/support/"],
      ["press/index.html", pressRu, "/press/"],
      ["privacy/index.html", privacyIndex, "/privacy/"],
      ["404.html", notFoundPage, "_other"]
    ]) {
      assert.ok(html.includes(expectedBodyAttr), `Missing ${expectedBodyAttr} on ${name}`);
      assert.ok(html.includes(`data-stats-page="${expectedPage}"`), `Missing data-stats-page="${expectedPage}" on ${name}`);
    }

    assert.ok(porRu.includes('data-track="rustore"'), "Porubezhye page must track RuStore button");
    assert.ok(porRu.includes('data-track="apk"'), "Porubezhye page must track APK button");
    assert.ok(porRu.includes('data-track="pc"'), "Porubezhye page must track PC ZIP button");
    assert.ok(porRu.includes('data-track="itch"'), "Porubezhye page must track itch.io button");
    assert.ok(homeRu.includes('data-track="tg"') && supportRu.includes('data-track="tg"'), "Telegram links must carry data-track=tg");
    assert.ok(homeRu.includes('data-track="vk"') && supportRu.includes('data-track="vk"') && homeRu.includes("https://vk.ru/velavant_studio"), "VK links must carry data-track=vk");
    assert.ok(homeRu.includes('data-track="email"') && supportRu.includes('data-track="email"') && pressRu.includes('data-track="email"'), "Email links/buttons must carry data-track=email");

    // Playgama is primary CTA on the 3 Qualification web games
    for (const webSlug of ["vyshe-borta", "shred-yard", "pickup-rush"]) {
      const webHtml = fs.readFileSync(path.join(ROOT_DIR, "dist", "projects", webSlug, "index.html"), "utf8");
      assert.ok(
        /class="btn btn-primary btn-store btn-store-playgama[^"]*"[^>]*data-store="playgama" data-track="playgama"/.test(webHtml),
        `Playgama must be primary tracked CTA on /projects/${webSlug}/`
      );
    }

    // Honest site-level disclosures (no stale '0 счётчиков / 0 трекеров / zero-tracker')
    for (const html of [homeRu, homeEn, privacyIndex, termsPage]) {
      assert.ok(!/0 счётчиков|0 трекеров|0 site trackers|with 0 trackers|zero-tracker/i.test(html), "Stale zero-counter claim remained in HTML");
    }
    assert.ok(privacyIndex.includes("Yandex Cloud") && privacyIndex.includes("365 дней") && privacyIndex.includes("365 days"), "/privacy/ must honestly disclose anonymous counter in RU and EN");
    assert.ok(!porPrivacy.includes("Yandex Cloud"), "Per-game /privacy/<slug>/ must remain unchanged");

    // Unsafe statsIngestUrl must never be emitted to HTML
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-stats-guard-"));
    try {
      for (const badUrl of [
        "http://insecure.example/hit",
        "javascript:alert(1)",
        "https://user:pass@functions.yandexcloud.net/hit",
        "https://functions.yandexcloud.net/hit?token=secret",
        "https://functions.yandexcloud.net/hit#frag"
      ]) {
        const unsafeSite = JSON.parse(JSON.stringify(site));
        unsafeSite.statsIngestUrl = badUrl;
        buildSite({ rootDir: ROOT_DIR, distDir: tmpDir, site: unsafeSite });
        const unsafeHtml = fs.readFileSync(path.join(tmpDir, "index.html"), "utf8");
        assert.ok(!unsafeHtml.includes("data-stats-url="), `Unsafe statsIngestUrl must not be emitted: ${badUrl}`);
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test("Velavant Hit client runtime: domain/bot/prerender guards, client allowlists, referrerPolicy, and auxclick", () => {
    const siteJsCode = fs.readFileSync(path.join(ROOT_DIR, "src", "scripts", "site.js"), "utf8");

    function runSiteJs(opts) {
      const fetchCalls = [];
      const beaconCalls = [];
      const listeners = {};
      const bodyAttrs = {};
      if (opts.statsUrl !== undefined) bodyAttrs["data-stats-url"] = opts.statsUrl;
      if (opts.statsPage !== undefined) bodyAttrs["data-stats-page"] = opts.statsPage;
      const doc = {
        body: {
          style: {},
          getAttribute: (k) => (Object.prototype.hasOwnProperty.call(bodyAttrs, k) ? bodyAttrs[k] : null)
        },
        referrer: opts.referrer || "",
        visibilityState: opts.visibilityState || "visible",
        prerendering: Boolean(opts.prerendering),
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener: (ev, fn) => {
          listeners[ev] = listeners[ev] || [];
          listeners[ev].push(fn);
        }
      };
      const win = {
        location: {
          hostname: opts.hostname || "velavant.ru",
          pathname: opts.pathname || "/projects/porubezhye/",
          search: opts.search || "",
          hash: ""
        },
        innerWidth: 1440,
        addEventListener: () => {},
        clearTimeout: () => {},
        setTimeout: () => 0
      };
      if (opts.useFetch !== false) {
        win.fetch = (url, init) => {
          fetchCalls.push({ url, init });
          return Promise.resolve({ status: 204 });
        };
      }
      const nav = {
        webdriver: Boolean(opts.webdriver),
        sendBeacon: (url, body) => {
          beaconCalls.push({ url, body });
          return true;
        }
      };
      const ctx = {
        window: win,
        document: doc,
        navigator: nav,
        URL,
        URLSearchParams
      };
      vm.runInNewContext(siteJsCode, ctx);
      return { fetchCalls, beaconCalls, listeners };
    }

    const ingestUrl = "https://functions.yandexcloud.net/d4el161ms2km79hghbit";

    // 1. Local preview / non-prod host -> 0 requests
    assert.equal(runSiteJs({ statsUrl: ingestUrl, statsPage: "/", hostname: "127.0.0.1" }).fetchCalls.length, 0);
    assert.equal(runSiteJs({ statsUrl: ingestUrl, statsPage: "/", hostname: "localhost" }).fetchCalls.length, 0);

    // 2. Automated browser (webdriver) or legacy prerender -> 0 requests
    assert.equal(runSiteJs({ statsUrl: ingestUrl, statsPage: "/", webdriver: true }).fetchCalls.length, 0);
    assert.equal(runSiteJs({ statsUrl: ingestUrl, statsPage: "/", visibilityState: "prerender" }).fetchCalls.length, 0);

    // 3. Chrome speculative prerendering -> waits for prerenderingchange and fires once
    const pre = runSiteJs({
      statsUrl: ingestUrl,
      statsPage: "/projects/porubezhye/",
      prerendering: true,
      visibilityState: "hidden"
    });
    assert.equal(pre.fetchCalls.length, 0, "Must not send pageview while document.prerendering is true");
    assert.ok((pre.listeners.prerenderingchange || []).length === 1, "Must subscribe to prerenderingchange");
    pre.listeners.prerenderingchange.forEach((fn) => fn());
    pre.listeners.prerenderingchange.forEach((fn) => fn());
    assert.equal(pre.fetchCalls.length, 1, "Must send exactly 1 pageview once activated from prerender");

    // 4. Missing or non-https data-stats-url -> 0 requests
    assert.equal(runSiteJs({ statsUrl: "", statsPage: "/" }).fetchCalls.length, 0);
    assert.equal(runSiteJs({ statsUrl: "http://evil.example/hit", statsPage: "/" }).fetchCalls.length, 0);

    // 5. Unknown 404 pathname & arbitrary UTM PII must be scrubbed to _other / other BEFORE leaving browser
    const piiAttempt = runSiteJs({
      statsUrl: ingestUrl,
      statsPage: "_other",
      pathname: "/projects/alice@example.org/",
      referrer: "https://pikabu.ru/story/private-slug?user=secret@example.com",
      search: "?utm_campaign=alice%40example.org"
    });
    assert.equal(piiAttempt.fetchCalls.length, 1);
    assert.deepEqual(JSON.parse(piiAttempt.fetchCalls[0].init.body), {
      e: "pv",
      p: "_other",
      r: "pikabu.ru",
      u: "other"
    });
    assert.ok(!piiAttempt.fetchCalls[0].init.body.includes("alice"), "PII in pathname/UTM must never leave browser");
    assert.ok(!piiAttempt.fetchCalls[0].init.body.includes("secret"), "Referrer path/query PII must never leave browser");

    // 6. Production visit sends minimal CORS simple POST with referrerPolicy: no-referrer
    const prod = runSiteJs({
      statsUrl: ingestUrl,
      statsPage: "/projects/porubezhye/",
      hostname: "velavant.ru",
      pathname: "/projects/porubezhye/",
      referrer: "https://pikabu.ru/story/private-slug?user=secret@example.com",
      search: "?utm_source=pikabu&utm_campaign=Feat28&email=secret@example.com"
    });
    assert.equal(prod.fetchCalls.length, 1, "Expected exactly 1 pageview hit");
    const pvReq = prod.fetchCalls[0];
    assert.equal(pvReq.url, ingestUrl);
    assert.equal(pvReq.init.method, "POST");
    assert.equal(pvReq.init.mode, "cors");
    assert.equal(pvReq.init.credentials, "omit");
    assert.equal(pvReq.init.referrerPolicy, "no-referrer");
    assert.equal(pvReq.init.keepalive, true);
    assert.equal(pvReq.init.headers["Content-Type"], "text/plain;charset=UTF-8");
    assert.deepEqual(JSON.parse(pvReq.init.body), {
      e: "pv",
      p: "/projects/porubezhye/",
      r: "pikabu.ru",
      u: "feat28"
    });

    // 7. Delegated click and middle-click (auxclick button === 1) send click event
    const clickHandlers = prod.listeners.click || [];
    const auxHandlers = prod.listeners.auxclick || [];
    assert.ok(clickHandlers.length >= 1, "Expected delegated click handler");
    assert.ok(auxHandlers.length >= 1, "Expected delegated auxclick handler");
    const trackNode = { getAttribute: (k) => (k === "data-track" ? "rustore" : null) };
    const fakeEvent = {
      button: 0,
      target: { closest: (sel) => (sel === "[data-track]" ? trackNode : null) }
    };
    clickHandlers.forEach((fn) => fn(fakeEvent));
    assert.equal(prod.fetchCalls.length, 2, "Expected click hit after clicking tracked button");
    assert.deepEqual(JSON.parse(prod.fetchCalls[1].init.body), {
      e: "click",
      p: "/projects/porubezhye/",
      r: "pikabu.ru",
      u: "feat28",
      t: "rustore"
    });

    // Middle click triggers auxclick; right/left auxclick ignored
    auxHandlers.forEach((fn) => fn({ button: 2, target: fakeEvent.target }));
    assert.equal(prod.fetchCalls.length, 2, "Right-click auxclick must not record hit");
    auxHandlers.forEach((fn) => fn({ button: 1, target: fakeEvent.target }));
    assert.equal(prod.fetchCalls.length, 3, "Middle-click auxclick (button===1) must record hit");
    assert.equal(JSON.parse(prod.fetchCalls[2].init.body).t, "rustore");

    // 8. Fallback to sendBeacon when fetch is unavailable
    const noFetch = runSiteJs({
      statsUrl: ingestUrl,
      statsPage: "/",
      hostname: "velavant.ru",
      pathname: "/",
      useFetch: false
    });
    assert.equal(noFetch.fetchCalls.length, 0);
    assert.equal(noFetch.beaconCalls.length, 1);
    assert.equal(noFetch.beaconCalls[0].url, ingestUrl);
    assert.deepEqual(JSON.parse(noFetch.beaconCalls[0].body), {
      e: "pv",
      p: "/",
      r: "",
      u: ""
    });

    // 9. gp and beta UTM values are allowlisted for Google Play / closed testing
    const gpHit = runSiteJs({
      statsUrl: ingestUrl,
      statsPage: "/projects/porubezhye/",
      hostname: "velavant.ru",
      pathname: "/projects/porubezhye/",
      search: "?utm=gp"
    });
    assert.equal(JSON.parse(gpHit.fetchCalls[0].init.body).u, "gp");
    const betaHit = runSiteJs({
      statsUrl: ingestUrl,
      statsPage: "/projects/porubezhye/",
      hostname: "velavant.ru",
      pathname: "/projects/porubezhye/",
      search: "?utm=beta"
    });
    assert.equal(JSON.parse(betaHit.fetchCalls[0].init.body).u, "beta");
  });

  test("project pages include TG/VK follow strip and porubezhye puts menu screenshot last", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "velavant-follow-test-"));
    try {
      buildSite({ rootDir: ROOT_DIR, distDir: tmpDir });
      const porRu = fs.readFileSync(path.join(tmpDir, "projects", "porubezhye", "index.html"), "utf8");
      const porEn = fs.readFileSync(path.join(tmpDir, "en", "projects", "porubezhye", "index.html"), "utf8");
      assert.ok(porRu.includes('id="follow"') && porRu.includes("project-follow-strip"));
      assert.ok(porRu.includes('data-track="tg"') && porRu.includes('data-track="vk"'));
      assert.ok(porRu.includes("https://t.me/velavant_studio") && porRu.includes("https://vk.ru/velavant_studio"));
      assert.ok(porEn.includes('id="follow"') && porEn.includes("Follow Updates") && porEn.includes('data-track="tg"') && porEn.includes('data-track="vk"'));
      const idxSkills = porRu.indexOf("05_skills.webp");
      const idxBestiary = porRu.indexOf("06_bestiary.webp");
      const idxMenu = porRu.indexOf("01_menu.webp");
      assert.ok(idxSkills > 0 && idxBestiary > idxSkills && idxMenu > idxBestiary, "Porubezhye gallery should place 01_menu.webp after 05_skills and 06_bestiary");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  let passed = 0;
  for (const t of tests) {
    try {
      await t.fn();
      passed += 1;
      console.log(`PASS: ${t.name}`);
    } catch (err) {
      console.error(`FAIL: ${t.name}`);
      console.error(err);
      process.exitCode = 1;
    }
  }
  console.log(`\nTests summary: ${passed}/${tests.length} passed.`);
}

runTests();
