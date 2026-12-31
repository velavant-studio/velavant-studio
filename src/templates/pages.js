"use strict";

const { escapeHtml, sanitizeUrl, prefixPath } = require("../../scripts/utils");

function formatProjectVersion(version, lang) {
  if (!version) return "";
  if (typeof version === "object") {
    return version[lang] || version.ru || "";
  }
  return String(version);
}

function getProjectCover(project, lang) {
  if (lang === "en" && project.assets.coverEn) {
    return sanitizeUrl(project.assets.coverEn);
  }
  return sanitizeUrl(project.assets.coverRu);
}

const ALLOWED_STORE_TYPES = new Set([
  "apk",
  "appgallery",
  "rustore",
  "vkplay",
  "yandex",
  "telegram",
  "vk",
  "getapps",
  "galaxy",
  "googleplay",
  "steam",
  "itch",
  "crazygames",
  "playgama"
]);

const OFFICIAL_STORE_RANK = {
  rustore: 1,
  appgallery: 2,
  vkplay: 3,
  yandex: 4,
  vk: 5,
  telegram: 6,
  playgama: 7,
  itch: 8,
  googleplay: 9,
  steam: 10,
  getapps: 11,
  galaxy: 12,
  crazygames: 13
};

function normalizeStoreType(raw) {
  if (typeof raw !== "string") return "generic";
  const value = raw.trim().toLowerCase();
  if (value === "apk-direct") return "apk";
  if (ALLOWED_STORE_TYPES.has(value)) return value;
  return "generic";
}

function resolveStoreKey(primaryVal, fallbackVal) {
  const first = typeof primaryVal === "string" ? primaryVal.trim() : "";
  if (first) return first;
  return typeof fallbackVal === "string" ? fallbackVal.trim() : "";
}

function isDirectBuildStore(st, storeType) {
  const id = typeof st.id === "string" ? st.id.trim().toLowerCase() : "";
  return storeType === "apk" || id === "apk-direct" || id === "pc-direct";
}

const TRACKABLE_STORE_TARGETS = new Set([
  "rustore",
  "appgallery",
  "apk",
  "pc",
  "itch",
  "playgama",
  "vkplay",
  "vk",
  "tg",
  "email",
  "other"
]);

function getStoreTrackTarget(st, storeType) {
  const id = st && typeof st.id === "string" ? st.id.trim().toLowerCase() : "";
  if (id === "pc-direct") return "pc";
  if (storeType === "telegram") return "tg";
  if (TRACKABLE_STORE_TARGETS.has(storeType)) return storeType;
  return "other";
}

function sortActiveStores(project) {
  const active = (project.stores || [])
    .map((st, idx) => {
      if (!st || !st.available) return null;
      const url = sanitizeUrl(st.url);
      if (!url) return null;
      const storeType = normalizeStoreType(resolveStoreKey(st.type, st.id));
      const direct = isDirectBuildStore(st, storeType);
      const id = typeof st.id === "string" ? st.id.trim().toLowerCase() : "";
      const rank = direct
        ? id === "pc-direct"
          ? 21
          : 20
        : Object.prototype.hasOwnProperty.call(OFFICIAL_STORE_RANK, storeType)
          ? OFFICIAL_STORE_RANK[storeType]
          : 15;
      return {
        st,
        url,
        storeType,
        direct,
        primaryFlag: Boolean(st.primary),
        rank,
        idx
      };
    })
    .filter(Boolean);

  active.sort((a, b) => {
    // Official stores ALWAYS come before direct APK/PC builds
    if (a.direct !== b.direct) return a.direct ? 1 : -1;
    // Among official stores, honor explicit primary flag first, then store rank
    if (!a.direct && a.primaryFlag !== b.primaryFlag) return a.primaryFlag ? -1 : 1;
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.idx - b.idx;
  });

  return active.map((item, pos) => ({
    ...item,
    isPrimary: pos === 0
  }));
}

function renderStoreIcon(storeType, size = 16, extraClass = "btn-icon") {
  const s = Number(size) || 16;
  const cls = escapeHtml(extraClass);
  if (storeType === "apk") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>`;
  }
  if (storeType === "appgallery") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3.5" y="4" width="17" height="16.5" rx="3"/>
                <path d="M8.5 9.5a3.5 3.5 0 0 0 7 0"/>
              </svg>`;
  }
  if (storeType === "rustore") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3.5" y="3.5" width="17" height="17" rx="3"/>
                <path d="M8.5 15.5V8.5h4.2a2.3 2.3 0 0 1 0 4.6H8.5"/>
                <path d="M12.6 13.1L15.8 15.5"/>
              </svg>`;
  }
  if (storeType === "vkplay") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="4.5" width="18" height="15" rx="3"/>
                <polygon points="10 8.8 16 12 10 15.2" fill="currentColor" stroke="none"/>
              </svg>`;
  }
  if (storeType === "yandex") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="9"/>
                <path d="M13.5 17V7h-1.8a2.7 2.7 0 0 0 0 5.4h1.8"/>
                <path d="M11.6 12.4L9 17"/>
              </svg>`;
  }
  if (storeType === "telegram") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 4L3 11.2l6.2 2.2L18 7.5l-6.4 7.7 0.2 4.8 3.2-3.1 4.4 2.6L21 4z"/>
              </svg>`;
  }
  if (storeType === "vk") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3.5" y="3.5" width="17" height="17" rx="3"/>
                <path d="M7.5 9.5c.4 3.4 2.3 5.5 5 5.5v-5.5m0 3.2c1.2-.3 2.5-1.4 3.2-3.2m-3.2 3.2c1.3.4 2.5 1.3 3.4 2.3"/>
              </svg>`;
  }
  if (storeType === "getapps") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M6 8h12l1 12H5L6 8z"/>
                <path d="M9 8V6a3 3 0 0 1 6 0v2"/>
              </svg>`;
  }
  if (storeType === "itch") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="3" y="6.5" width="18" height="11.5" rx="3"/>
                <path d="M7.5 12h3M9 10.5v3"/>
                <circle cx="15.2" cy="11.3" r="0.9" fill="currentColor" stroke="none"/>
                <circle cx="17.2" cy="13.2" r="0.9" fill="currentColor" stroke="none"/>
              </svg>`;
  }
  if (storeType === "galaxy" || storeType === "googleplay" || storeType === "steam" || storeType === "crazygames" || storeType === "playgama") {
    return `<svg class="${cls}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polygon points="6 4 20 12 6 20 6 4"/>
              </svg>`;
  }
  return "";
}

function getActiveStoreBadges(project, lang) {
  const activeStoreKeys = new Set();
  for (const st of project.stores || []) {
    if (st && st.available && sanitizeUrl(st.url)) {
      const rawId = typeof st.id === "string" ? st.id.trim().toLowerCase() : "";
      const rawType = typeof st.type === "string" ? st.type.trim().toLowerCase() : "";
      if (rawId) activeStoreKeys.add(rawId);
      if (rawType) activeStoreKeys.add(rawType);
      const stType = normalizeStoreType(resolveStoreKey(st.type, st.id));
      if (stType !== "generic") activeStoreKeys.add(stType);
    }
  }

  return (project.storeBadges || [])
    .filter((b) => {
      if (!b || !b.label || !(b.label[lang] || b.label.ru)) return false;
      const rawId = typeof b.id === "string" ? b.id.trim().toLowerCase() : "";
      const rawStore = typeof b.store === "string" ? b.store.trim().toLowerCase() : "";
      const storeType = normalizeStoreType(resolveStoreKey(b.store, b.id));
      if (rawId && activeStoreKeys.has(rawId)) return false;
      if (rawStore && activeStoreKeys.has(rawStore)) return false;
      if (storeType !== "generic" && activeStoreKeys.has(storeType)) return false;
      return true;
    })
    .map((b) => ({
      raw: b,
      text: b.label[lang] || b.label.ru,
      tone: b.tone || "neutral",
      storeType: normalizeStoreType(resolveStoreKey(b.store, b.id))
    }));
}

function renderStoreButtons(project, lang, options = {}) {
  const compact = Boolean(options.compact);
  const inlineSublabel = Boolean(options.inlineSublabel);
  const showIcons = options.showIcons !== false;
  const stores = sortActiveStores(project);

  return stores
    .map(({ st, url, storeType, isPrimary }) => {
      const label = (st.label && (st.label[lang] || st.label.ru)) || st.id;
      const sublabel = (st.sublabel && (st.sublabel[lang] || st.sublabel.ru)) || "";
      const baseCls = isPrimary ? "btn btn-primary" : "btn btn-secondary";
      const storeCls = storeType !== "generic" ? ` btn-store btn-store-${storeType}` : "";
      const stackedCls = sublabel && !inlineSublabel ? " btn-store-stacked" : "";
      const sizeCls = compact ? " btn-sm" : "";
      const iconHtml = showIcons ? renderStoreIcon(storeType, sublabel && !inlineSublabel ? 18 : 16, "btn-icon") : "";

      let textHtml;
      if (sublabel && inlineSublabel) {
        textHtml = `<span class="store-btn-inline"><span class="store-btn-sub-inline">${escapeHtml(sublabel)}</span> <span>${escapeHtml(label)}</span></span>`;
      } else if (sublabel) {
        textHtml = `<span class="store-btn-copy"><span class="store-btn-sub">${escapeHtml(sublabel)}</span><span class="store-btn-title">${escapeHtml(label)}</span></span>`;
      } else {
        textHtml = `<span>${escapeHtml(label)}</span>`;
      }

      const innerHtml = iconHtml ? `${iconHtml}${textHtml}` : textHtml;
      const trackTarget = getStoreTrackTarget(st, storeType);
      return `<a class="${baseCls}${storeCls}${stackedCls}${sizeCls}" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" data-store="${escapeHtml(storeType)}" data-track="${escapeHtml(trackTarget)}">${innerHtml}</a>`;
    })
    .join("\n              ");
}

function renderProjectStoreStatuses(project, lang) {
  const badges = getActiveStoreBadges(project, lang);
  if (!badges.length) return "";
  const items = badges
    .map((b) => {
      const toneClass =
        b.tone === "review"
          ? "store-status-review"
          : b.tone === "soon"
            ? "store-status-soon"
            : "store-status-neutral";
      const storeClass = b.storeType !== "generic" ? ` store-badge-${b.storeType}` : "";
      const iconHtml = b.storeType !== "generic" ? renderStoreIcon(b.storeType, 14, "store-badge-icon") : "";
      return `<span class="store-status-item ${toneClass}${storeClass}" data-store="${escapeHtml(b.storeType)}">${iconHtml}<span>${escapeHtml(b.text)}</span></span>`;
    })
    .join("\n              ");
  return `<div class="store-status-list">
              ${items}
            </div>`;
}

function extractCompactStoreLabel(text, lang) {
  const cleaned = String(text || "").trim();
  if (lang === "ru") {
    const mReview = cleaned.match(/^На модерации в\s+(.+?)(?:\s*·\s*скоро.*)?$/i);
    if (mReview) return mReview[1].trim();
    const mSoon = cleaned.match(/^(?:Готовится к (?:релизу|публикации) в|Готовится для|Планируется в)\s+(.+)$/i);
    if (mSoon) return mSoon[1].trim();
  } else {
    const mReviewEn = cleaned.match(/^In\s+(.+?)\s+review(?:\s*(\([^)]+\)))?(?:\s*·\s*coming soon.*)?$/i);
    if (mReviewEn) return `${mReviewEn[1].trim()}${mReviewEn[2] ? ` ${mReviewEn[2]}` : ""}`;
    const mSoonEn = cleaned.match(/^(?:Preparing for|Coming soon to|Planned for)\s+(.+?)(?:\s+release)?(?:\s*(\([^)]+\)))?$/i);
    if (mSoonEn) return `${mSoonEn[1].trim()}${mSoonEn[2] ? ` ${mSoonEn[2]}` : ""}`;
  }
  return cleaned;
}

function formatQuietStatusLine(project, lang) {
  const badges = getActiveStoreBadges(project, lang);
  if (!badges.length) return "";
  const isRu = lang === "ru";
  const reviewItems = badges.filter((b) => b.tone === "review").map((b) => extractCompactStoreLabel(b.text, lang));
  const soonItems = badges.filter((b) => b.tone !== "review").map((b) => extractCompactStoreLabel(b.text, lang));
  const parts = [];
  if (reviewItems.length) {
    parts.push(`${isRu ? "На модерации" : "In review"}: ${reviewItems.join(" · ")}`);
  }
  if (soonItems.length) {
    parts.push(`${isRu ? "Скоро" : "Coming soon"}: ${soonItems.join(" · ")}`);
  }
  return parts.join(" · ");
}

function formatCardBadgeShort(project, lang) {
  const badges = getActiveStoreBadges(project, lang);
  if (!badges.length) return "";
  const isRu = lang === "ru";
  const target = badges.find((b) => b.tone === "review") || badges[0];
  const shortStoreNames = {
    appgallery: "AppGallery",
    rustore: "RuStore",
    vkplay: "VK Play",
    yandex: isRu ? "Яндекс Игры" : "Yandex Games",
    vk: isRu ? "VK / ОК" : "VK / OK",
    telegram: "Telegram",
    crazygames: "CrazyGames",
    playgama: "Playgama",
    itch: "itch.io"
  };
  const name = shortStoreNames[target.storeType] || extractCompactStoreLabel(target.text, lang);
  const state = target.tone === "review" ? (isRu ? "модерация" : "in review") : isRu ? "скоро" : "soon";
  return `${name} · ${state}`;
}

function getCardPrimaryCtaText(entry, project, lang) {
  const isRu = lang === "ru";
  const isWeb = getPlatformKeys(project).includes("web");
  const { st, storeType } = entry;
  const id = typeof st.id === "string" ? st.id.trim().toLowerCase() : "";

  if (storeType === "rustore") return isRu ? "Скачать в RuStore" : "Get on RuStore";
  if (storeType === "appgallery") return isRu ? "Открыть в AppGallery" : "Get on AppGallery";
  if (storeType === "vkplay") return isRu ? "Открыть в VK Play" : "Play on VK Play";
  if (storeType === "itch") {
    return isWeb
      ? isRu ? "Играть на itch.io" : "Play on itch.io"
      : isRu ? "Открыть на itch.io" : "Open on itch.io";
  }
  if (storeType === "playgama") return isRu ? "Играть на Playgama" : "Play on Playgama";
  if (storeType === "yandex") return isRu ? "Играть в Яндекс Играх" : "Play on Yandex Games";
  if (storeType === "vk") return isRu ? "Играть в VK" : "Play on VK";
  if (storeType === "telegram") return isRu ? "Открыть в Telegram" : "Play in Telegram";
  if (storeType === "apk") {
    if (id === "pc-direct") return isRu ? "Скачать для ПК" : "Download PC ZIP";
    return isRu ? "Скачать APK" : "Download APK";
  }
  return (st.label && (st.label[lang] || st.label.ru)) || st.id;
}

function getCardSecondaryShortLabel(entry, lang) {
  const isRu = lang === "ru";
  const { st, storeType } = entry;
  const id = typeof st.id === "string" ? st.id.trim().toLowerCase() : "";
  const fullLabel = (st.label && (st.label[lang] || st.label.ru)) || st.id;

  if (id === "pc-direct") return isRu ? "ПК ZIP" : "PC ZIP";
  if (storeType === "apk" || id === "apk-direct") {
    const sizeMatch = fullLabel.match(/(~?\d+\s*(?:МБ|MB))/i);
    return sizeMatch ? `APK · ${sizeMatch[1].replace(/^~/, "")}` : "APK";
  }
  if (storeType === "playgama") return "Playgama";
  if (storeType === "itch") return "itch.io";
  if (storeType === "rustore") return "RuStore";
  if (storeType === "appgallery") return "AppGallery";
  if (storeType === "vkplay") return "VK Play";
  return fullLabel;
}

function getPrimaryGenre(genreStr) {
  const parts = String(genreStr || "")
    .split("·")
    .map((s) => s.trim())
    .filter(Boolean);
  return parts[0] || String(genreStr || "").trim();
}

function formatPlatformsDisplay(platforms, lang) {
  const isRu = lang === "ru";
  return (platforms || [])
    .map((p) => {
      const val = String(p || "").trim();
      if (isRu && /^PC$/i.test(val)) return "ПК";
      if (isRu && /^Web\s*\(HTML5\)$/i.test(val)) return "HTML5";
      if (!isRu && /^Web\s*\(HTML5\)$/i.test(val)) return "HTML5";
      return val;
    })
    .join(" / ");
}

function hasActiveDownloads(project) {
  return (project.stores || []).some((st) => st && st.available && sanitizeUrl(st.url));
}

function isReleasedProject(project) {
  return Boolean(project && project.status === "released" && hasActiveDownloads(project));
}

function getPlatformKeys(project) {
  const keys = new Set();
  for (const raw of project.platforms || []) {
    const val = String(raw || "").trim().toLowerCase();
    if (!val) continue;
    if (val.includes("android")) keys.add("android");
    if (val === "pc" || val === "пк" || val.includes("windows") || /\bpc\b/.test(val)) keys.add("pc");
    if (val.includes("web") || val.includes("html5")) keys.add("web");
  }
  return Array.from(keys);
}

function getStatusClass(project) {
  if (!hasActiveDownloads(project)) return "status-indev";
  if (project.status !== "released") return "status-rc";
  return "status-released";
}

function pickSpotlightMedia(project, lang) {
  const loc = project[lang];
  const shots = (project.assets.screenshots || []).filter((s) => s && sanitizeUrl(s.src));
  const gameplayShots = shots.filter((s) => !/(^|\/)\d*_?menu\./i.test(s.src));
  const pool = gameplayShots.length >= 2 ? gameplayShots : shots;

  if (pool.length >= 2 && pool[0].aspect === "portrait") {
    const first = pool[0];
    const second =
      pool.find((s, i) => i > 0 && /(ostrog|camp|verdict|workbench|deck|cascade|tuning|garage)/i.test(s.src)) || pool[1];
    return {
      mode: "pair",
      items: [first, second].map((s) => ({
        src: sanitizeUrl(s.src),
        alt: (s.alt && (s.alt[lang] || s.alt.ru)) || loc.title
      }))
    };
  }

  return {
    mode: "single",
    items: [
      {
        src: getProjectCover(project, lang),
        alt: loc.coverAlt || loc.title
      }
    ]
  };
}

function renderCatalogCard(project, site, lang, bucket) {
  const isRu = lang === "ru";
  const loc = project[lang];
  const projectUrl = prefixPath(lang, `/projects/${project.slug}/`);
  const cover = getProjectCover(project, lang);
  const platformKeys = getPlatformKeys(project).join(" ");
  const shortGenre = getPrimaryGenre(loc.genre);
  const platformsDisplay = formatPlatformsDisplay(project.platforms, lang);
  const stores = sortActiveStores(project);

  let footHtml;
  const showStoreCta = bucket !== "soon" && stores.length > 0;
  if (showStoreCta) {
    const primary = stores[0];
    const secondaries = stores.slice(1, 3);
    const primaryLabel = getCardPrimaryCtaText(primary, project, lang);
    const primaryCls = primary.storeType !== "generic" ? ` card-cta btn-store-${primary.storeType}` : " card-cta";

    let rightHtml = "";
    if (secondaries.length > 0) {
      const secLinks = secondaries
        .map(
          (entry) =>
            `<a class="card-sub-link" href="${escapeHtml(entry.url)}" target="_blank" rel="noopener noreferrer" data-store="${escapeHtml(entry.storeType)}" data-track="${escapeHtml(getStoreTrackTarget(entry.st, entry.storeType))}">${escapeHtml(getCardSecondaryShortLabel(entry, lang))}</a>`
        )
        .join(`<span class="card-sub-sep" aria-hidden="true">·</span>`);
      rightHtml = `<span class="card-sub-group">${secLinks}</span>`;
    } else {
      const badgeShort = formatCardBadgeShort(project, lang);
      if (badgeShort) {
        rightHtml = `<span class="card-sub">${escapeHtml(badgeShort)}</span>`;
      } else {
        const sizeMatch = ((primary.st.label && (primary.st.label[lang] || primary.st.label.ru)) || "").match(
          /(~?\d+\s*(?:МБ|MB))/i
        );
        if (sizeMatch) {
          rightHtml = `<span class="card-sub">${escapeHtml(sizeMatch[1].replace(/^~/, ""))}</span>`;
        }
      }
    }

    footHtml = `<a class="${primaryCls.trim()}" href="${escapeHtml(primary.url)}" target="_blank" rel="noopener noreferrer" data-store="${escapeHtml(primary.storeType)}" data-track="${escapeHtml(getStoreTrackTarget(primary.st, primary.storeType))}"><span>${escapeHtml(primaryLabel)}</span><span class="cta-arrow" aria-hidden="true">→</span></a>
              ${rightHtml}`;
  } else {
    const badgeShort =
      bucket === "soon"
        ? isRu
          ? "В разработке"
          : "In development"
        : formatCardBadgeShort(project, lang) || (isRu ? "Скоро" : "Coming soon");
    footHtml = `<a class="card-cta" href="${escapeHtml(projectUrl)}"><span>${escapeHtml(isRu ? "Страница игры" : "Game Page")}</span><span class="cta-arrow" aria-hidden="true">→</span></a>
              <span class="card-sub">${escapeHtml(badgeShort)}</span>`;
  }

  return `<article class="card${bucket === "soon" ? " card-soon" : ""}" data-game-card="${escapeHtml(project.slug)}" data-bucket="${escapeHtml(bucket)}" data-platforms="${escapeHtml(platformKeys)}">
          <a class="card-shot catalog-media-link" href="${escapeHtml(projectUrl)}" aria-label="${escapeHtml(loc.title)}">
            <img src="${escapeHtml(cover)}" alt="${escapeHtml(loc.coverAlt || loc.title)}" width="1024" height="500" loading="lazy">
          </a>
          <div class="card-body">
            <p class="meta-line"><span>${escapeHtml(shortGenre)}</span> · <span class="nowrap">${escapeHtml(platformsDisplay)}</span></p>
            <h3 class="card-title"><a href="${escapeHtml(projectUrl)}">${escapeHtml(loc.title)}</a></h3>
            <p class="card-desc">${escapeHtml(loc.shortDesc)}</p>
            <div class="card-foot">
              ${footHtml}
            </div>
          </div>
        </article>`;
}

function renderSpotlightSection(spotlight, site, lang) {
  if (!spotlight) return "";
  const isRu = lang === "ru";
  const loc = spotlight[lang];
  const projectUrl = prefixPath(lang, `/projects/${spotlight.slug}/`);
  const media = pickSpotlightMedia(spotlight, lang);
  const shortGenre = getPrimaryGenre(loc.genre);
  const platformsDisplay = formatPlatformsDisplay(spotlight.platforms, lang);
  const versionRaw = formatProjectVersion(spotlight.version, lang);
  const versionDisplay = versionRaw ? (versionRaw.startsWith("v") ? versionRaw : `v${versionRaw}`) : "";
  const platformKeys = getPlatformKeys(spotlight).join(" ");

  const factsList =
    Array.isArray(loc.highlights) && loc.highlights.length
      ? loc.highlights.slice(0, 3)
      : (loc.features || []).slice(0, 3).map((f) => f.title);

  const factsHtml = factsList.length
    ? `<ul class="spot-facts">
              ${factsList.map((item) => `<li>${escapeHtml(item)}</li>`).join("\n              ")}
            </ul>`
    : "";

  const storeButtons = renderStoreButtons(spotlight, lang, {
    compact: false,
    inlineSublabel: true,
    showIcons: false
  });
  const quietStatus = formatQuietStatusLine(spotlight, lang);

  const mediaItemsHtml = media.items
    .map(
      (img) =>
        `<a class="spot-shot-link" href="${escapeHtml(projectUrl)}" aria-label="${escapeHtml(img.alt)}"><img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt)}" loading="eager"></a>`
    )
    .join("\n            ");

  return `    <section class="spotlight" aria-label="${escapeHtml(isRu ? "Главный релиз" : "Featured Release")}">
      <div class="container">
        <article class="spotlight-grid" data-game-card="${escapeHtml(spotlight.slug)}" data-bucket="spotlight" data-platforms="${escapeHtml(platformKeys)}">
          <div class="spot-media spot-media-${media.mode}">
            ${mediaItemsHtml}
          </div>
          <div class="spot-body">
            <div>
              <p class="meta-line"><b>${escapeHtml(isRu ? "Флагман" : "Featured")}</b> · ${escapeHtml(shortGenre)} · <span class="nowrap">${escapeHtml(platformsDisplay)}${versionDisplay ? ` · ${escapeHtml(versionDisplay)}` : ""}</span></p>
              <h2 class="spot-title"><a href="${escapeHtml(projectUrl)}">${escapeHtml(loc.title)}</a></h2>
              <p class="spot-desc">${escapeHtml(loc.shortDesc)}</p>
              ${factsHtml}
            </div>
            <div>
              <div class="actions">
                ${storeButtons}
                <a class="btn btn-link" href="${escapeHtml(projectUrl)}"><span>${escapeHtml(isRu ? "Страница игры" : "Game Page")}</span><span class="cta-arrow" aria-hidden="true">→</span></a>
              </div>
              ${quietStatus ? `<p class="quiet-status">${escapeHtml(quietStatus)}</p>` : ""}
            </div>
          </div>
        </article>
      </div>
    </section>`;
}

function renderHomePage(site, projects, lang) {
  const t = site.i18n[lang];
  const isRu = lang === "ru";
  const filterLabels = t.filter || {
    ariaLabel: isRu ? "Фильтр игр по платформам" : "Filter games by platform",
    all: isRu ? "Все" : "All",
    android: "Android",
    pc: isRu ? "ПК" : "PC",
    web: isRu ? "Браузер" : "Browser"
  };

  const available = projects.filter(isReleasedProject);
  const comingSoon = projects.filter((p) => !isReleasedProject(p));
  const spotlight =
    available.find((p) => p.spotlight === true) ||
    available.find((p) => p.featured === true) ||
    available.find((p) => p.flagship === true) ||
    available[0] ||
    null;

  const catalogRemaining = available.filter((p) => !spotlight || p.slug !== spotlight.slug);
  const desktopMobileCatalog = catalogRemaining.filter((p) => {
    const keys = getPlatformKeys(p);
    return keys.includes("android") || keys.includes("pc");
  });
  const webCatalog = catalogRemaining.filter((p) => {
    const keys = getPlatformKeys(p);
    return !keys.includes("android") && !keys.includes("pc") && keys.includes("web");
  });

  const safeTelegram = sanitizeUrl(site.telegramUrl);

  const countCatalogByPlatform = (key) =>
    key === "all"
      ? catalogRemaining.length + comingSoon.length
      : [...catalogRemaining, ...comingSoon].filter((p) => getPlatformKeys(p).includes(key)).length;

  const filterDefs = [
    { key: "all", label: filterLabels.all },
    { key: "android", label: filterLabels.android },
    { key: "pc", label: filterLabels.pc },
    { key: "web", label: isRu ? (filterLabels.web === "Web" ? "Браузер" : filterLabels.web) : filterLabels.web === "Web" ? "Browser" : filterLabels.web }
  ].filter((item) => item.key === "all" || countCatalogByPlatform(item.key) > 0);

  const filterTabsHtml = filterDefs
    .map((item) => {
      const isActive = item.key === "all";
      return `<button type="button" class="tab-btn${isActive ? " is-active" : ""}" data-platform-filter="${escapeHtml(item.key)}" aria-pressed="${isActive ? "true" : "false"}">${escapeHtml(item.label)}</button>`;
    })
    .join("\n            ");

  const desktopMobileHtml = desktopMobileCatalog
    .map((project) => renderCatalogCard(project, site, lang, "desktop"))
    .join("\n");

  const webCatalogHtml = webCatalog
    .map((project) => renderCatalogCard(project, site, lang, "web"))
    .join("\n");

  const desktopGridClass =
    desktopMobileCatalog.length === 2 || desktopMobileCatalog.length === 4 ? "grid-2" : "grid-3";
  const desktopShelfHtml =
    desktopMobileCatalog.length > 0
      ? `          <div class="catalog-shelf" id="shelfDesktopMobile">
            <div class="shelf-head">
              <h3>${escapeHtml(isRu ? "Android и ПК" : "Android & PC")}</h3>
              <span class="shelf-meta">${escapeHtml(isRu ? "Офлайн-игры · сторы и прямые сборки" : "Offline titles · official stores & direct builds")}</span>
            </div>
            <div class="${desktopGridClass}" id="catalogDesktopGrid">
              ${desktopMobileHtml}
            </div>
          </div>`
      : "";

  const webShelfHtml =
    webCatalog.length > 0
      ? `
          <div class="catalog-shelf" id="shelfWeb">
            <div class="shelf-head">
              <h3>${escapeHtml(isRu ? "Браузер (HTML5)" : "Browser (HTML5)")}</h3>
              <span class="shelf-meta">${escapeHtml(isRu ? "Запуск в один клик без установки" : "Instant play in browser")}</span>
            </div>
            <div class="grid-3" id="catalogWebGrid">
              ${webCatalogHtml}
            </div>
          </div>`
      : "";

  const comingSoonHtml = comingSoon
    .map((project) => renderCatalogCard(project, site, lang, "soon"))
    .join("\n");

  const comingSoonSectionHtml =
    comingSoon.length > 0
      ? `
    <section class="section section-soon" id="in-dev">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(t.sections.inDevTitle)}</h2>
          <p class="sec-note">${escapeHtml(t.sections.inDevNote)}</p>
        </div>

        <div class="soon-grid" id="comingSoonGrid">
          ${comingSoonHtml}
        </div>
      </div>
    </section>`
      : "";

  const heroTitleFull = t.hero.titleAccent
    ? `${t.hero.titleMain} ${t.hero.titleAccent}`
    : t.hero.titleMain;

  const pillarsHtml = (t.pillars || [])
    .map((pillar, idx) => {
      const num = String(idx + 1).padStart(2, "0");
      return `<article class="manifesto-item">
            <span class="manifesto-num" aria-hidden="true">${num}</span>
            <h3 class="manifesto-title">${escapeHtml(pillar.title)}</h3>
            <p class="manifesto-text">${escapeHtml(pillar.text)}</p>
          </article>`;
    })
    .join("\n");

  const legalLinksHtml = projects
    .map((project) => {
      const loc = project[lang];
      const pathStr = `/privacy/${project.slug}/`;
      return `<a class="legal-link" href="${escapeHtml(pathStr)}">
                <span>${escapeHtml(loc.title)}</span>
                <code>${escapeHtml(pathStr)}</code>
              </a>`;
    })
    .join("\n");

  const telegramBtn = safeTelegram
    ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(safeTelegram)}" target="_blank" rel="noopener noreferrer" data-track="tg">${escapeHtml(t.buttons.telegram)}</a>`
    : "";
  const safeVk = sanitizeUrl(site.vkUrl);
  const vkBtn = safeVk
    ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(safeVk)}" target="_blank" rel="noopener noreferrer" data-track="vk">${escapeHtml(t.buttons.vk || "VK")}</a>`
    : "";

  return `    <section class="studio-hero">
      <div class="container studio-strip">
        <div>
          <p class="kicker">${escapeHtml(t.hero.eyebrow)}</p>
          <h1 class="studio-title">${escapeHtml(heroTitleFull)}</h1>
        </div>
        <p class="studio-lead">${escapeHtml(t.hero.lead)}</p>
      </div>
    </section>

${renderSpotlightSection(spotlight, site, lang)}

    <section class="catalog" id="releases">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(isRu ? "Каталог релизов" : "Release Catalog")}</h2>
          <div class="platform-tabs" role="group" aria-label="${escapeHtml(filterLabels.ariaLabel)}">
            ${filterTabsHtml}
          </div>
        </div>

        <div id="releasesContent">
${desktopShelfHtml}${webShelfHtml}
        </div>
      </div>
    </section>${comingSoonSectionHtml}

    <section class="section" id="studio">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(t.sections.studioTitle)}</h2>
        </div>

        <div class="manifesto-grid">
          ${pillarsHtml}
        </div>
      </div>
    </section>

    <section class="section" id="contacts">
      <div class="container">
        <div class="contact-strip" id="legal">
          <div>
            <p class="kicker">${escapeHtml(t.sections.contactsEyebrow)}</p>
            <h2 class="contact-title">${escapeHtml(t.sections.contactsTitle)}</h2>
            <p class="contact-sub">${escapeHtml(t.sections.contactsSub)}</p>
            <div class="email-pill-group">
              <a class="email-box" href="mailto:${escapeHtml(site.email)}" data-track="email">${escapeHtml(site.email)}</a>
              <button type="button" class="btn btn-secondary btn-sm" data-copy-email="${escapeHtml(site.email)}" data-copied-text="${escapeHtml(t.footer.copiedToast)}" data-track="email">${escapeHtml(t.buttons.copyEmail)}</button>
              <a class="btn btn-secondary btn-sm" href="${escapeHtml(prefixPath(lang, "/press/"))}">${escapeHtml(t.buttons.pressKit)}</a>
              ${telegramBtn}${vkBtn ? `\n              ${vkBtn}` : ""}
            </div>
          </div>

          <div class="legal-quick-box">
            <div class="legal-quick-title">${escapeHtml(t.sections.legalTitle)}</div>
            <div class="legal-links">
              <a class="legal-link legal-link-primary" href="/privacy/">
                <span>${escapeHtml(t.sections.legalStudio)}</span>
                <code>/privacy/</code>
              </a>
              ${legalLinksHtml}
            </div>
          </div>
        </div>
      </div>
    </section>`;
}

function isWebOnlyProject(project) {
  const keys = getPlatformKeys(project);
  return !keys.includes("android") && !keys.includes("pc") && keys.includes("web");
}

function pickRelatedProjects(project, allProjects, limit = 3) {
  if (!project || !Array.isArray(allProjects) || allProjects.length === 0 || limit <= 0) {
    return [];
  }
  const candidates = allProjects.filter(
    (p) => p && p.slug !== project.slug && isReleasedProject(p)
  );
  if (candidates.length <= limit) return candidates;

  const targetIsWeb = isWebOnlyProject(project);
  const sameGroup = candidates.filter((p) => isWebOnlyProject(p) === targetIsWeb);
  const otherGroup = candidates.filter((p) => isWebOnlyProject(p) !== targetIsWeb);

  const curOrder = Number(project.order) || 0;
  const rotateAfter = (list) => {
    const idx = list.findIndex((p) => (Number(p.order) || 0) > curOrder);
    if (idx <= 0) return list;
    return [...list.slice(idx), ...list.slice(0, idx)];
  };

  return [...rotateAfter(sameGroup), ...rotateAfter(otherGroup)].slice(0, limit);
}

function renderProjectPage(site, project, lang, allProjects = []) {
  const t = site.i18n[lang];
  const pp = t.projectPage;
  const loc = project[lang];
  const homeUrl = prefixPath(lang, "/");
  const privacyUrl = `/privacy/${project.slug}/`;
  const cover = getProjectCover(project, lang);
  const statusClass = getStatusClass(project);

  const tagsLineHtml = (loc.tags || []).length
    ? `<p class="project-tags-line">${(loc.tags || []).map((tag) => escapeHtml(tag)).join(" · ")}</p>`
    : "";

  const storeButtons = renderStoreButtons(project, lang, {
    compact: false,
    inlineSublabel: false,
    showIcons: true
  });
  const activeBadges = getActiveStoreBadges(project, lang);
  const storeStatusesHtml = renderProjectStoreStatuses(project, lang);

  const longDescHtml = (loc.longDesc || [])
    .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
    .join("\n          ");

  const featuresHtml = (loc.features || [])
    .map(
      (feat) => `<article class="feature-item">
            <h3 class="feature-title">${escapeHtml(feat.title)}</h3>
            <p class="feature-text">${escapeHtml(feat.text)}</p>
          </article>`
    )
    .join("\n");

  const screenshots = project.assets.screenshots || [];
  const isPortrait = screenshots.length > 0 && screenshots[0].aspect === "portrait";
  const galleryGridClass = isPortrait ? "gallery-grid gallery-grid-portrait" : "gallery-grid gallery-grid-landscape";

  const galleryItemsHtml = screenshots
    .map((shot, idx) => {
      const src = sanitizeUrl(shot.src);
      const alt = (shot.alt && (shot.alt[lang] || shot.alt.ru)) || loc.title;
      const caption = (shot.caption && (shot.caption[lang] || shot.caption.ru)) || "";
      return `<button type="button" class="gallery-card" data-lightbox-index="${idx}" data-src="${escapeHtml(src)}" data-alt="${escapeHtml(alt)}" data-caption="${escapeHtml(caption)}" aria-label="${escapeHtml(`${t.buttons.openFull}: ${caption || alt}`)}">
            <span class="gallery-thumb">
              <img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy">
            </span>
            ${caption ? `<span class="gallery-caption">${escapeHtml(caption)}</span>` : ""}
          </button>`;
    })
    .join("\n");

  const specsHtml = (loc.systemRequirements || [])
    .map(
      (spec) => `<div class="spec-row">
              <dt class="spec-label">${escapeHtml(spec.label)}</dt>
              <dd class="spec-value">${escapeHtml(spec.value)}</dd>
            </div>`
    )
    .join("\n");

  const privacySummary =
    (project.privacy && project.privacy.summary && (project.privacy.summary[lang] || project.privacy.summary.ru)) ||
    "";
  const versionText = formatProjectVersion(project.version, lang);
  const projectsSectionAnchor = isReleasedProject(project) ? "#releases" : "#in-dev";
  const safeTelegram = sanitizeUrl(site.telegramUrl);
  const safeVk = sanitizeUrl(site.vkUrl);
  const followTelegramBtn = safeTelegram
    ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(safeTelegram)}" target="_blank" rel="noopener noreferrer" data-track="tg">${escapeHtml(t.buttons.telegram)}</a>`
    : "";
  const followVkBtn = safeVk
    ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(safeVk)}" target="_blank" rel="noopener noreferrer" data-track="vk">${escapeHtml(t.buttons.vk || "VK")}</a>`
    : "";
  const followSectionHtml =
    followTelegramBtn || followVkBtn
      ? `

    <section class="section" id="follow">
      <div class="container">
        <div class="project-follow-strip">
          <div class="project-follow-copy">
            <h2>${escapeHtml(pp.followTitle || (lang === "ru" ? "Следить за обновлениями" : "Follow Updates"))}</h2>
            <p>${escapeHtml(pp.followNote || (lang === "ru" ? "Анонсы патчей, новые офлайн-игры и заметки из разработки без спама." : "Patch notes, new offline releases, and dev logs with no spam."))}</p>
          </div>
          <div class="actions">
            ${followTelegramBtn}${followVkBtn ? `\n            ${followVkBtn}` : ""}
          </div>
        </div>
      </div>
    </section>`
      : "";

  const relatedProjects = pickRelatedProjects(project, allProjects, 3);
  const relatedSectionHtml =
    relatedProjects.length > 0
      ? `
    <section class="section section-related" id="related">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(pp.relatedTitle || (lang === "ru" ? "Другие игры Velavant" : "More Games by Velavant"))}</h2>
          <a class="btn btn-link btn-sm" href="${escapeHtml(homeUrl)}#releases"><span>${escapeHtml(pp.relatedAllCta || (lang === "ru" ? "Весь каталог" : "Full Catalog"))}</span><span class="cta-arrow" aria-hidden="true">→</span></a>
        </div>
        <div class="grid-3">
          ${relatedProjects.map((rel) => renderCatalogCard(rel, site, lang, "related")).join("\n")}
        </div>
      </div>
    </section>`
      : "";

  return `    <div class="container">
      <nav class="breadcrumbs" aria-label="${escapeHtml(t.aria.breadcrumb)}">
        <a href="${escapeHtml(homeUrl)}">${escapeHtml(pp.home)}</a>
        <span aria-hidden="true">/</span>
        <a href="${escapeHtml(homeUrl)}${projectsSectionAnchor}">${escapeHtml(pp.projects)}</a>
        <span aria-hidden="true">/</span>
        <span aria-current="page">${escapeHtml(loc.title)}</span>
      </nav>
    </div>

    <section class="project-hero">
      <div class="container">
        <div class="project-hero-card">
          <div class="project-cover-frame">
            <img src="${escapeHtml(cover)}" alt="${escapeHtml(loc.coverAlt || loc.title)}" width="1024" height="500">
          </div>

          <div class="project-hero-body">
            <p class="meta-line"><b class="${statusClass}">${escapeHtml(loc.statusLabel)}</b> · ${escapeHtml(loc.genre)}</p>
            <h1 class="project-hero-title">${escapeHtml(loc.fullTitle || loc.title)}</h1>
            <p class="project-desc">${escapeHtml(loc.shortDesc)}</p>
            ${tagsLineHtml}

            <div class="store-actions">
              ${storeButtons}
              <a class="btn btn-link" href="${escapeHtml(privacyUrl)}"><span>${escapeHtml(t.buttons.privacyShort)}</span><span class="cta-arrow" aria-hidden="true">→</span></a>
            </div>
            ${storeStatusesHtml}
            ${!activeBadges.length && loc.storesNote ? `<p class="quiet-status">${escapeHtml(loc.storesNote)}</p>` : ""}
          </div>
        </div>

        <div class="project-meta-strip">
          <div class="meta-cell">
            <div class="meta-cell-label">${escapeHtml(pp.versionLabel)}</div>
            <div class="meta-cell-value">${escapeHtml(versionText)}</div>
          </div>
          <div class="meta-cell">
            <div class="meta-cell-label">${escapeHtml(pp.platformsLabel)}</div>
            <div class="meta-cell-value">${escapeHtml((project.platforms || []).join(" · "))}</div>
          </div>
          <div class="meta-cell">
            <div class="meta-cell-label">${escapeHtml(pp.ageLabel)}</div>
            <div class="meta-cell-value">${escapeHtml(project.ageRating)}</div>
          </div>
          <div class="meta-cell">
            <div class="meta-cell-label">${escapeHtml(pp.packageLabel)}</div>
            <div class="meta-cell-value">${escapeHtml(project.packageId || "-")}</div>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(pp.aboutTitle)}</h2>
        </div>
        <div class="prose-column">
          ${longDescHtml}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(pp.featuresTitle)}</h2>
        </div>
        <div class="features-grid">
          ${featuresHtml}
        </div>
      </div>
    </section>

    <section class="section" id="gallery">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(pp.galleryTitle)}</h2>
          <p class="sec-note">${escapeHtml(pp.galleryNote)}</p>
        </div>

        <div class="${galleryGridClass}">
          ${galleryItemsHtml}
        </div>
      </div>
    </section>

    <section class="section" id="specs">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(pp.specsTitle)}</h2>
        </div>

        <div class="specs-grid">
          <dl class="spec-table">
            ${specsHtml}
          </dl>

          <div class="privacy-callout">
            <div>
              <h3>${escapeHtml(pp.privacyBoxTitle)}</h3>
              <p>${escapeHtml(privacySummary)}</p>
            </div>
            <div class="actions">
              <a class="btn btn-primary btn-sm" href="${escapeHtml(privacyUrl)}">${escapeHtml(pp.privacyBoxCta)}</a>
              <a class="btn btn-link btn-sm" href="${escapeHtml(homeUrl)}"><span>${escapeHtml(t.buttons.backHome)}</span><span class="cta-arrow" aria-hidden="true">→</span></a>
            </div>
          </div>
        </div>
      </div>
    </section>${followSectionHtml}${relatedSectionHtml}

    <div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-hidden="true" aria-label="${escapeHtml(pp.galleryTitle)}">
      <div class="lightbox-inner">
        <button type="button" class="lightbox-btn lightbox-close" id="lightboxClose" aria-label="${escapeHtml(t.aria.lightboxClose)}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <line x1="6" y1="6" x2="18" y2="18"></line>
            <line x1="18" y1="6" x2="6" y2="18"></line>
          </svg>
        </button>

        <div class="lightbox-stage">
          <button type="button" class="lightbox-btn" id="lightboxPrev" aria-label="${escapeHtml(t.aria.lightboxPrev)}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </button>

          <img id="lightboxImg" src="${escapeHtml(screenshots[0] ? sanitizeUrl(screenshots[0].src) : cover)}" alt="${escapeHtml(loc.title)}">

          <button type="button" class="lightbox-btn" id="lightboxNext" aria-label="${escapeHtml(t.aria.lightboxNext)}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>

        <div class="lightbox-bar">
          <span id="lightboxCaption"></span>
          <span class="lightbox-counter" id="lightboxCounter"></span>
        </div>
      </div>
    </div>`;
}

function renderLegalSections(sections) {
  return sections
    .map((sec) => {
      const paragraphs = (sec.paragraphs || [])
        .map((p) => `<p>${p}</p>`)
        .join("\n              ");
      const listHtml =
        sec.items && sec.items.length
          ? `<ul class="doc-list">
                ${sec.items.map((item) => `<li>${item}</li>`).join("\n                ")}
              </ul>`
          : "";
      return `<div class="doc-section">
              <h3>${escapeHtml(sec.title)}</h3>
              ${paragraphs}
              ${listHtml}
            </div>`;
    })
    .join("\n            ");
}

function renderPrivacyIndexPage(site, projects) {
  const legal = site.legal || {};
  const effectiveRu = legal.sitePrivacyDateRu || legal.effectiveDateRu || "25 декабря 2026 г.";
  const effectiveEn = legal.sitePrivacyDateEn || legal.effectiveDateEn || "December 25, 2026";
  const operatorRu = legal.operatorRu || `Независимая студия разработки ${site.brand} (${site.domain})`;
  const operatorEn = legal.operatorEn || `${site.brand} Independent Studio (${site.domain})`;
  const storesText = (legal.storesList || ["RuStore", "Huawei AppGallery", "Xiaomi GetApps", "Samsung Galaxy Store", "Google Play"]).join(", ");
  const emailLink = `<a href="mailto:${escapeHtml(site.email)}">${escapeHtml(site.email)}</a>`;
  const siteUrlText = `<code>${escapeHtml(site.baseUrl)}/privacy/</code>`;

  const ruSections = [
    {
      title: "1. Общие положения и сведения об операторе",
      paragraphs: [
        `Настоящая Политика конфиденциальности регулирует порядок обработки и защиты информации пользователей официального сайта <strong>${escapeHtml(site.domain)}</strong> и программных продуктов (игр и приложений), издаваемых студией <strong>${escapeHtml(site.brand)}</strong>.`,
        `<strong>Оператор / Разработчик:</strong> ${escapeHtml(operatorRu)}. Контактный адрес электронной почты: ${emailLink}.`,
        `Политика подготовлена в соответствии с Федеральным законом РФ от 27.07.2006 № 152-ФЗ «О персональных данных», Общим регламентом по защите данных (GDPR) и требованиями магазинов приложений (${escapeHtml(storesText)}).`
      ]
    },
    {
      title: "2. Данные на сайте velavant.ru",
      paragraphs: [
        `Сайт <strong>${escapeHtml(site.domain)}</strong> представляет собой полностью статический информационный ресурс без личных кабинетов, форм регистрации, комментариев и платёжных шлюзов.`
      ],
      items: [
        "Мы не устанавливаем файлы cookie (рекламные, аналитические или отслеживающие) и не используем локальное хранилище браузера для слежки за посетителями.",
        "На сайте отсутствуют сторонние рекламные сети, пиксели ретаргетинга, Яндекс.Метрика, Google Analytics и трекеры поведения.",
        "Для понимания базовой посещаемости страниц и переходов по кнопкам магазинов на сайте работает собственный обезличенный счётчик (без cookie, без отпечатка браузера, без идентификаторов пользователя и без записи IP-адресов или заголовков User-Agent). Счётчик увеличивает только обезличенные суточные агрегаты (дата, страница сайта из закрытого перечня, домен источника перехода, допустимая UTM-метка и тип нажатой кнопки магазина/контакта) в облачной БД Yandex Cloud на территории РФ; данные не позволяют идентифицировать физическое лицо, не передаются третьим лицам и автоматически удаляются через 365 дней.",
        "Сайт размещён на инфраструктуре GitHub Pages; хостинг-провайдер может временно обрабатывать стандартные технические журналы HTTP-запросов (IP-адрес, время обращения) исключительно для обеспечения доступности, маршрутизации и защиты от DDoS-атак."
      ]
    },
    {
      title: "3. Обращения в службу поддержки",
      paragraphs: [
        `Если вы добровольно пишете на адрес ${emailLink}, мы получаем только те сведения, которые вы сами включили в письмо (адрес отправителя, текст обращения, модель устройства или приложенные скриншоты).`,
        "Эти сведения используются исключительно для ответа на ваш вопрос, диагностики ошибок в играх и исполнения юридических запросов. Мы не добавляем адреса в рассылки, не продаём и не передаём переписку третьим лицам."
      ]
    },
    {
      title: "4. Данные в играх и приложениях Velavant",
      paragraphs: [
        "Студия придерживается принципа минимизации данных: сохранения игр хранятся локально на устройстве пользователя, а перечень разрешений и наличие или отсутствие рекламных и технических SDK для каждого конкретного проекта открыто указывается в его индивидуальной Политике конфиденциальности на странице /privacy/&lt;slug&gt;/.",
        "Детальные сведения о разрешениях, локальном хранении и сетевых возможностях каждого отдельного проекта публикуются на его постоянной странице <code>/privacy/&lt;slug&gt;/</code> ниже."
      ]
    },
    {
      title: "5. Передача данных третьим лицам и магазины приложений",
      paragraphs: [
        "Velavant не продаёт, не сдаёт в аренду и не передаёт персональные данные пользователей коммерческим партнёрам, рекламным сетям или брокерам данных.",
        `При загрузке и обновлении наших игр через официальные магазины приложений (${escapeHtml(storesText)}) техническая обработка данных аккаунта магазина, статистики загрузок и платёжных операций (при наличии) выполняется соответствующей площадкой согласно её собственной политике конфиденциальности.`
      ]
    },
    {
      title: "6. Защита данных детей",
      paragraphs: [
        "Наши веб-ресурсы и игры не предназначены для сбора персональных данных несовершеннолетних. Мы не осуществляем осознанный сбор персональных сведений детей в возрасте до 13/16 лет (в зависимости от юрисдикции). Если вам стало известно, что ребёнок направил нам письмо с персональными данными, напишите на " + emailLink + ", и мы незамедлительно удалим переписку."
      ]
    },
    {
      title: "7. Права пользователей (152-ФЗ и GDPR)",
      paragraphs: [
        "В соответствии с 152-ФЗ и GDPR вы имеете право:"
      ],
      items: [
        "получить подтверждение факта обработки ваших обращений и сведения о хранящихся данных;",
        "потребовать уточнения, блокирования или полного удаления вашей переписки с поддержкой;",
        "отозвать согласие на обработку данных, направленных в рамках обращения в поддержку."
      ]
    },
    {
      title: "8. Сроки хранения, изменения политики и контакты",
      paragraphs: [
        `Переписка с поддержкой хранится не дольше, чем необходимо для решения вопроса, и удаляется по вашему запросу. Срок ответа по обращениям: ${escapeHtml(legal.responseTimeRu || "1–3 рабочих дня")}.`,
        `Актуальная редакция всегда доступна по постоянному адресу ${siteUrlText}. Дата вступления в силу текущей редакции: <strong>${escapeHtml(effectiveRu)}</strong>. По всем вопросам обращайтесь на ${emailLink}.`
      ]
    }
  ];

  const enSections = [
    {
      title: "1. Overview & Data Controller",
      paragraphs: [
        `This Privacy Policy explains how <strong>${escapeHtml(site.brand)}</strong> handles information on our official website <strong>${escapeHtml(site.domain)}</strong> and across software products (games and applications) published by the studio.`,
        `<strong>Developer / Controller:</strong> ${escapeHtml(operatorEn)}. Official contact email: ${emailLink}.`,
        `This policy is designed to comply with Russian Federal Law No. 152-FZ ("On Personal Data"), the EU General Data Protection Regulation (GDPR), and app store review guidelines (${escapeHtml(storesText)}).`
      ]
    },
    {
      title: "2. Website Data (velavant.ru)",
      paragraphs: [
        `<strong>${escapeHtml(site.domain)}</strong> is a purely static informational website with no user accounts, login forms, comment widgets, or payment processors.`
      ],
      items: [
        "We do not set advertising, analytics, or tracking cookies, and we do not use browser storage for visitor tracking.",
        "The website contains zero third-party ad networks, retargeting pixels, Google Analytics, Yandex Metrica, or behavioral trackers.",
        "To measure basic page views and store-button clicks, the site uses our own privacy-first anonymous counter (no cookies, no browser fingerprinting, no cross-page visitor identifiers, and no logging of IP addresses or User-Agent headers). It only increments aggregated daily counters (date, allowlisted site page path, referrer host domain, allowlisted UTM tag, and clicked store/contact button type) stored in Yandex Cloud in the Russian Federation; these aggregates cannot identify an individual, are never shared with third parties, and expire automatically after 365 days.",
        "The site is hosted on GitHub Pages; the hosting provider may temporarily process standard technical HTTP access logs (such as IP address and request timestamp) strictly for security, routing, and DDoS mitigation."
      ]
    },
    {
      title: "3. Support Correspondence",
      paragraphs: [
        `When you voluntarily email ${emailLink}, we receive only the information you choose to include (sender address, message body, device model, or attached screenshots).`,
        "We use this information solely to respond to your inquiry, diagnose bugs, or fulfill legal requests. We never add your address to marketing lists, nor sell or share correspondence with third parties."
      ]
    },
    {
      title: "4. Games & Applications by Velavant",
      paragraphs: [
        "We follow strict data minimization: game saves are stored locally on your device, and the exact permissions as well as the presence or absence of advertising or technical SDKs for each title are transparently disclosed in its dedicated Privacy Policy at /privacy/&lt;slug&gt;/.",
        "Detailed per-title disclosures covering permissions, local storage, and optional network functionality are published at each project's permanent <code>/privacy/&lt;slug&gt;/</code> URL below."
      ]
    },
    {
      title: "5. Third Parties & App Stores",
      paragraphs: [
        "Velavant does not sell, rent, or trade user data to advertisers, data brokers, or third-party marketing platforms.",
        `When you download or update our apps via distribution stores (${escapeHtml(storesText)}), each platform independently processes store account metadata and installation logs under its own privacy policy.`
      ]
    },
    {
      title: "6. Children's Privacy",
      paragraphs: [
        `Our website and games are not intended to collect personal data from children. We do not knowingly collect personal information from children under 13 (or 16 where applicable under GDPR). If a child has sent us personal details by email, please contact ${emailLink} for prompt deletion.`
      ]
    },
    {
      title: "7. Your Rights (GDPR & 152-FZ)",
      paragraphs: [
        "Under GDPR, 152-FZ, and applicable data protection laws, you have the right to:"
      ],
      items: [
        "request confirmation of whether we hold any support correspondence related to you;",
        "request correction, restriction, or permanent deletion of your support emails;",
        "withdraw consent for processing data voluntarily submitted in a support inquiry."
      ]
    },
    {
      title: "8. Retention, Updates & Contact",
      paragraphs: [
        `Support messages are kept only as long as needed to resolve your request and deleted promptly upon request. Response time: ${escapeHtml(legal.responseTimeEn || "1–3 business days")}.`,
        `The latest version is always published at ${siteUrlText}. Effective date: <strong>${escapeHtml(effectiveEn)}</strong>. Contact us anytime at ${emailLink}.`
      ]
    }
  ];

  const projectLinksHtml = projects
    .map((p) => {
      const pathStr = `/privacy/${p.slug}/`;
      return `<a class="legal-link" href="${escapeHtml(pathStr)}">
              <span>${escapeHtml(p.ru.title)} / ${escapeHtml(p.en.title)} (${escapeHtml(p.packageId || p.slug)})</span>
              <code>${escapeHtml(pathStr)}</code>
            </a>`;
    })
    .join("\n");

  return `    <section class="page-hero">
      <div class="container">
        <p class="kicker">RU + EN · 152-ФЗ / GDPR · velavant.ru/privacy/</p>
        <h1 class="page-title">Политика конфиденциальности · Privacy Policy</h1>
        <p class="page-lead">Официальная двуязычная политика конфиденциальности студии ${escapeHtml(site.brand)} для сайта ${escapeHtml(site.domain)} и магазинов приложений (${escapeHtml(storesText)}).</p>
        <div class="legal-jump-bar">
          <a class="btn btn-secondary btn-sm" href="#ru">Русская версия (RU)</a>
          <a class="btn btn-secondary btn-sm" href="#en">English Version (EN)</a>
          <a class="btn btn-link btn-sm" href="/terms/">Условия использования / Terms</a>
        </div>
        <div class="project-meta-strip">
          <div class="meta-cell">
            <div class="meta-cell-label">Разработчик / Developer</div>
            <div class="meta-cell-value">${escapeHtml(site.brand)} (${escapeHtml(site.domain)})</div>
          </div>
          <div class="meta-cell">
            <div class="meta-cell-label">Сбор данных / Data Collection</div>
            <div class="meta-cell-value">0 cookie · анонимные агрегаты без ПДн · без рекламы</div>
          </div>
          <div class="meta-cell">
            <div class="meta-cell-label">Редакция / Effective Date</div>
            <div class="meta-cell-value">${escapeHtml(effectiveRu)} · ${escapeHtml(effectiveEn)}</div>
          </div>
          <div class="meta-cell">
            <div class="meta-cell-label">Контакт / Privacy Contact</div>
            <div class="meta-cell-value"><a href="mailto:${escapeHtml(site.email)}">${escapeHtml(site.email)}</a></div>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="bilingual-grid">
          <article class="doc-card" id="ru" lang="ru">
            <div class="doc-card-head">
              <h2>Политика конфиденциальности (RU)</h2>
              <span class="doc-meta">Редакция от ${escapeHtml(effectiveRu)}</span>
            </div>
            ${renderLegalSections(ruSections)}
          </article>

          <article class="doc-card" id="en" lang="en">
            <div class="doc-card-head">
              <h2>Privacy Policy (EN)</h2>
              <span class="doc-meta">Effective ${escapeHtml(effectiveEn)}</span>
            </div>
            ${renderLegalSections(enSections)}
          </article>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="legal-quick-box">
          <div class="legal-quick-title">Индивидуальные политики проектов и документы / Project Policies &amp; Legal Docs</div>
          <div class="legal-links">
            ${projectLinksHtml}
            <a class="legal-link" href="/terms/">
              <span>Условия использования / Terms of Use (RU + EN)</span>
              <code>/terms/</code>
            </a>
          </div>
        </div>
      </div>
    </section>`;
}

function renderProjectPrivacyPage(site, project) {
  const legal = site.legal || {};
  const priv = project.privacy || {};
  const effectiveRu = (priv.effectiveDateDisplay && priv.effectiveDateDisplay.ru) || legal.effectiveDateRu || "5 декабря 2026 г.";
  const effectiveEn = (priv.effectiveDateDisplay && priv.effectiveDateDisplay.en) || legal.effectiveDateEn || "December 5, 2026";
  const operatorRu = legal.operatorRu || `Независимая студия разработки ${site.brand} (${site.domain})`;
  const operatorEn = legal.operatorEn || `${site.brand} Independent Studio (${site.domain})`;
  const pkg = project.packageId || `ru.velavant.${project.slug}`;
  const age = project.ageRating || "12+";
  const platformsStr = (project.platforms || ["Android"]).join(", ");
  const storesList = (priv.storesTargeted && priv.storesTargeted.length ? priv.storesTargeted : legal.storesList || ["RuStore", "Huawei AppGallery", "Xiaomi GetApps", "Samsung Galaxy Store", "Google Play"]).join(", ");
  const emailLink = `<a href="mailto:${escapeHtml(site.email)}">${escapeHtml(site.email)}</a>`;
  const canonicalUrl = `${site.baseUrl}/privacy/${project.slug}/`;

  const permsRu = (priv.permissions && priv.permissions.ru) || [
    `Запрашиваемых системных разрешений: ${priv.permissionsCount || 0}.`
  ];
  const permsEn = (priv.permissions && priv.permissions.en) || [
    `System permissions requested: ${priv.permissionsCount || 0}.`
  ];
  const storageRu =
    (priv.storage && priv.storage.ru) ||
    "Игровой прогресс и настройки хранятся локально в защищённом каталоге приложения на устройстве и удаляются при деинсталляции приложения.";
  const storageEn =
    (priv.storage && priv.storage.en) ||
    "Game saves and settings are stored locally in the application's private device storage and are removed upon uninstallation.";
  const netRu =
    (priv.networkAndThirdParties && priv.networkAndThirdParties.ru) ||
    "В приложение не встроены рекламные сети и трекеры. Магазины приложений обрабатывают данные установки по собственным политикам.";
  const netEn =
    (priv.networkAndThirdParties && priv.networkAndThirdParties.en) ||
    "No ad networks or tracking SDKs are integrated. App stores independently handle installation metadata under their own privacy policies.";
  const childrenRu =
    (priv.children && priv.children.ru) ||
    `Возрастной рейтинг: ${age}. Приложение не осуществляет сбор персональных данных детей и соответствует требованиям 152-ФЗ, COPPA и GDPR.`;
  const childrenEn =
    (priv.children && priv.children.en) ||
    `Age rating: ${age}. The application does not knowingly collect personal data from children and complies with COPPA, GDPR, and 152-FZ.`;

  const hasPlatformSdkOrAds = Boolean(priv.hasAds || priv.hasThirdPartySdk);
  const dataDeclarationRu = [
    priv.collectsData === false
      ? hasPlatformSdkOrAds
        ? priv.hasAds
          ? "Персональные данные на серверах Velavant: <strong>не собираются</strong> (технические и рекламные идентификаторы могут обрабатываться исключительно официальным SDK площадки, см. раздел 5)."
          : "Персональные данные на серверах Velavant: <strong>не собираются</strong> (технические и платёжные данные при добровольном использовании функций магазина могут обрабатываться исключительно официальным SDK площадки, см. раздел 5)."
        : "Персональные данные (имя, телефон, почта, геолокация, контакты, рекламный ID): <strong>не собираются</strong>."
      : "Обработка данных ограничена минимумом, необходимым для работы функций приложения.",
    priv.hasAccounts === false
      ? "Учётные записи и регистрация: <strong>не требуются</strong>."
      : "Учётные записи: используются только при явном выборе пользователя.",
    priv.hasAds === false
      ? "Рекламные сети и рекламные идентификаторы (AAID/OAID/IDFA): <strong>отсутствуют</strong>."
      : "Реклама: используется официальный рекламный SDK площадки (раскрыт в разделе 5 и декларации магазина).",
    priv.hasIap === false
      ? "Внутриигровые покупки и платежи: <strong>отсутствуют</strong>."
      : priv.iapDeclaration && priv.iapDeclaration.ru
        ? priv.iapDeclaration.ru
        : "Внутриигровые покупки: обрабатываются исключительно платёжным шлюзом магазина приложений.",
    priv.hasThirdPartySdk === false
      ? "Сторонние аналитические и трекинговые SDK: <strong>отсутствуют (0 SDK)</strong>."
      : priv.sdkDeclaration && priv.sdkDeclaration.ru
        ? priv.sdkDeclaration.ru
        : "Сторонние SDK: только официальные SDK площадок (сейвы, лидерборд, реклама/платежи площадки), раскрытые в разделе 5."
  ];

  const dataDeclarationEn = [
    priv.collectsData === false
      ? hasPlatformSdkOrAds
        ? priv.hasAds
          ? "Personal data on Velavant servers: <strong>not collected</strong> (technical and advertising identifiers may be processed solely by the official host platform SDK; see Section 5)."
          : "Personal data on Velavant servers: <strong>not collected</strong> (technical and billing data for optional store features may be processed solely by the official store SDK; see Section 5)."
        : "Personal data (name, phone, email, location, contacts, advertising ID): <strong>not collected</strong>."
      : "Data handling is strictly limited to core functionality.",
    priv.hasAccounts === false
      ? "User accounts and sign-in: <strong>not required</strong>."
      : "User accounts: optional and initiated only by the user.",
    priv.hasAds === false
      ? "Ad networks and advertising identifiers (AAID/OAID/IDFA): <strong>none</strong>."
      : "Advertising: powered strictly by the official host platform SDK (disclosed in Section 5 and store declarations).",
    priv.hasIap === false
      ? "In-app purchases and billing: <strong>none</strong>."
      : priv.iapDeclaration && priv.iapDeclaration.en
        ? priv.iapDeclaration.en
        : "In-app purchases: processed strictly by the respective app store billing system.",
    priv.hasThirdPartySdk === false
      ? "Third-party analytics or tracking SDKs: <strong>none (0 SDKs)</strong>."
      : priv.sdkDeclaration && priv.sdkDeclaration.en
        ? priv.sdkDeclaration.en
        : "Third-party SDKs: strictly official host platform SDKs (saves, leaderboards, platform ads/billing) disclosed in Section 5."
  ];

  const permsCount = Number(priv.permissionsCount) || 0;
  const permsCountRu = (priv.permissionsCountDisplay && priv.permissionsCountDisplay.ru) || String(permsCount);
  const permsCountEn = (priv.permissionsCountDisplay && priv.permissionsCountDisplay.en) || String(permsCount);
  const modeSummaryRu =
    (priv.modeSummary && priv.modeSummary.ru) ||
    (priv.offlineOnly
      ? permsCount === 0
        ? "100% офлайн · 0 разрешений"
        : `100% офлайн · ${permsCount} разр. (без сети)`
      : priv.hasThirdPartySdk
        ? "SDK площадки · без сервера Velavant"
        : "Локальные сейвы · минимум данных");
  const modeSummaryEn =
    (priv.modeSummary && priv.modeSummary.en) ||
    (priv.offlineOnly
      ? permsCount === 0
        ? "100% Offline · 0 Permissions"
        : `100% Offline · ${permsCount} Perm. (No Network)`
      : priv.hasThirdPartySdk
        ? "Platform SDK · No Velavant Server"
        : "Local Saves · Data Minimization");

  const ruSections = [
    {
      title: "1. Идентификация приложения и оператора",
      paragraphs: [
        `Настоящая Политика конфиденциальности относится к приложению <strong>«${escapeHtml(project.ru.fullTitle || project.ru.title)}»</strong> (идентификатор пакета: <code>${escapeHtml(pkg)}</code>, платформы: ${escapeHtml(platformsStr)}).`,
        `<strong>Разработчик / Оператор:</strong> ${escapeHtml(operatorRu)}. Контакт для обращений: ${emailLink}.`,
        `Документ подготовлен в соответствии с Федеральным законом РФ № 152-ФЗ «О персональных данных», регламентом GDPR и требованиями магазинов приложений: ${escapeHtml(storesList)}.`
      ]
    },
    {
      title: "2. Сбор и обработка данных",
      paragraphs: [escapeHtml((priv.summary && priv.summary.ru) || "")],
      items: dataDeclarationRu
    },
    {
      title: "3. Разрешения устройства",
      paragraphs: [
        `Приложение придерживается принципа минимальных привилегий (запрашиваемых системных разрешений: <strong>${escapeHtml(permsCountRu)}</strong>):`
      ],
      items: permsRu.map((x) => escapeHtml(x))
    },
    {
      title: "4. Локальное хранение и удаление данных",
      paragraphs: [
        escapeHtml(storageRu),
        "Пользователь в любой момент может самостоятельно удалить все локальные сохранения через системные настройки устройства (Android: «Приложения» → выбрать игру → «Очистить данные» или «Удалить»; ПК Windows: удаление папки сохранений или деинсталляция игры; Web / HTML5: очистка данных сайта и localStorage в настройках браузера)."
      ]
    },
    {
      title: "5. Сетевое взаимодействие, сторонние SDK и сторы",
      paragraphs: [escapeHtml(netRu)]
    },
    {
      title: "6. Конфиденциальность детей и возрастной рейтинг",
      paragraphs: [escapeHtml(childrenRu)]
    },
    {
      title: "7. Права пользователей (152-ФЗ / GDPR) и поддержка",
      paragraphs: [
        `Поскольку приложение не собирает и не хранит ваши персональные данные на серверах разработчика, мы не располагаем профилями игроков. Если вы направляли обращение на ${emailLink}, вы вправе в любой момент запросить сведения об этой переписке или её полное удаление (152-ФЗ / GDPR).`,
        `Срок ответа разработчика: ${escapeHtml(legal.responseTimeRu || "1–3 рабочих дня")}.`
      ]
    },
    {
      title: "8. Вступление в силу и актуальная версия",
      paragraphs: [
        `Постоянный адрес данного документа: <code>${escapeHtml(canonicalUrl)}</code>. Дата редакции: <strong>${escapeHtml(effectiveRu)}</strong>.`,
        `При добавлении новых функций, влияющих на обработку данных, обновлённая редакция публикуется на этой же странице до выхода соответствующей версии приложения. Общая политика студии доступна на <a href="/privacy/">/privacy/</a>.`
      ]
    }
  ];

  const enSections = [
    {
      title: "1. Application & Developer Identity",
      paragraphs: [
        `This Privacy Policy applies to the application <strong>"${escapeHtml(project.en.fullTitle || project.en.title)}"</strong> (Package ID: <code>${escapeHtml(pkg)}</code>, Platforms: ${escapeHtml(platformsStr)}).`,
        `<strong>Developer / Controller:</strong> ${escapeHtml(operatorEn)}. Support & Privacy Contact: ${emailLink}.`,
        `Prepared in compliance with Russian Federal Law No. 152-FZ, GDPR, and store privacy requirements for: ${escapeHtml(storesList)}.`
      ]
    },
    {
      title: "2. Data Collection & Processing Declaration",
      paragraphs: [escapeHtml((priv.summary && priv.summary.en) || "")],
      items: dataDeclarationEn
    },
    {
      title: "3. Device Permissions",
      paragraphs: [
        `The application follows strict least-privilege principles (system permissions requested: <strong>${escapeHtml(permsCountEn)}</strong>):`
      ],
      items: permsEn.map((x) => escapeHtml(x))
    },
    {
      title: "4. Local Storage & Data Deletion",
      paragraphs: [
        escapeHtml(storageEn),
        "You can erase all local game data at any time via your device's OS settings (Android: Apps → select the game → Clear Data or Uninstall; Windows PC: delete the app save directory or uninstall the game; Web / HTML5: clear site data and localStorage in your browser settings)."
      ]
    },
    {
      title: "5. Network Activity, Third-Party SDKs & App Stores",
      paragraphs: [escapeHtml(netEn)]
    },
    {
      title: "6. Children's Privacy & Age Rating",
      paragraphs: [escapeHtml(childrenEn)]
    },
    {
      title: "7. User Rights (GDPR / 152-FZ) & Contact",
      paragraphs: [
        `Because the application does not collect or store personal data on developer servers, we do not maintain player profiles. If you have contacted us at ${emailLink}, you may request access to or permanent deletion of your support correspondence at any time.`,
        `Typical response time: ${escapeHtml(legal.responseTimeEn || "1–3 business days")}.`
      ]
    },
    {
      title: "8. Effective Date & Policy Updates",
      paragraphs: [
        `Permanent canonical URL: <code>${escapeHtml(canonicalUrl)}</code>. Effective date: <strong>${escapeHtml(effectiveEn)}</strong>.`,
        `If future updates introduce any feature affecting data processing, this policy will be updated at this same URL prior to release. See also our studio-wide policy at <a href="/privacy/">/privacy/</a>.`
      ]
    }
  ];

  const privacyHeadingTitle =
    project.ru.title === project.en.title
      ? project.ru.title
      : `${project.ru.title} / ${project.en.title}`;

  return `    <section class="page-hero">
      <div class="container">
        <p class="kicker">RU + EN · 152-ФЗ / GDPR · /privacy/${escapeHtml(project.slug)}/</p>
        <h1 class="page-title">${escapeHtml(privacyHeadingTitle)} · Privacy Policy</h1>
        <p class="page-lead">Официальная двуязычная политика конфиденциальности для магазинов приложений (${escapeHtml(storesList)}).</p>
        <div class="legal-jump-bar">
          <a class="btn btn-secondary btn-sm" href="#ru">Русская версия (RU)</a>
          <a class="btn btn-secondary btn-sm" href="#en">English Version (EN)</a>
          <a class="btn btn-link btn-sm" href="/privacy/">Общая политика / Studio Policy</a>
        </div>
        <div class="project-meta-strip">
          <div class="meta-cell">
            <div class="meta-cell-label">Package ID</div>
            <div class="meta-cell-value"><code>${escapeHtml(pkg)}</code></div>
          </div>
          <div class="meta-cell">
            <div class="meta-cell-label">Режим / Data Safety</div>
            <div class="meta-cell-value">${escapeHtml(modeSummaryRu)} · ${escapeHtml(modeSummaryEn)}</div>
          </div>
          <div class="meta-cell">
            <div class="meta-cell-label">Возраст / Age · Редакция</div>
            <div class="meta-cell-value">${escapeHtml(age)} · ${escapeHtml(effectiveRu)}</div>
          </div>
          <div class="meta-cell">
            <div class="meta-cell-label">Разработчик / Contact</div>
            <div class="meta-cell-value">${escapeHtml(site.brand)} · <a href="mailto:${escapeHtml(site.email)}">${escapeHtml(site.email)}</a></div>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="bilingual-grid">
          <article class="doc-card" id="ru" lang="ru">
            <div class="doc-card-head">
              <h2>Политика конфиденциальности (RU)</h2>
              <span class="doc-meta">${escapeHtml(effectiveRu)}</span>
            </div>
            ${renderLegalSections(ruSections)}
          </article>

          <article class="doc-card" id="en" lang="en">
            <div class="doc-card-head">
              <h2>Privacy Policy (EN)</h2>
              <span class="doc-meta">${escapeHtml(effectiveEn)}</span>
            </div>
            ${renderLegalSections(enSections)}
          </article>
        </div>

        <div class="actions" style="margin-top:24px">
          <a class="btn btn-secondary btn-sm" href="/projects/${escapeHtml(project.slug)}/">${escapeHtml(project.ru.title)} (RU)</a>
          <a class="btn btn-secondary btn-sm" href="/en/projects/${escapeHtml(project.slug)}/">${escapeHtml(project.en.title)} (EN)</a>
          <a class="btn btn-link btn-sm" href="/privacy/">Все политики / All Policies</a>
          <a class="btn btn-link btn-sm" href="/terms/">Условия / Terms</a>
        </div>
      </div>
    </section>`;
}

function renderTermsPage(site, projects) {
  const legal = site.legal || {};
  const effectiveRu = legal.effectiveDateRu || "5 декабря 2026 г.";
  const effectiveEn = legal.effectiveDateEn || "December 5, 2026";
  const operatorRu = legal.operatorRu || `Независимая студия разработки ${site.brand}`;
  const operatorEn = legal.operatorEn || `${site.brand} Independent Development Studio`;
  const storesText = (legal.storesList || ["RuStore", "Huawei AppGallery", "Xiaomi GetApps", "Samsung Galaxy Store", "Google Play"]).join(", ");
  const emailLink = `<a href="mailto:${escapeHtml(site.email)}">${escapeHtml(site.email)}</a>`;

  const ruSections = [
    {
      title: "1. Общие положения",
      paragraphs: [
        `Настоящие Условия использования регулируют доступ к сайту <strong>${escapeHtml(site.domain)}</strong> и использование игр и приложений, разработанных и публикуемых студией <strong>${escapeHtml(site.brand)}</strong> (${escapeHtml(operatorRu)}).`,
        "Открывая сайт или устанавливая программные продукты Velavant, вы подтверждаете согласие с настоящими Условиями."
      ]
    },
    {
      title: "2. Лицензия и интеллектуальная собственность",
      paragraphs: [
        "Все исключительные права на программный код, игровую графику, тексты, озвучку, музыку, логотипы и товарные обозначения Velavant принадлежат студии Velavant (либо используются на законных основаниях).",
        "Пользователю предоставляется ограниченная, неисключительная, отзывная и непередаваемая лицензия на установку и запуск игр исключительно для личного некоммерческого использования."
      ],
      items: [
        "Разрешено публиковать обзоры, скриншоты и геймплейные видео (в том числе с монетизацией видеоплатформ) и использовать материалы из официального <a href=\"/press/\">пресс-кита</a> с указанием студии Velavant.",
        "Запрещено копировать, декомпилировать, перепродавать или распространять дистрибутивы и ассеты игр под чужим именем без письменного согласия студии."
      ]
    },
    {
      title: "3. Допустимое использование",
      paragraphs: [
        "Вы обязуетесь не использовать сайт и приложения Velavant для противоправных действий, не распространять вредоносные модификации (взломанные или заражённые сборки) под брендом Velavant и не предпринимать попыток нарушить работу сетевых режимов или инфраструктуры."
      ]
    },
    {
      title: "4. Магазины приложений, добровольная поддержка и обновления",
      paragraphs: [
        `Игры Velavant распространяются через официальные площадки (${escapeHtml(storesText)}). Условия загрузки, оплаты, возврата средств (если применимо) и автоматических обновлений дополнительно регулируются правилами соответствующего магазина.`,
        "В отдельных сборках игр для RuStore может присутствовать функция добровольной поддержки автора через официальный платёжный сервис RuStore Pay SDK (платёжный агент: ООО «Много приложений»). Такой платёж является полностью добровольным, не открывает скрытых игровых преимуществ и не влияет на баланс; расчёты, выдача чеков и рассмотрение запросов на возврат осуществляются через платформу RuStore в соответствии с её правилами.",
        "Студия вправе выпускать обновления, исправления баланса и улучшения совместимости. Мы стремимся сохранять совместимость локальных сохранений при обновлениях."
      ]
    },
    {
      title: "5. Ограничение ответственности",
      paragraphs: [
        "Сайт и программные продукты предоставляются по принципу «как есть» («as is»). В максимальной степени, допускаемой применимым законодательством, Velavant не несёт ответственности за косвенные убытки, потерю данных вследствие неисправности устройства, его сброса или установки неофициальных сборок из сторонних источников."
      ]
    },
    {
      title: "6. Конфиденциальность",
      paragraphs: [
        "Вопросы обработки данных подробно описаны в <a href=\"/privacy/\">Политике конфиденциальности Velavant</a> и на индивидуальных страницах проектов <code>/privacy/&lt;slug&gt;/</code>."
      ]
    },
    {
      title: "7. Применимое право и контакты",
      paragraphs: [
        `К настоящим Условиям применяется законодательство Российской Федерации без ущерба для императивных норм защиты прав потребителей в вашей стране. Дата редакции: <strong>${escapeHtml(effectiveRu)}</strong>.`,
        `По вопросам лицензирования, авторских прав и поддержки обращайтесь на ${emailLink}.`
      ]
    }
  ];

  const enSections = [
    {
      title: "1. Acceptance of Terms",
      paragraphs: [
        `These Terms of Use govern your access to <strong>${escapeHtml(site.domain)}</strong> and your use of games and software applications created and published by <strong>${escapeHtml(site.brand)}</strong> (${escapeHtml(operatorEn)}).`,
        "By browsing this website or installing Velavant software, you agree to these Terms."
      ]
    },
    {
      title: "2. License & Intellectual Property",
      paragraphs: [
        "All rights, title, and interest in the source code, artwork, writing, voice acting, audio, logos, and branding of Velavant products belong to Velavant Studio (or its licensors).",
        "We grant you a limited, non-exclusive, revocable, non-transferable license to install and play our games strictly for personal, non-commercial entertainment."
      ],
      items: [
        "You are welcome to create reviews, screenshots, streams, and gameplay videos (including monetized creator content) and use official assets from our <a href=\"/en/press/\">Press Kit</a> with credit to Velavant.",
        "You may not redistribute, resell, reverse-engineer, or repackage game builds or assets as your own without written permission."
      ]
    },
    {
      title: "3. Acceptable Use",
      paragraphs: [
        "You agree not to misuse our website or applications, not to distribute tampered or malware-infected builds under the Velavant name, and not to disrupt optional online features or hosting infrastructure."
      ]
    },
    {
      title: "4. App Stores, Voluntary Support & Updates",
      paragraphs: [
        `Official Velavant releases are distributed via authorized stores (${escapeHtml(storesText)}). Downloads, billing or refunds (where applicable), and automatic updates are also governed by each platform's own terms.`,
        "Selected RuStore builds may offer an optional voluntary developer-support tip processed exclusively via the official RuStore Pay SDK (payment agent: OOO Mnogo Prilozheniy / RuStore). Voluntary support grants no gameplay advantage and does not affect balance; billing, receipts, and refund requests are handled directly by RuStore under its store rules.",
        "We may release patches, balance updates, and compatibility improvements while aiming to preserve local save compatibility whenever possible."
      ]
    },
    {
      title: "5. Disclaimer & Limitation of Liability",
      paragraphs: [
        "The website and software are provided on an \"as is\" and \"as available\" basis. To the fullest extent permitted by applicable law, Velavant is not liable for indirect or incidental damages, loss of local saves caused by hardware failure, device resets, or unofficial builds downloaded from third-party sites."
      ]
    },
    {
      title: "6. Privacy",
      paragraphs: [
        "Our privacy-first commitment (no cookies or third-party trackers) and per-app disclosures are detailed in the <a href=\"/privacy/\">Velavant Privacy Policy</a> and individual <code>/privacy/&lt;slug&gt;/</code> pages."
      ]
    },
    {
      title: "7. Governing Law & Contact",
      paragraphs: [
        `These Terms are governed by the laws of the Russian Federation, without limiting mandatory consumer protection rights applicable in your jurisdiction. Effective date: <strong>${escapeHtml(effectiveEn)}</strong>.`,
        `For licensing, copyright, or support inquiries, contact ${emailLink}.`
      ]
    }
  ];

  const projectLinksHtml = projects
    .map((p) => {
      const pathStr = `/privacy/${p.slug}/`;
      return `<a class="legal-link" href="${escapeHtml(pathStr)}">
              <span>${escapeHtml(p.ru.title)} / ${escapeHtml(p.en.title)} · Privacy Policy</span>
              <code>${escapeHtml(pathStr)}</code>
            </a>`;
    })
    .join("\n");

  return `    <section class="page-hero">
      <div class="container">
        <p class="kicker">RU + EN · velavant.ru/terms/</p>
        <h1 class="page-title">Условия использования · Terms of Use</h1>
        <p class="page-lead">Правила использования сайта ${escapeHtml(site.domain)}, игр студии ${escapeHtml(site.brand)} и официальных материалов пресс-кита.</p>
        <div class="legal-jump-bar">
          <a class="btn btn-secondary btn-sm" href="#ru">Русская версия (RU)</a>
          <a class="btn btn-secondary btn-sm" href="#en">English Version (EN)</a>
          <a class="btn btn-link btn-sm" href="/privacy/">Политика конфиденциальности / Privacy</a>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="bilingual-grid">
          <article class="doc-card" id="ru" lang="ru">
            <div class="doc-card-head">
              <h2>Условия использования (RU)</h2>
              <span class="doc-meta">Редакция от ${escapeHtml(effectiveRu)}</span>
            </div>
            ${renderLegalSections(ruSections)}
          </article>

          <article class="doc-card" id="en" lang="en">
            <div class="doc-card-head">
              <h2>Terms of Use (EN)</h2>
              <span class="doc-meta">Effective ${escapeHtml(effectiveEn)}</span>
            </div>
            ${renderLegalSections(enSections)}
          </article>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="legal-quick-box">
          <div class="legal-quick-title">Связанные юридические документы / Related Legal Documents</div>
          <div class="legal-links">
            <a class="legal-link" href="/privacy/">
              <span>Общая политика конфиденциальности / Studio Privacy Policy</span>
              <code>/privacy/</code>
            </a>
            ${projectLinksHtml}
          </div>
        </div>
      </div>
    </section>`;
}

function renderSupportPage(site, projects, lang) {
  const t = site.i18n[lang];
  const sp = t.supportPage;
  const telegramUrl = sanitizeUrl(site.telegramUrl);
  const vkUrl = sanitizeUrl(site.vkUrl);
  const bugMailto = `mailto:${site.email}?subject=${encodeURIComponent(sp.bugTemplateSubject)}`;

  const projectLinksHtml = projects
    .map((p) => {
      const pathStr = `/privacy/${p.slug}/`;
      return `<a class="legal-link" href="${escapeHtml(pathStr)}">
              <span>${escapeHtml(p[lang].title)} · Privacy Policy</span>
              <code>${escapeHtml(pathStr)}</code>
            </a>`;
    })
    .join("\n");

  const bugStepsHtml = sp.bugSteps
    .map(
      (item) => `<article class="step-card">
            <span class="step-num">${escapeHtml(item.step)}</span>
            <h3 class="feature-title">${escapeHtml(item.title)}</h3>
            <p class="feature-text">${escapeHtml(item.text)}</p>
          </article>`
    )
    .join("\n");

  const faqHtml = sp.faqItems
    .map(
      (item, idx) => `<details class="faq-item"${idx === 0 ? " open" : ""}>
            <summary class="faq-question">
              <span>${escapeHtml(item.q)}</span>
              <span class="faq-chevron" aria-hidden="true"></span>
            </summary>
            <div class="faq-answer">
              <p>${escapeHtml(item.a)}</p>
            </div>
          </details>`
    )
    .join("\n");

  return `    <section class="page-hero">
      <div class="container">
        <p class="kicker">${escapeHtml(t.nav.support)} · ${escapeHtml(site.domain)}</p>
        <h1 class="page-title">${escapeHtml(t.sections.contactsTitle)}</h1>
        <p class="page-lead">${escapeHtml(t.sections.contactsSub)}</p>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="contact-strip">
          <div>
            <h2 class="contact-title">${escapeHtml(sp.directTitle)}</h2>
            <p class="contact-sub">${escapeHtml(sp.directSub)}</p>
            <div class="email-pill-group">
              <a class="email-box" href="mailto:${escapeHtml(site.email)}" data-track="email">${escapeHtml(site.email)}</a>
              <a class="btn btn-primary btn-sm" href="${escapeHtml(bugMailto)}" data-track="email">${escapeHtml(t.buttons.writeEmail)}</a>
              <button type="button" class="btn btn-secondary btn-sm" data-copy-email="${escapeHtml(site.email)}" data-copied-text="${escapeHtml(t.footer.copiedToast)}" data-track="email">${escapeHtml(t.buttons.copyEmail)}</button>
              ${telegramUrl ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(telegramUrl)}" target="_blank" rel="noopener noreferrer" data-track="tg">${escapeHtml(t.buttons.telegram)}</a>` : ""}
              ${vkUrl ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(vkUrl)}" target="_blank" rel="noopener noreferrer" data-track="vk">${escapeHtml(t.buttons.vk || "VK")}</a>` : ""}
            </div>
          </div>

          <div class="legal-quick-box">
            <div class="legal-quick-title">${escapeHtml(sp.moderationTitle)}</div>
            <p class="moderation-note">${escapeHtml(sp.moderationText)}</p>
            <div class="legal-links">
              <a class="legal-link legal-link-primary" href="/privacy/">
                <span>${escapeHtml(t.sections.legalStudio)}</span>
                <code>/privacy/</code>
              </a>
              ${projectLinksHtml}
              <a class="legal-link" href="/terms/">
                <span>${escapeHtml(t.buttons.termsLink)}</span>
                <code>/terms/</code>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="bug-report">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(sp.bugTitle)}</h2>
          <p class="sec-note">${escapeHtml(sp.bugNote)}</p>
        </div>

        <div class="steps-grid">
          ${bugStepsHtml}
        </div>

        <div class="actions" style="margin-top:22px">
          <a class="btn btn-primary btn-sm" href="${escapeHtml(bugMailto)}" data-track="email">${escapeHtml(sp.bugTemplateCta)}</a>
          <a class="btn btn-link btn-sm" href="${escapeHtml(prefixPath(lang, "/press/"))}"><span>${escapeHtml(t.buttons.pressKit)}</span><span class="cta-arrow" aria-hidden="true">→</span></a>
        </div>
      </div>
    </section>

    <section class="section" id="faq">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(sp.faqTitle)}</h2>
        </div>

        <div class="faq-list">
          ${faqHtml}
        </div>
      </div>
    </section>`;
}

function renderPressPage(site, projects, lang) {
  const t = site.i18n[lang];
  const pr = t.pressPage;
  const isRu = lang === "ru";
  const logos = [
    { label: "Logo 1024×1024", src: site.brandAssets.logo1024 },
    { label: "Logo 512×512", src: site.brandAssets.logo512 },
    { label: "Logo 216×216", src: site.brandAssets.logo216 },
    { label: "Mark 512×512", src: site.brandAssets.mark }
  ];

  const factsHtml = pr.facts
    .map(
      (f) => `<div class="fact-row">
            <dt class="fact-label">${escapeHtml(f.label)}</dt>
            <dd class="fact-value">${escapeHtml(f.value)}</dd>
          </div>`
    )
    .join("\n");

  const logoCards = logos
    .map(
      (item) => `<a class="kit-tile" href="${escapeHtml(sanitizeUrl(item.src))}" download>
          <img src="${escapeHtml(sanitizeUrl(item.src))}" alt="${escapeHtml(`${site.brand} ${item.label}`)}" loading="lazy">
          <div class="kit-tile-meta">
            <span>${escapeHtml(item.label)}</span>
            <span>${escapeHtml(t.buttons.downloadPng)}</span>
          </div>
        </a>`
    )
    .join("\n");

  const paletteInlineHtml = (site.brandPalette || [])
    .map(
      (sw) => `<button type="button" class="palette-chip" data-copy-text="${escapeHtml(sw.hex)}" data-copied-text="${escapeHtml(`${pr.hexCopied}: ${sw.hex}`)}" title="${escapeHtml(`${sw.name} (${sw.hex})`)}">
            <span class="palette-chip-dot" style="background:${escapeHtml(sw.hex)}" aria-hidden="true"></span>
            <code>${escapeHtml(sw.hex)}</code>
          </button>`
    )
    .join("\n          ");

  let lightboxCounter = 0;
  const allShots = [];
  const projectBlocksHtml = projects
    .map((p) => {
      const loc = p[lang];
      const shots = (p.assets.screenshots || []).slice(0, 4);
      const isPortrait = shots.length > 0 && shots[0].aspect === "portrait";
      const shotsHtml = shots
        .map((shot) => {
          const idx = lightboxCounter++;
          const safeSrc = sanitizeUrl(shot.src);
          const alt = (shot.alt && (shot.alt[lang] || shot.alt.ru)) || loc.title;
          const caption = (shot.caption && (shot.caption[lang] || shot.caption.ru)) || alt;
          allShots.push({ src: safeSrc, alt, caption });
          return `<button type="button" class="gallery-card" data-lightbox-index="${idx}" data-src="${escapeHtml(safeSrc)}" data-alt="${escapeHtml(alt)}" data-caption="${escapeHtml(`${loc.title} · ${caption}`)}" aria-label="${escapeHtml(`${t.buttons.openFull}: ${caption}`)}">
                  <span class="gallery-thumb">
                    <img src="${escapeHtml(safeSrc)}" alt="${escapeHtml(alt)}" loading="lazy">
                  </span>
                  <span class="gallery-caption">${escapeHtml(caption)}</span>
                </button>`;
        })
        .join("\n");

      return `<article class="press-project-card">
            <div class="press-project-head">
              <div>
                <p class="meta-line"><b class="${getStatusClass(p)}">${escapeHtml(loc.statusLabel)}</b> · ${escapeHtml(loc.genre)} · <code>${escapeHtml(p.packageId || p.slug)}</code></p>
                <h3 class="press-project-title">${escapeHtml(loc.fullTitle || loc.title)}</h3>
              </div>
              <div class="actions">
                <a class="btn btn-secondary btn-sm" href="${escapeHtml(prefixPath(lang, `/projects/${p.slug}/`))}">${escapeHtml(t.buttons.projectPage)}</a>
                <a class="btn btn-link btn-sm" href="/privacy/${escapeHtml(p.slug)}/">${escapeHtml(t.buttons.privacyShort)}</a>
              </div>
            </div>
            <p class="press-project-desc">${escapeHtml(loc.shortDesc)}</p>
            <div class="press-shots-grid ${isPortrait ? "press-shots-portrait" : "press-shots-landscape"}">
              ${shotsHtml}
            </div>
          </article>`;
    })
    .join("\n");

  const firstShot = allShots[0] || { src: sanitizeUrl(site.brandAssets.logo1024), alt: site.brand };

  return `    <section class="page-hero">
      <div class="container">
        <p class="kicker">${escapeHtml(t.nav.press)} · ${escapeHtml(site.brand)}</p>
        <h1 class="page-title">${escapeHtml(isRu ? "Пресс-кит Velavant" : "Velavant Press Kit")}</h1>
        <p class="page-lead">${escapeHtml(pr.lead)}</p>
        <div class="legal-jump-bar">
          <a class="btn btn-primary btn-sm" href="mailto:${escapeHtml(site.email)}?subject=${encodeURIComponent("Press / Media Inquiry · Velavant")}" data-track="email">${escapeHtml(site.email)}</a>
          <button type="button" class="btn btn-secondary btn-sm" data-copy-email="${escapeHtml(site.email)}" data-copied-text="${escapeHtml(t.footer.copiedToast)}" data-track="email">${escapeHtml(t.buttons.copyEmail)}</button>
          <a class="btn btn-link btn-sm" href="#logos">${escapeHtml(pr.logosTitle)}</a>
          <a class="btn btn-link btn-sm" href="#media">${escapeHtml(pr.mediaTitle)}</a>
        </div>
      </div>
    </section>

    <section class="section" id="facts">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(pr.factsTitle)}</h2>
        </div>
        <dl class="facts-table">
          ${factsHtml}
        </dl>
      </div>
    </section>

    <section class="section" id="boilerplate">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(pr.boilerplateTitle)}</h2>
        </div>
        <div class="boilerplate-grid">
          <article class="doc-card boilerplate-card">
            <h3>${escapeHtml(pr.shortTitle)}</h3>
            <p>${escapeHtml(pr.shortText)}</p>
            <div class="boilerplate-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-copy-text="${escapeHtml(pr.shortText)}" data-copied-text="${escapeHtml(t.buttons.copiedText)}">${escapeHtml(t.buttons.copyText)}</button>
            </div>
          </article>
          <article class="doc-card boilerplate-card">
            <h3>${escapeHtml(pr.longTitle)}</h3>
            <p>${escapeHtml(pr.longText)}</p>
            <div class="boilerplate-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-copy-text="${escapeHtml(pr.longText)}" data-copied-text="${escapeHtml(t.buttons.copiedText)}">${escapeHtml(t.buttons.copyText)}</button>
            </div>
          </article>
        </div>
      </div>
    </section>

    <section class="section" id="logos">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(pr.logosTitle)}</h2>
          <p class="sec-note">${escapeHtml(pr.logosNote)}</p>
        </div>
        <div class="brand-kit-grid">
          ${logoCards}
        </div>
        <div class="palette-strip" id="palette">
          <span class="palette-strip-label">${escapeHtml(pr.paletteTitle || "Deep Indigo & Cold Steel")}</span>
          <div class="palette-strip-chips">
            ${paletteInlineHtml}
          </div>
        </div>
      </div>
    </section>

    <section class="section" id="media">
      <div class="container">
        <div class="sec-head">
          <h2>${escapeHtml(pr.mediaTitle)}</h2>
          <p class="sec-note">${escapeHtml(pr.mediaNote)}</p>
        </div>
        <div class="press-projects-stack">
          ${projectBlocksHtml}
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="contact-strip">
          <div>
            <h2 class="contact-title">${escapeHtml(pr.pressContactTitle)}</h2>
            <p class="contact-sub">${escapeHtml(pr.pressContactText)}</p>
          </div>
          <div class="email-pill-group">
            <a class="email-box" href="mailto:${escapeHtml(site.email)}" data-track="email">${escapeHtml(site.email)}</a>
            <button type="button" class="btn btn-secondary btn-sm" data-copy-email="${escapeHtml(site.email)}" data-copied-text="${escapeHtml(t.footer.copiedToast)}" data-track="email">${escapeHtml(t.buttons.copyEmail)}</button>
          </div>
        </div>
      </div>
    </section>

    <div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-hidden="true" aria-label="${escapeHtml(pr.mediaTitle)}">
      <div class="lightbox-inner">
        <button type="button" class="lightbox-btn lightbox-close" id="lightboxClose" aria-label="${escapeHtml(t.aria.lightboxClose)}">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <line x1="6" y1="6" x2="18" y2="18"></line>
            <line x1="18" y1="6" x2="6" y2="18"></line>
          </svg>
        </button>

        <div class="lightbox-stage">
          <button type="button" class="lightbox-btn" id="lightboxPrev" aria-label="${escapeHtml(t.aria.lightboxPrev)}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </button>

          <img id="lightboxImg" src="${escapeHtml(firstShot.src)}" alt="${escapeHtml(firstShot.alt)}">

          <button type="button" class="lightbox-btn" id="lightboxNext" aria-label="${escapeHtml(t.aria.lightboxNext)}">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>

        <div class="lightbox-bar">
          <span id="lightboxCaption"></span>
          <span class="lightbox-counter" id="lightboxCounter"></span>
        </div>
      </div>
    </div>`;
}

function renderNotFoundPage(site) {
  const nf = site.i18n.ru.notFound;
  return `    <section class="section">
      <div class="container">
        <div class="not-found-box">
          <p class="kicker">${escapeHtml(nf.eyebrow)}</p>
          <h1 class="page-title">${escapeHtml(nf.heading)}</h1>
          <p class="page-lead" style="margin:0 auto">${escapeHtml(nf.text)}</p>
          <div class="not-found-actions">
            <a class="btn btn-primary btn-sm" href="/">На главную (RU)</a>
            <a class="btn btn-secondary btn-sm" href="/en/">Home (EN)</a>
            <a class="btn btn-link btn-sm" href="/privacy/">Privacy Policy</a>
          </div>
        </div>
      </div>
    </section>`;
}

module.exports = {
  hasActiveDownloads,
  isReleasedProject,
  getPlatformKeys,
  getStatusClass,
  sortActiveStores,
  getStoreTrackTarget,
  pickRelatedProjects,
  renderHomePage,
  renderProjectPage,
  renderPrivacyIndexPage,
  renderProjectPrivacyPage,
  renderTermsPage,
  renderSupportPage,
  renderPressPage,
  renderNotFoundPage
};
