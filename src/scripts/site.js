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
      var email = btn.getAttribute("data-copy-email") || "support@velavant.ru";
      var copiedText = btn.getAttribute("data-copied-text") || email;
      copyToClipboard(email, copiedText);
    });
  });

  // Generic copy text / swatch buttons (press kit copy & HEX palette)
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
      if (window.innerWidth > 720 && mobileNav.classList.contains("is-open")) {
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

  // Platform filter on storefront home page
  var filterButtons = Array.prototype.slice.call(document.querySelectorAll("[data-platform-filter]"));
  var gameCards = Array.prototype.slice.call(document.querySelectorAll("[data-game-card]"));
  if (filterButtons.length && gameCards.length) {
    var releasesSection = document.getElementById("releases");
    var releasesContent = document.getElementById("releasesContent");
    var flagshipsStack = document.getElementById("flagshipsStack");
    var catalogAvailableGrid = document.getElementById("catalogAvailableGrid");
    var inDevSection = document.getElementById("in-dev");
    var filterStatus = document.getElementById("platformFilterStatus");
    var totalGames = gameCards.length;

    var applyPlatformFilter = function (platform) {
      var visibleTotal = 0;
      var visibleFlagships = 0;
      var visibleCatalog = 0;
      var visibleInDev = 0;

      gameCards.forEach(function (card) {
        var raw = (card.getAttribute("data-platforms") || "").trim();
        var list = raw ? raw.split(/\s+/) : [];
        var matches = platform === "all" || list.indexOf(platform) !== -1;
        card.hidden = !matches;
        if (matches) {
          visibleTotal += 1;
          var bucket = card.getAttribute("data-bucket") || "";
          if (bucket === "flagship") visibleFlagships += 1;
          else if (bucket === "catalog") visibleCatalog += 1;
          else if (bucket === "soon") visibleInDev += 1;
        }
      });

      if (flagshipsStack) flagshipsStack.hidden = visibleFlagships === 0;
      if (catalogAvailableGrid) catalogAvailableGrid.hidden = visibleCatalog === 0;
      if (releasesContent) releasesContent.hidden = visibleFlagships + visibleCatalog === 0;
      if (releasesSection) {
        releasesSection.classList.toggle("is-filter-only", visibleFlagships + visibleCatalog === 0);
      }
      if (inDevSection) inDevSection.hidden = visibleInDev === 0;

      filterButtons.forEach(function (btn) {
        var active = btn.getAttribute("data-platform-filter") === platform;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      if (filterStatus) {
        var prefix = filterStatus.getAttribute("data-showing-prefix") || "Показано";
        var ofWord = filterStatus.getAttribute("data-of-word") || "из";
        filterStatus.textContent = prefix + " " + String(visibleTotal) + " " + ofWord + " " + String(totalGames);
      }
    };

    filterButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var platform = btn.getAttribute("data-platform-filter") || "all";
        applyPlatformFilter(platform);
      });
    });

    // Ensure anchor navigation to #releases / #in-dev works even if filtered out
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
})();
