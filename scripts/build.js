"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  escapeHtml,
  sanitizeUrl,
  assertSafeProjectSlug,
  readJsonFile,
  writeFileEnsuringDir,
  copyDirRecursive,
  prefixPath,
  readImageDimensions
} = require("./utils");
const { renderLayout } = require("../src/templates/layout");
const {
  hasActiveDownloads,
  isReleasedProject,
  renderHomePage,
  renderProjectPage,
  renderPrivacyIndexPage,
  renderProjectPrivacyPage,
  renderTermsPage,
  renderSupportPage,
  renderPressPage,
  renderNotFoundPage
} = require("../src/templates/pages");

const DEFAULT_ROOT = path.resolve(__dirname, "..");

function buildSitemapXml(baseUrl, routes) {
  const uniqueRoutes = Array.from(new Set(routes));
  const urls = uniqueRoutes
    .map(
      (route) => `  <url>
    <loc>${escapeHtml(`${baseUrl}${route}`)}</loc>
  </url>`
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function buildRobotsTxt(baseUrl) {
  return `User-agent: *
Allow: /

Sitemap: ${baseUrl}/sitemap.xml
`;
}

function buildStudioJsonLd(site, lang) {
  const t = site.i18n[lang] || site.i18n.ru;
  const safeTelegram = sanitizeUrl(site.telegramUrl);
  const safeVk = sanitizeUrl(site.vkUrl);
  const logoUrl = `${site.baseUrl}${sanitizeUrl((site.brandAssets && site.brandAssets.logo512) || "/assets/brand/velavant_logo_512.png")}`;
  const org = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: site.brand,
    url: site.baseUrl,
    logo: logoUrl,
    email: site.email
  };
  const sameAs = [safeTelegram, safeVk].filter(Boolean);
  if (sameAs.length) {
    org.sameAs = sameAs;
  }
  const website = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: t.siteTitle,
    url: `${site.baseUrl}${prefixPath(lang, "/")}`,
    inLanguage: lang === "ru" ? "ru" : "en",
    publisher: {
      "@type": "Organization",
      name: site.brand,
      url: site.baseUrl
    }
  };
  return [org, website];
}

function buildVideoGameJsonLd(site, project, lang, defaultOgImage) {
  const loc = project[lang] || project.ru;
  const route = prefixPath(lang, `/projects/${project.slug}/`);
  const ogImg = sanitizeUrl((project.assets && project.assets.ogImage) || defaultOgImage);
  const activeStoreUrls = (project.stores || [])
    .filter((st) => st && st.available && st.url)
    .map((st) => sanitizeUrl(st.url))
    .filter((u) => u && u.startsWith("https://"));

  const platforms = Array.isArray(project.platforms)
    ? project.platforms.map((p) => (p === "Web" ? "Web Browser" : p === "PC" ? "Windows" : p))
    : [];

  const data = {
    "@context": "https://schema.org",
    "@type": "VideoGame",
    name: loc.fullTitle || loc.title,
    description: loc.shortDesc,
    url: `${site.baseUrl}${route}`,
    image: `${site.baseUrl}${ogImg}`,
    inLanguage: lang === "ru" ? "ru" : "en",
    genre: loc.genre,
    applicationCategory: "Game",
    operatingSystem: platforms.join(", "),
    author: {
      "@type": "Organization",
      name: site.brand,
      url: site.baseUrl
    },
    publisher: {
      "@type": "Organization",
      name: site.brand,
      url: site.baseUrl
    }
  };
  if (isReleasedProject(project) && activeStoreUrls.length > 0) {
    data.offers = {
      "@type": "Offer",
      price: "0",
      priceCurrency: lang === "ru" ? "RUB" : "USD",
      availability: "https://schema.org/InStock",
      url: activeStoreUrls[0]
    };
  }
  if (project.version) {
    data.softwareVersion = String(project.version);
  }
  if (activeStoreUrls.length > 0) {
    data.sameAs = activeStoreUrls;
  }
  return data;
}

function buildPromoCatalog(site, projects) {
  const games = projects
    .filter(isReleasedProject)
    .map((p) => {
      const stores = {};
      for (const st of p.stores || []) {
        if (!st || !st.available || !st.url) continue;
        const clean = sanitizeUrl(st.url);
        if (!clean || !clean.startsWith("https://")) continue;
        const isPcZip =
          String(st.id || "").toLowerCase() === "pc-direct" ||
          /\.zip(?:$|\?)/i.test(clean);
        const key = isPcZip ? "pc" : String(st.type || st.id || "store").toLowerCase();
        if (!stores[key]) {
          stores[key] = clean;
        }
      }
      return {
        slug: p.slug,
        packageId: p.packageId || "",
        version: p.version || "",
        platforms: Array.isArray(p.platforms) ? p.platforms : [],
        ageRating: p.ageRating || "",
        spotlight: p.spotlight === true,
        title: {
          ru: p.ru && p.ru.title ? p.ru.title : p.slug,
          en: p.en && p.en.title ? p.en.title : p.slug
        },
        genre: {
          ru: p.ru && p.ru.genre ? p.ru.genre : "",
          en: p.en && p.en.genre ? p.en.genre : ""
        },
        shortDesc: {
          ru: p.ru && p.ru.shortDesc ? p.ru.shortDesc : "",
          en: p.en && p.en.shortDesc ? p.en.shortDesc : ""
        },
        url: {
          ru: `${site.baseUrl}/projects/${p.slug}/`,
          en: `${site.baseUrl}/en/projects/${p.slug}/`
        },
        icon: p.assets && p.assets.icon ? `${site.baseUrl}${sanitizeUrl(p.assets.icon)}` : "",
        stores
      };
    });

  return {
    schemaVersion: 1,
    studio: site.brand,
    website: site.baseUrl,
    telegram: sanitizeUrl(site.telegramUrl) || "",
    gamesCount: games.length,
    games
  };
}

function buildSite(options = {}) {
  const rootDir = options.rootDir || DEFAULT_ROOT;
  const distDir = options.distDir || path.join(rootDir, "dist");
  const dataDir = options.dataDir || path.join(rootDir, "data");
  const srcDir = options.srcDir || path.join(rootDir, "src");
  const assetsDir = options.assetsDir || path.join(rootDir, "assets");

  const site = options.site || readJsonFile(path.join(dataDir, "site.json"));
  const projectsRaw = options.projects || readJsonFile(path.join(dataDir, "projects.json"));
  const projects = [...projectsRaw].sort((a, b) => (a.order || 0) - (b.order || 0));

  for (const project of projects) {
    assertSafeProjectSlug(project.slug);
  }

  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  // Copy static assets (only active projects listed in data/projects.json) and styles/scripts
  const distAssetsDir = path.join(distDir, "assets");
  fs.mkdirSync(distAssetsDir, { recursive: true });
  if (fs.existsSync(assetsDir)) {
    for (const entry of fs.readdirSync(assetsDir, { withFileTypes: true })) {
      if (entry.name === "projects") continue;
      const srcPath = path.join(assetsDir, entry.name);
      const dstPath = path.join(distAssetsDir, entry.name);
      if (entry.isDirectory()) {
        copyDirRecursive(srcPath, dstPath);
      } else if (entry.isFile()) {
        fs.copyFileSync(srcPath, dstPath);
      }
    }
    const srcProjectsAssetsDir = path.join(assetsDir, "projects");
    if (fs.existsSync(srcProjectsAssetsDir)) {
      const distProjectsAssetsDir = path.join(distAssetsDir, "projects");
      fs.mkdirSync(distProjectsAssetsDir, { recursive: true });
      for (const project of projects) {
        const srcProjDir = path.join(srcProjectsAssetsDir, project.slug);
        if (fs.existsSync(srcProjDir)) {
          copyDirRecursive(srcProjDir, path.join(distProjectsAssetsDir, project.slug));
        }
      }
    }
  }
  fs.copyFileSync(
    path.join(srcDir, "styles", "main.css"),
    path.join(distAssetsDir, "main.css")
  );
  fs.copyFileSync(
    path.join(srcDir, "scripts", "site.js"),
    path.join(distAssetsDir, "site.js")
  );

  const sitemapRoutes = [];
  const defaultOgImage = site.brandAssets.ogImage || site.brandAssets.logo512;
  const ogDimCache = new Map();

  const normalizedDistDir = path.resolve(distDir);
  const resolveOgMeta = (relImagePath, ogImageAlt) => {
    const imgPath = relImagePath || defaultOgImage;
    if (!ogDimCache.has(imgPath)) {
      const absImg = path.resolve(distDir, imgPath.replace(/^\/+/, ""));
      const isInsideDist = absImg.startsWith(normalizedDistDir + path.sep);
      ogDimCache.set(imgPath, isInsideDist ? readImageDimensions(absImg) : null);
    }
    const dims = ogDimCache.get(imgPath);
    return {
      ogImage: imgPath,
      ogImageWidth: dims ? dims.width : undefined,
      ogImageHeight: dims ? dims.height : undefined,
      ogImageAlt
    };
  };

  const writeRouteHtml = (routePath, html, includeInSitemap = true) => {
    const cleanRoute = routePath === "/" ? "" : routePath.replace(/^\/|\/$/g, "");
    const outPath = cleanRoute
      ? path.join(distDir, cleanRoute, "index.html")
      : path.join(distDir, "index.html");
    writeFileEnsuringDir(outPath, html);
    if (includeInSitemap) {
      sitemapRoutes.push(routePath);
    }
  };

  // Home RU & EN
  for (const lang of ["ru", "en"]) {
    const t = site.i18n[lang];
    const route = prefixPath(lang, "/");
    const html = renderLayout({
      site,
      lang,
      title: t.siteTitle,
      description: t.siteDescription,
      canonicalPath: route,
      altRuPath: "/",
      altEnPath: "/en/",
      ...resolveOgMeta(defaultOgImage, t.siteTitle),
      activeNav: "games",
      structuredData: buildStudioJsonLd(site, lang),
      bodyHtml: renderHomePage(site, projects, lang)
    });
    writeRouteHtml(route, html);
  }

  // Project detail pages RU & EN
  for (const project of projects) {
    for (const lang of ["ru", "en"]) {
      const loc = project[lang];
      const route = prefixPath(lang, `/projects/${project.slug}/`);
      const html = renderLayout({
        site,
        lang,
        title: `${loc.fullTitle || loc.title} · ${site.brand}`,
        description: loc.shortDesc,
        canonicalPath: route,
        altRuPath: `/projects/${project.slug}/`,
        altEnPath: `/en/projects/${project.slug}/`,
        ...resolveOgMeta(project.assets.ogImage || defaultOgImage, `${loc.fullTitle || loc.title} · ${site.brand}`),
        activeNav: isReleasedProject(project) ? "games" : "indev",
        structuredData: buildVideoGameJsonLd(site, project, lang, defaultOgImage),
        bodyHtml: renderProjectPage(site, project, lang, projects)
      });
      writeRouteHtml(route, html);
    }
  }

  // Support & Press pages RU & EN
  for (const lang of ["ru", "en"]) {
    const t = site.i18n[lang];
    const supportRoute = prefixPath(lang, "/support/");
    writeRouteHtml(
      supportRoute,
      renderLayout({
        site,
        lang,
        title: `${t.nav.support} · ${site.brand}`,
        description: t.sections.contactsSub,
        canonicalPath: supportRoute,
        altRuPath: "/support/",
        altEnPath: "/en/support/",
        ...resolveOgMeta(defaultOgImage, `${t.nav.support} · ${site.brand}`),
        activeNav: "support",
        bodyHtml: renderSupportPage(site, projects, lang)
      })
    );

    const pressRoute = prefixPath(lang, "/press/");
    writeRouteHtml(
      pressRoute,
      renderLayout({
        site,
        lang,
        title: `${t.nav.press} · ${site.brand}`,
        description: t.siteDescription,
        canonicalPath: pressRoute,
        altRuPath: "/press/",
        altEnPath: "/en/press/",
        ...resolveOgMeta(defaultOgImage, `${t.nav.press} · ${site.brand}`),
        activeNav: "press",
        bodyHtml: renderPressPage(site, projects, lang)
      })
    );
  }

  // Bilingual Privacy Policy pages (RU + EN on canonical URLs)
  writeRouteHtml(
    "/privacy/",
    renderLayout({
      site,
      lang: "ru",
      title: `Privacy Policy / Политика конфиденциальности · ${site.brand}`,
      description: `Bilingual RU/EN Privacy Policy for ${site.brand} (${site.domain}) and studio games.`,
      canonicalPath: "/privacy/",
      altRuPath: "/privacy/#ru",
      altEnPath: "/privacy/#en",
      ...resolveOgMeta(defaultOgImage, `Privacy Policy · ${site.brand}`),
      activeNav: "privacy",
      bodyHtml: renderPrivacyIndexPage(site, projects)
    })
  );

  for (const project of projects) {
    const route = `/privacy/${project.slug}/`;
    const privDesc =
      (project.privacy && project.privacy.summary && project.privacy.summary.en) ||
      `Bilingual RU/EN Privacy Policy for ${project.en.title} (${project.packageId || project.slug}) by ${site.brand}.`;
    const privacyDocTitle =
      project.ru.title === project.en.title
        ? project.ru.title
        : `${project.ru.title} / ${project.en.title}`;
    writeRouteHtml(
      route,
      renderLayout({
        site,
        lang: "ru",
        title: `${privacyDocTitle} · Privacy Policy · ${site.brand}`,
        description: privDesc,
        canonicalPath: route,
        altRuPath: `${route}#ru`,
        altEnPath: `${route}#en`,
        ...resolveOgMeta(project.assets.ogImage || defaultOgImage, `${project.en.title} · Privacy Policy · ${site.brand}`),
        activeNav: "privacy",
        bodyHtml: renderProjectPrivacyPage(site, project)
      })
    );
  }

  // Bilingual Terms of Use (RU + EN on canonical /terms/)
  writeRouteHtml(
    "/terms/",
    renderLayout({
      site,
      lang: "ru",
      title: `Terms of Use / Условия использования · ${site.brand}`,
      description: `Bilingual RU/EN Terms of Use for ${site.brand} (${site.domain}), games, applications, and official press kit.`,
      canonicalPath: "/terms/",
      altRuPath: "/terms/#ru",
      altEnPath: "/terms/#en",
      ...resolveOgMeta(defaultOgImage, `Terms of Use · ${site.brand}`),
      activeNav: "privacy",
      bodyHtml: renderTermsPage(site, projects)
    })
  );

  // 404.html
  const notFoundHtml = renderLayout({
    site,
    lang: "ru",
    title: site.i18n.ru.notFound.title,
    description: site.i18n.ru.notFound.text,
    canonicalPath: "/404.html",
    altRuPath: "/",
    altEnPath: "/en/",
    ...resolveOgMeta(defaultOgImage, site.i18n.ru.notFound.title),
    activeNav: "",
    bodyHtml: renderNotFoundPage(site)
  });
  writeFileEnsuringDir(path.join(distDir, "404.html"), notFoundHtml);

  // GitHub Pages & SEO root artifacts + static tracker-free cross-promo catalog
  writeFileEnsuringDir(path.join(distDir, "CNAME"), `${site.domain}\n`);
  writeFileEnsuringDir(path.join(distDir, ".nojekyll"), "");
  writeFileEnsuringDir(path.join(distDir, "robots.txt"), buildRobotsTxt(site.baseUrl));
  writeFileEnsuringDir(path.join(distDir, "sitemap.xml"), buildSitemapXml(site.baseUrl, sitemapRoutes));
  writeFileEnsuringDir(
    path.join(distDir, "promo", "catalog.json"),
    `${JSON.stringify(buildPromoCatalog(site, projects), null, 2)}\n`
  );

  return {
    distDir,
    routesCount: sitemapRoutes.length,
    routes: sitemapRoutes
  };
}

if (require.main === module) {
  const result = buildSite();
  console.log(`Built Velavant static site: ${result.routesCount} routes -> ${result.distDir}`);
}

module.exports = {
  buildSite,
  buildSitemapXml,
  buildRobotsTxt,
  buildStudioJsonLd,
  buildVideoGameJsonLd,
  buildPromoCatalog
};
