"use strict";

const { escapeHtml, sanitizeUrl, prefixPath } = require("../../scripts/utils");

function serializeJsonLd(structuredData) {
  if (!structuredData) return "";
  const items = Array.isArray(structuredData) ? structuredData.filter(Boolean) : [structuredData];
  if (items.length === 0) return "";
  return items
    .map((item) => {
      const safeJson = JSON.stringify(item)
        .replace(/</g, "\\u003c")
        .replace(/>/g, "\\u003e")
        .replace(/&/g, "\\u0026")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
      return `<script type="application/ld+json">${safeJson}</script>`;
    })
    .join("\n  ");
}

function renderLayout({
  site,
  lang,
  title,
  description,
  canonicalPath,
  altRuPath,
  altEnPath,
  ogImage,
  ogImageWidth,
  ogImageHeight,
  ogImageAlt,
  activeNav,
  structuredData,
  bodyHtml
}) {
  const t = site.i18n[lang] || site.i18n.ru;
  const homeUrl = prefixPath(lang, "/");
  const releasesUrl = `${homeUrl}#releases`;
  const inDevUrl = `${homeUrl}#in-dev`;
  const studioUrl = `${homeUrl}#studio`;
  const supportUrl = prefixPath(lang, "/support/");
  const pressUrl = prefixPath(lang, "/press/");
  const privacyUrl = "/privacy/";

  const safeCanonical = `${site.baseUrl}${sanitizeUrl(canonicalPath) || "/"}`;
  const safeAltRu = altRuPath ? `${site.baseUrl}${sanitizeUrl(altRuPath)}` : "";
  const safeAltEn = altEnPath ? `${site.baseUrl}${sanitizeUrl(altEnPath)}` : "";
  const safeOgImage = `${site.baseUrl}${sanitizeUrl(ogImage || site.brandAssets.ogImage || site.brandAssets.logo512)}`;
  const safeOgAlt = ogImageAlt || title;
  const ogSizeTags = [
    ogImageWidth ? `<meta property="og:image:width" content="${escapeHtml(String(ogImageWidth))}">` : "",
    ogImageHeight ? `<meta property="og:image:height" content="${escapeHtml(String(ogImageHeight))}">` : "",
    `<meta property="og:image:alt" content="${escapeHtml(safeOgAlt)}">`
  ]
    .filter(Boolean)
    .join("\n  ");

  const safeMarkFlat = sanitizeUrl(
    (site.brandAssets && site.brandAssets.markFlat) || "/assets/brand/velavant_mark_flat.svg"
  );

  const navItems = [
    { id: "games", href: releasesUrl, label: t.nav.games },
    { id: "indev", href: inDevUrl, label: t.nav.inDev },
    { id: "studio", href: studioUrl, label: t.nav.studio },
    { id: "support", href: supportUrl, label: t.nav.support },
    { id: "press", href: pressUrl, label: t.nav.press },
    { id: "privacy", href: privacyUrl, label: t.nav.privacy }
  ];

  const renderNavLinks = () =>
    navItems
      .map((item) => {
        const isCurrent = activeNav === item.id;
        const current = isCurrent ? ' aria-current="page"' : "";
        return `<a href="${escapeHtml(sanitizeUrl(item.href))}"${current}>${escapeHtml(item.label)}</a>`;
      })
      .join("\n        ");

  const ruHref = sanitizeUrl(altRuPath || "/");
  const enHref = sanitizeUrl(altEnPath || "/en/");
  const isRuActive = lang === "ru";
  const isEnActive = lang === "en";

  const hreflangTags = [
    safeAltRu ? `<link rel="alternate" hreflang="ru" href="${escapeHtml(safeAltRu)}">` : "",
    safeAltEn ? `<link rel="alternate" hreflang="en" href="${escapeHtml(safeAltEn)}">` : "",
    safeAltRu ? `<link rel="alternate" hreflang="x-default" href="${escapeHtml(safeAltRu)}">` : ""
  ]
    .filter(Boolean)
    .join("\n  ");

  const jsonLdHtml = serializeJsonLd(structuredData);
  const safeTelegramUrl = sanitizeUrl(site.telegramUrl);
  const safeVkUrl = sanitizeUrl(site.vkUrl);
  let safeStatsUrl = "";
  const rawStatsUrl = sanitizeUrl(site.statsIngestUrl);
  if (rawStatsUrl && rawStatsUrl.startsWith("https://")) {
    try {
      const parsed = new URL(rawStatsUrl);
      if (parsed.protocol === "https:" && !parsed.username && !parsed.password && !parsed.search && !parsed.hash) {
        safeStatsUrl = parsed.toString();
      }
    } catch (_) {
      safeStatsUrl = "";
    }
  }
  const safeCanonicalPath = sanitizeUrl(canonicalPath) || "/";
  const rawYandexVerification = typeof site.yandexVerification === "string" ? site.yandexVerification.trim() : "";
  const yandexVerificationTag =
    safeCanonicalPath === "/" && /^[a-f0-9]{8,64}$/i.test(rawYandexVerification)
      ? `\n  <meta name="yandex-verification" content="${escapeHtml(rawYandexVerification)}">`
      : "";
  const statsPage = safeCanonicalPath.startsWith("/") && safeCanonicalPath.endsWith("/") ? safeCanonicalPath : "_other";
  const bodyStatsAttr = safeStatsUrl
    ? ` data-stats-url="${escapeHtml(safeStatsUrl)}" data-stats-page="${escapeHtml(statsPage)}"`
    : "";
  const footerTelegramLink = safeTelegramUrl
    ? `\n        <a href="${escapeHtml(safeTelegramUrl)}" target="_blank" rel="noopener noreferrer" data-track="tg">${escapeHtml((t.footer && t.footer.telegramLabel) || "Telegram")}</a>`
    : "";
  const footerVkLink = safeVkUrl
    ? `\n        <a href="${escapeHtml(safeVkUrl)}" target="_blank" rel="noopener noreferrer" data-track="vk">${escapeHtml((t.footer && t.footer.vkLabel) || "VK")}</a>`
    : "";

  return `<!DOCTYPE html>
<html lang="${escapeHtml(t.htmlLang)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark">
  <meta name="theme-color" content="#090B12">${yandexVerificationTag}
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(safeCanonical)}">
  ${hreflangTags}
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="${escapeHtml(site.brand)}">
  <meta property="og:locale" content="${escapeHtml(t.locale)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${escapeHtml(safeCanonical)}">
  <meta property="og:image" content="${escapeHtml(safeOgImage)}">
  ${ogSizeTags}
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(safeOgImage)}">
  <meta name="twitter:image:alt" content="${escapeHtml(safeOgAlt)}">
  <link rel="icon" type="image/png" href="${escapeHtml(sanitizeUrl(site.brandAssets.logo216))}">
  <link rel="apple-touch-icon" href="${escapeHtml(sanitizeUrl(site.brandAssets.logo216))}">
  <link rel="preload" href="/assets/fonts/pt-serif-700.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="preload" href="/assets/fonts/alegreya-sans-400.woff2" as="font" type="font/woff2" crossorigin>
  <link rel="stylesheet" href="/assets/main.css">${jsonLdHtml ? `\n  ${jsonLdHtml}` : ""}
</head>
<body${bodyStatsAttr}>
  <a class="skip-link" href="#main-content">${escapeHtml(t.skipToContent)}</a>

  <header class="site-header">
    <div class="container header-inner">
      <a class="brand-link" href="${escapeHtml(homeUrl)}" aria-label="${escapeHtml(t.aria.homeLink)}">
        <span class="brand-mark-wrap">
          <img src="${escapeHtml(safeMarkFlat)}" alt="${escapeHtml(site.brand)}" width="34" height="34">
        </span>
        <span class="brand-wordmark">${escapeHtml(site.brand.toUpperCase())}</span>
      </a>

      <nav class="nav-links" aria-label="${escapeHtml(t.aria.mainNav)}">
        ${renderNavLinks()}
      </nav>

      <div class="header-actions">
        <div class="lang-switch" role="group" aria-label="${escapeHtml(t.aria.langSwitch)}">
          <a class="lang-btn${isRuActive ? " is-active" : ""}" href="${escapeHtml(ruHref)}"${isRuActive ? ' aria-current="page"' : ""}>RU</a>
          <a class="lang-btn${isEnActive ? " is-active" : ""}" href="${escapeHtml(enHref)}"${isEnActive ? ' aria-current="page"' : ""}>EN</a>
        </div>
        <button type="button" class="mobile-menu-btn" id="mobileMenuBtn" aria-label="${escapeHtml(t.aria.openMenu)}" data-open-label="${escapeHtml(t.aria.openMenu)}" data-close-label="${escapeHtml(t.aria.closeMenu)}" aria-expanded="false" aria-controls="mobileNav">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <line x1="4" y1="7" x2="20" y2="7"></line>
            <line x1="4" y1="12" x2="20" y2="12"></line>
            <line x1="4" y1="17" x2="20" y2="17"></line>
          </svg>
        </button>
      </div>
    </div>

    <nav class="mobile-nav" id="mobileNav" aria-label="${escapeHtml(t.aria.mainNav)}">
      <div class="container mobile-nav-list">
        ${renderNavLinks()}
      </div>
    </nav>
  </header>

  <main id="main-content">
${bodyHtml}
  </main>

  <footer class="site-footer">
    <div class="container footer-inner">
      <div>© ${escapeHtml(site.copyrightYear)} ${escapeHtml(site.brand)} · ${escapeHtml(site.domain)} · ${escapeHtml(t.footer.note)}</div>
      <div class="footer-links">
        <a href="${escapeHtml(releasesUrl)}">${escapeHtml(t.nav.games)}</a>
        <a href="${escapeHtml(supportUrl)}">${escapeHtml(t.nav.support)}</a>
        <a href="${escapeHtml(privacyUrl)}">${escapeHtml(t.nav.privacy)}</a>
        <a href="/terms/">${escapeHtml(t.nav.terms || "Terms")}</a>
        <a href="${escapeHtml(pressUrl)}">${escapeHtml(t.nav.press)}</a>${footerTelegramLink}${footerVkLink}
      </div>
    </div>
  </footer>

  <div class="toast" id="toast" role="status" aria-live="polite"></div>
  <script src="/assets/site.js" defer></script>
</body>
</html>
`;
}

module.exports = { renderLayout };
