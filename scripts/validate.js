"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  getForbiddenBrandPatterns,
  readJsonFile,
  readImageDimensions
} = require("./utils");

const DEFAULT_ROOT = path.resolve(__dirname, "..");
const MAX_PROJECT_IMAGE_BYTES = 350 * 1024;

function walkFiles(dir) {
  const result = [];
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...walkFiles(full));
    } else if (entry.isFile()) {
      result.push(full);
    }
  }
  return result;
}

function resolveDistTarget(distDir, currentHtmlFile, refUrl) {
  const withoutHash = refUrl.split("#")[0].split("?")[0];
  if (!withoutHash) return { ok: true };

  let targetPath;
  if (withoutHash.startsWith("/")) {
    targetPath = path.join(distDir, withoutHash.replace(/^\/+/, ""));
  } else {
    targetPath = path.resolve(path.dirname(currentHtmlFile), withoutHash);
  }

  const normalizedDist = path.resolve(distDir);
  const normalizedTarget = path.resolve(targetPath);
  if (
    normalizedTarget !== normalizedDist &&
    !normalizedTarget.startsWith(normalizedDist + path.sep)
  ) {
    return { ok: false, reason: `escapes dist root: ${refUrl}` };
  }

  if (fs.existsSync(normalizedTarget) && fs.statSync(normalizedTarget).isFile()) {
    return { ok: true };
  }
  const indexCandidate = path.join(normalizedTarget, "index.html");
  if (fs.existsSync(indexCandidate) && fs.statSync(indexCandidate).isFile()) {
    return { ok: true };
  }

  return { ok: false, reason: `target missing: ${refUrl}` };
}

function validateDist(options = {}) {
  const rootDir = options.rootDir || DEFAULT_ROOT;
  const distDir = options.distDir || path.join(rootDir, "dist");
  const dataDir = options.dataDir || path.join(rootDir, "data");
  const errors = [];

  if (!fs.existsSync(distDir)) {
    return { ok: false, errors: [`dist directory not found: ${distDir}`], checkedPages: 0 };
  }

  const forbiddenPatterns = getForbiddenBrandPatterns({
    rootDir,
    forbiddenPatterns: options.forbiddenPatterns,
    forbiddenBrandsFile: options.forbiddenBrandsFile
  });
  const site = options.site || readJsonFile(path.join(dataDir, "site.json"), { rootDir, forbiddenPatterns });
  const projects = options.projects || readJsonFile(path.join(dataDir, "projects.json"), { rootDir, forbiddenPatterns });

  // 1. Required root files & local self-hosted fonts/brand mark
  const requiredFiles = [
    "CNAME",
    ".nojekyll",
    "robots.txt",
    "sitemap.xml",
    "promo/catalog.json",
    "404.html",
    "assets/main.css",
    "assets/site.js",
    "assets/brand/velavant_mark_flat.svg",
    "assets/fonts/pt-serif-400.woff2",
    "assets/fonts/pt-serif-700.woff2",
    "assets/fonts/alegreya-sans-400.woff2",
    "assets/fonts/alegreya-sans-500.woff2",
    "assets/fonts/alegreya-sans-700.woff2",
    "assets/fonts/ibm-plex-mono-400.woff2"
  ];
  for (const rel of requiredFiles) {
    const abs = path.join(distDir, rel);
    if (!fs.existsSync(abs)) {
      errors.push(`Missing required file: ${rel}`);
    }
  }

  const cnamePath = path.join(distDir, "CNAME");
  if (fs.existsSync(cnamePath)) {
    const cnameValue = fs.readFileSync(cnamePath, "utf8").trim();
    if (cnameValue !== site.domain) {
      errors.push(`CNAME mismatch: expected "${site.domain}", got "${cnameValue}"`);
    }
  }

  // 2. Required routes
  const requiredRoutes = [
    "/",
    "/en/",
    "/privacy/",
    "/terms/",
    "/support/",
    "/en/support/",
    "/press/",
    "/en/press/"
  ];
  for (const project of projects) {
    requiredRoutes.push(
      `/projects/${project.slug}/`,
      `/en/projects/${project.slug}/`,
      `/privacy/${project.slug}/`
    );
  }

  for (const route of requiredRoutes) {
    const relHtml = route === "/" ? "index.html" : path.join(route.replace(/^\/|\/$/g, ""), "index.html");
    const absHtml = path.join(distDir, relHtml);
    if (!fs.existsSync(absHtml)) {
      errors.push(`Missing required route: ${route} (${relHtml})`);
    }
  }

  // 3. Validate all HTML pages
  const allFiles = walkFiles(distDir);
  const htmlFiles = allFiles.filter((f) => f.endsWith(".html"));

  const trackerPatterns = [
    /googletagmanager\.com/i,
    /google-analytics\.com/i,
    /mc\.yandex\.ru/i,
    /connect\.facebook\.net/i,
    /fonts\.googleapis\.com/i,
    /fonts\.gstatic\.com/i,
    /<script[^>]+src=["']https?:\/\//i,
    /<link[^>]+rel=["']stylesheet["'][^>]+href=["']https?:\/\//i
  ];

  // Check CSS has zero external CDN imports and all @font-face urls resolve locally in dist
  const cssPath = path.join(distDir, "assets", "main.css");
  if (fs.existsSync(cssPath)) {
    const cssContent = fs.readFileSync(cssPath, "utf8");
    if (/fonts\.googleapis\.com|fonts\.gstatic\.com|@import\s+url\(["']?https?:/i.test(cssContent)) {
      errors.push("Forbidden external font/CSS CDN reference in assets/main.css");
    }
    const fontBlocks = cssContent.match(/@font-face\s*\{[^}]*\}/gi) || [];
    for (const block of fontBlocks) {
      const urlRe = /url\(\s*["']?([^"')]+)["']?\s*\)/gi;
      let fm;
      while ((fm = urlRe.exec(block)) !== null) {
        const fontUrl = fm[1].trim();
        if (/^(?:https?:)?\/\//i.test(fontUrl) || !fontUrl.startsWith("/assets/fonts/")) {
          errors.push(`Non-local @font-face url in assets/main.css: ${fontUrl}`);
        } else {
          const cleanFontRel = fontUrl.split(/[?#]/)[0].replace(/^\/+/, "");
          if (!fs.existsSync(path.join(distDir, cleanFontRel))) {
            errors.push(`Missing local font referenced in assets/main.css: ${fontUrl}`);
          }
        }
      }
    }
  }

  for (const htmlFile of htmlFiles) {
    const relName = path.relative(distDir, htmlFile).replace(/\\/g, "/");
    const content = fs.readFileSync(htmlFile, "utf8");

    for (const pattern of forbiddenPatterns) {
      if (pattern.test(content)) {
        errors.push(`Brand isolation violation detected in ${relName}`);
        break;
      }
    }

    for (const pattern of trackerPatterns) {
      if (pattern.test(content)) {
        errors.push(`Forbidden third-party tracker/script matched ${pattern} in ${relName}`);
      }
    }

    if (!/<title>[^<]+<\/title>/i.test(content)) {
      errors.push(`Missing or empty <title> in ${relName}`);
    }
    if (!/<meta\s+name="description"\s+content="[^"]+"/i.test(content)) {
      errors.push(`Missing meta description in ${relName}`);
    }
    if (!/<link\s+rel="canonical"\s+href="https:\/\/[^"]+"/i.test(content)) {
      errors.push(`Missing canonical link in ${relName}`);
    }
    if (!/<meta\s+property="og:title"\s+content="[^"]+"/i.test(content)) {
      errors.push(`Missing og:title in ${relName}`);
    }
    if (!/<meta\s+property="og:image"\s+content="https:\/\/[^"]+"/i.test(content)) {
      errors.push(`Missing og:image in ${relName}`);
    } else {
      const ogImgMatch = content.match(/<meta\s+property="og:image"\s+content="https:\/\/[^/]+(\/[^"]+)"/i);
      if (!ogImgMatch) {
        errors.push(`Invalid og:image URL (missing asset path) in ${relName}`);
      } else {
        const ogResolved = resolveDistTarget(distDir, htmlFile, ogImgMatch[1]);
        if (!ogResolved.ok) {
          errors.push(`Broken og:image asset in ${relName}: ${ogResolved.reason}`);
        } else {
          const ogRel = ogImgMatch[1].split("#")[0].split("?")[0];
          const ogAbs = path.join(distDir, ogRel.replace(/^\/+/, ""));
          const dims = readImageDimensions(ogAbs);
          if (!dims || dims.width !== 1200 || dims.height !== 630) {
            const got = dims ? `${dims.width}x${dims.height}` : "unknown";
            errors.push(`Invalid og:image dimensions in ${relName}: expected 1200x630, got ${got}`);
          }
        }
      }
    }
    if (!/<meta\s+property="og:image:width"\s+content="1200"/i.test(content)) {
      errors.push(`Invalid or missing og:image:width (expected 1200) in ${relName}`);
    }
    if (!/<meta\s+property="og:image:height"\s+content="630"/i.test(content)) {
      errors.push(`Invalid or missing og:image:height (expected 630) in ${relName}`);
    }
    if (!/<meta\s+property="og:image:alt"\s+content="[^"]+"/i.test(content)) {
      errors.push(`Missing og:image:alt in ${relName}`);
    }
    if (!/<meta\s+name="twitter:card"\s+content="summary_large_image"/i.test(content)) {
      errors.push(`Missing twitter:card in ${relName}`);
    }
    if (!/<meta\s+name="twitter:image"\s+content="https:\/\/[^"]+"/i.test(content)) {
      errors.push(`Missing twitter:image in ${relName}`);
    }

    if (/lorem\s+ipsum/i.test(content) || /\b(?:TODO|TBD):/i.test(content)) {
      errors.push(`Placeholder text detected in ${relName}`);
    }

    // Check bilingual legal pages requirement (/privacy/, /privacy/<slug>/, /terms/)
    const isPrivacyIndex = relName === "privacy/index.html";
    const projectPrivacyMatch = relName.match(/^privacy\/([^/]+)\/index\.html$/);
    const isTermsPage = relName === "terms/index.html";

    if (isPrivacyIndex || projectPrivacyMatch || isTermsPage) {
      if (!/lang="ru"/i.test(content) || !/lang="en"/i.test(content)) {
        errors.push(`Legal page must include both RU and EN sections: ${relName}`);
      }
      if (!content.includes(site.email)) {
        errors.push(`Legal page missing developer contact email (${site.email}): ${relName}`);
      }
      if (isPrivacyIndex || projectPrivacyMatch) {
        if (!content.includes("152-ФЗ") || !content.includes("GDPR")) {
          errors.push(`Privacy page must reference 152-ФЗ and GDPR compliance: ${relName}`);
        }
      }
      if (projectPrivacyMatch) {
        const slug = projectPrivacyMatch[1];
        const proj = projects.find((p) => p.slug === slug);
        if (proj && proj.packageId && !content.includes(proj.packageId)) {
          errors.push(`Project privacy page missing packageId "${proj.packageId}": ${relName}`);
        }
      }
    }

    // Check href & src references
    const attrRegex = /\b(?:href|src)="([^"]*)"/gi;
    let match;
    while ((match = attrRegex.exec(content)) !== null) {
      const ref = match[1].trim();
      if (!ref) {
        errors.push(`Empty href/src attribute in ${relName}`);
        continue;
      }
      if (/^(javascript:|vbscript:|data:text\/html)/i.test(ref)) {
        errors.push(`Unsafe URL scheme "${ref}" in ${relName}`);
        continue;
      }
      if (/^http:\/\//i.test(ref)) {
        errors.push(`Insecure http:// reference "${ref}" in ${relName}`);
        continue;
      }
      if (/^(https:\/\/|mailto:|#)/i.test(ref)) {
        continue;
      }
      const resolved = resolveDistTarget(distDir, htmlFile, ref);
      if (!resolved.ok) {
        errors.push(`Broken internal reference in ${relName}: ${resolved.reason}`);
      }
    }
  }

  // 4. Validate sitemap.xml
  const sitemapPath = path.join(distDir, "sitemap.xml");
  if (fs.existsSync(sitemapPath)) {
    const sitemap = fs.readFileSync(sitemapPath, "utf8");
    for (const route of requiredRoutes) {
      const expectedLoc = `${site.baseUrl}${route}`;
      if (!sitemap.includes(`<loc>${expectedLoc}</loc>`)) {
        errors.push(`sitemap.xml missing route: ${expectedLoc}`);
      }
    }
  }

  // 4.5 Validate static tracker-free promo catalog JSON
  const promoCatalogPath = path.join(distDir, "promo", "catalog.json");
  if (fs.existsSync(promoCatalogPath)) {
    const rawCatalog = fs.readFileSync(promoCatalogPath, "utf8");
    for (const pattern of forbiddenPatterns) {
      if (pattern.test(rawCatalog)) {
        errors.push("Brand isolation violation detected in promo/catalog.json");
        break;
      }
    }
    try {
      const parsedCatalog = JSON.parse(rawCatalog);
      if (!parsedCatalog || !Array.isArray(parsedCatalog.games) || parsedCatalog.games.length === 0) {
        errors.push("Invalid promo/catalog.json: games array must be non-empty");
      }
    } catch (err) {
      errors.push(`Invalid JSON in promo/catalog.json: ${err.message}`);
    }
  }

  // 5. Validate project assets (only active projects, image weights < 350 KB)
  const activeSlugs = new Set(projects.map((p) => p.slug));
  const projectAssetsDir = path.join(distDir, "assets", "projects");
  if (fs.existsSync(projectAssetsDir)) {
    for (const entry of fs.readdirSync(projectAssetsDir, { withFileTypes: true })) {
      if (entry.isDirectory() && !activeSlugs.has(entry.name)) {
        errors.push(`Orphan project assets directory in dist: assets/projects/${entry.name}`);
      }
    }
    for (const imgFile of walkFiles(projectAssetsDir)) {
      const stat = fs.statSync(imgFile);
      if (stat.size > MAX_PROJECT_IMAGE_BYTES) {
        const relImg = path.relative(distDir, imgFile).replace(/\\/g, "/");
        errors.push(
          `Project image exceeds 350 KB limit: ${relImg} (${(stat.size / 1024).toFixed(1)} KB)`
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    checkedPages: htmlFiles.length
  };
}

if (require.main === module) {
  const report = validateDist();
  if (!report.ok) {
    console.error(`Validation FAILED (${report.errors.length} issue(s)):`);
    for (const err of report.errors) {
      console.error(` - ${err}`);
    }
    process.exit(1);
  }
  console.log(`Validation PASSED: ${report.checkedPages} HTML pages verified, 0 errors.`);
}

module.exports = { validateDist };
