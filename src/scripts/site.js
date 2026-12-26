(function () {
  "use strict";

  var toast = document.getElementById("toast");
  var toastTimer = null;

  function showToast(message) {
    if (!toast || !message) return;
    toast.textContent = message;
    toast.classList.add("show");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.classList.remove("show");
    }, 2400);
  }

  // Copy email buttons
  document.querySelectorAll("[data-copy-email]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var email = btn.getAttribute("data-copy-email") || "velavant@yandex.ru";
      var copiedText = btn.getAttribute("data-copied-text") || email;
      copyToClipboard(email, copiedText);
    });
  });

  // Generic copy text / palette chip buttons
  document.querySelectorAll("[data-copy-text]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-copy-text") || "";
      if (!text) return;
      var copiedText = btn.getAttribute("data-copied-text") || text;
      copyToClipboard(text, copiedText);
    });
  });

  function copyToClipboard(text, copiedText) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        function () { showToast(copiedText); },
        function () { fallbackCopy(text, copiedText); }
      );
    } else {
      fallbackCopy(text, copiedText);
    }
  }

  function fallbackCopy(text, copiedText) {
    var area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand("copy");
    } catch (_) {
      // Ignore clipboard restriction
    }
    document.body.removeChild(area);
    showToast(copiedText);
  }

  // Mobile navigation toggle
  var menuBtn = document.getElementById("mobileMenuBtn");
  var mobileNav = document.getElementById("mobileNav");
  var siteHeader = document.querySelector(".site-header");
  if (menuBtn && mobileNav) {
    var openLabel = menuBtn.getAttribute("data-open-label") || menuBtn.getAttribute("aria-label") || "Open menu";
    var closeLabel = menuBtn.getAttribute("data-close-label") || openLabel;

    var setMenuOpen = function (open) {
      mobileNav.classList.toggle("is-open", open);
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      menuBtn.setAttribute("aria-label", open ? closeLabel : openLabel);
    };

    menuBtn.addEventListener("click", function () {
      setMenuOpen(!mobileNav.classList.contains("is-open"));
    });

    mobileNav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", function () {
        setMenuOpen(false);
      });
    });

    document.addEventListener("click", function (ev) {
      if (!mobileNav.classList.contains("is-open")) return;
      if (siteHeader && !siteHeader.contains(ev.target)) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("focusin", function (ev) {
      if (!mobileNav.classList.contains("is-open")) return;
      if (siteHeader && !siteHeader.contains(ev.target)) {
        setMenuOpen(false);
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 860 && mobileNav.classList.contains("is-open")) {
        setMenuOpen(false);
      }
    });

    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && mobileNav.classList.contains("is-open")) {
        setMenuOpen(false);
        menuBtn.focus();
      }
    });
  }

  // Platform tab filter on storefront catalog shelves
  var filterButtons = Array.prototype.slice.call(document.querySelectorAll("[data-platform-filter]"));
  var catalogCards = Array.prototype.slice.call(
    document.querySelectorAll('[data-game-card]:not([data-bucket="spotlight"])')
  );
  if (filterButtons.length && catalogCards.length) {
    var releasesSection = document.getElementById("releases");
    var releasesContent = document.getElementById("releasesContent");
    var shelfDesktopMobile = document.getElementById("shelfDesktopMobile");
    var shelfWeb = document.getElementById("shelfWeb");
    var inDevSection = document.getElementById("in-dev");

    var applyPlatformFilter = function (platform) {
      var visibleDesktop = 0;
      var visibleWeb = 0;
      var visibleInDev = 0;

      catalogCards.forEach(function (card) {
        var raw = (card.getAttribute("data-platforms") || "").trim();
        var list = raw ? raw.split(/\s+/) : [];
        var matches = platform === "all" || list.indexOf(platform) !== -1;
        card.hidden = !matches;
        if (matches) {
          var bucket = card.getAttribute("data-bucket") || "";
          if (bucket === "desktop") visibleDesktop += 1;
          else if (bucket === "web") visibleWeb += 1;
          else if (bucket === "soon") visibleInDev += 1;
        }
      });

      if (shelfDesktopMobile) shelfDesktopMobile.hidden = visibleDesktop === 0;
      if (shelfWeb) shelfWeb.hidden = visibleWeb === 0;
      if (releasesContent) releasesContent.hidden = visibleDesktop + visibleWeb === 0;
      if (releasesSection) {
        releasesSection.classList.toggle("is-filter-only", visibleDesktop + visibleWeb === 0);
      }
      if (inDevSection) inDevSection.hidden = visibleInDev === 0;

      filterButtons.forEach(function (btn) {
        var active = btn.getAttribute("data-platform-filter") === platform;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    };

    filterButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var platform = btn.getAttribute("data-platform-filter") || "all";
        applyPlatformFilter(platform);
      });
    });

    var resetFilterForHash = function (hash) {
      if (hash === "#in-dev" && inDevSection && inDevSection.hidden) {
        applyPlatformFilter("all");
      } else if (hash === "#releases" && releasesContent && releasesContent.hidden) {
        applyPlatformFilter("all");
      }
    };

    document.querySelectorAll('a[href$="#in-dev"], a[href$="#releases"]').forEach(function (link) {
      link.addEventListener("click", function () {
        var href = link.getAttribute("href") || "";
        var idx = href.indexOf("#");
        if (idx !== -1) resetFilterForHash(href.slice(idx));
      });
    });

    window.addEventListener("hashchange", function () {
      resetFilterForHash(window.location.hash);
    });
  }

  // Screenshot gallery lightbox
  var triggers = Array.prototype.slice.call(document.querySelectorAll("[data-lightbox-index]"));
  var lightbox = document.getElementById("lightbox");
  if (triggers.length && lightbox) {
    var lbImg = document.getElementById("lightboxImg");
    var lbCaption = document.getElementById("lightboxCaption");
    var lbCounter = document.getElementById("lightboxCounter");
    var lbClose = document.getElementById("lightboxClose");
    var lbPrev = document.getElementById("lightboxPrev");
    var lbNext = document.getElementById("lightboxNext");
    var focusables = [lbClose, lbPrev, lbNext].filter(Boolean);
    var currentIndex = 0;
    var lastFocused = null;

    var items = triggers.map(function (el) {
      return {
        src: el.getAttribute("data-src") || "",
        alt: el.getAttribute("data-alt") || "",
        caption: el.getAttribute("data-caption") || ""
      };
    });

    function renderSlide(index) {
      currentIndex = (index + items.length) % items.length;
      var item = items[currentIndex];
      lbImg.src = item.src;
      lbImg.alt = item.alt;
      lbCaption.textContent = item.caption;
      lbCounter.textContent = String(currentIndex + 1) + " / " + String(items.length);
    }

    function openLightbox(index, triggerEl) {
      lastFocused = triggerEl || document.activeElement;
      renderSlide(index);
      lightbox.classList.add("is-open");
      lightbox.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      if (lbClose) lbClose.focus();
    }

    function closeLightbox() {
      lightbox.classList.remove("is-open");
      lightbox.setAttribute("aria-hidden", "true");
      document.body.style.overflow = "";
      if (lastFocused && typeof lastFocused.focus === "function") {
        lastFocused.focus();
      }
    }

    triggers.forEach(function (el) {
      el.addEventListener("click", function () {
        var idx = parseInt(el.getAttribute("data-lightbox-index"), 10) || 0;
        openLightbox(idx, el);
      });
    });

    if (lbClose) lbClose.addEventListener("click", closeLightbox);
    if (lbPrev) lbPrev.addEventListener("click", function () { renderSlide(currentIndex - 1); });
    if (lbNext) lbNext.addEventListener("click", function () { renderSlide(currentIndex + 1); });

    lightbox.addEventListener("click", function (ev) {
      if (ev.target === lightbox) closeLightbox();
    });

    document.addEventListener("keydown", function (ev) {
      if (!lightbox.classList.contains("is-open")) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeLightbox();
      } else if (ev.key === "ArrowLeft") {
        ev.preventDefault();
        renderSlide(currentIndex - 1);
      } else if (ev.key === "ArrowRight") {
        ev.preventDefault();
        renderSlide(currentIndex + 1);
      } else if (ev.key === "Home") {
        ev.preventDefault();
        renderSlide(0);
      } else if (ev.key === "End") {
        ev.preventDefault();
        renderSlide(items.length - 1);
      } else if (ev.key === "Tab" && focusables.length) {
        var idx = focusables.indexOf(document.activeElement);
        ev.preventDefault();
        if (ev.shiftKey) {
          var prevIdx = idx <= 0 ? focusables.length - 1 : idx - 1;
          focusables[prevIdx].focus();
        } else {
          var nextIdx = idx < 0 || idx >= focusables.length - 1 ? 0 : idx + 1;
          focusables[nextIdx].focus();
        }
      }
    });
  }

  // Anonymous first-party hit counter (production domain only, no cookies/PII/bots)
  (function initVelavantHit() {
    var statsUrl = document.body ? document.body.getAttribute("data-stats-url") : "";
    if (!statsUrl || statsUrl.indexOf("https://") !== 0) return;
    if (window.location.hostname !== "velavant.ru" || navigator.webdriver) return;

    var ALLOWED_UTMS = {
      pikabu: 1,
      dtf: 1,
      vk: 1,
      tg: 1,
      "4pda": 1,
      itch: 1,
      rustore: 1,
      appgallery: 1,
      playgama: 1,
      gp: 1,
      beta: 1,
      yt: 1,
      shorts: 1,
      clips: 1,
      feat28: 1,
      v123: 1,
      direct: 1,
      profile: 1,
      promo: 1
    };

    var rawPage = document.body ? (document.body.getAttribute("data-stats-page") || "").trim() : "";
    var page = rawPage ? rawPage.slice(0, 80) : "_other";
    var refHost = "";
    if (document.referrer) {
      try {
        var host = new URL(document.referrer).hostname.toLowerCase().slice(0, 80);
        if (host && /^[a-z0-9.-]+$/.test(host)) refHost = host;
      } catch (_) {}
    }
    var utm = "";
    if (window.location.search && typeof URLSearchParams === "function") {
      var sp = new URLSearchParams(window.location.search);
      var rawUtm = (sp.get("utm_campaign") || sp.get("utm_source") || sp.get("utm") || "").trim().slice(0, 32).toLowerCase();
      if (rawUtm) {
        utm = Object.prototype.hasOwnProperty.call(ALLOWED_UTMS, rawUtm) ? rawUtm : "other";
      }
    }

    function sendHit(eventType, target) {
      var payload = { e: eventType, p: page, r: refHost, u: utm };
      if (target) payload.t = target;
      var body = JSON.stringify(payload);
      if (typeof window.fetch === "function") {
        window
          .fetch(statsUrl, {
            method: "POST",
            mode: "cors",
            credentials: "omit",
            referrerPolicy: "no-referrer",
            keepalive: true,
            headers: { "Content-Type": "text/plain;charset=UTF-8" },
            body: body
          })
          .catch(function () {});
        return;
      }
      try {
        if (navigator.sendBeacon) navigator.sendBeacon(statsUrl, body);
      } catch (_) {}
    }

    var pvSent = false;
    function sendPvOnce() {
      if (pvSent) return;
      pvSent = true;
      sendHit("pv", "");
    }

    if (document.prerendering) {
      document.addEventListener("prerenderingchange", sendPvOnce, { once: true });
    } else if (document.visibilityState !== "prerender") {
      sendPvOnce();
    }

    function handleTrack(ev) {
      if (!ev.target || typeof ev.target.closest !== "function") return;
      var el = ev.target.closest("[data-track]");
      if (!el) return;
      var target = (el.getAttribute("data-track") || "").trim().slice(0, 24).toLowerCase();
      if (target) sendHit("click", target);
    }

    document.addEventListener("click", handleTrack);
    document.addEventListener("auxclick", function (ev) {
      if (ev.button === 1) handleTrack(ev);
    });
  })();
})();
