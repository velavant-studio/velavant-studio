"use strict";

const fs = require("node:fs");
const path = require("node:path");

const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};

function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value).replace(/[&<>"']/g, (ch) => HTML_ESCAPE_MAP[ch]);
}

function sanitizeUrl(rawUrl) {
  if (typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";

  if (
    trimmed.startsWith("/") ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("./") ||
    trimmed.startsWith("../")
  ) {
    if (trimmed.startsWith("//") || trimmed.includes("\\")) return "";
    try {
      const parsed = new URL(trimmed, "https://velavant.local");
      if (parsed.origin !== "https://velavant.local") return "";
    } catch {
      return "";
    }
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  if (lower.startsWith("https://") || lower.startsWith("mailto:")) {
    return trimmed;
  }

  return "";
}

function assertSafeProjectSlug(slug) {
  if (typeof slug !== "string" || !/^[a-z0-9-]+$/.test(slug)) {
    throw new Error(`Invalid project slug: ${String(slug)}`);
  }
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeForbiddenPattern(entry) {
  if (entry instanceof RegExp) return entry;
  const trimmed = String(entry || "").trim();
  if (!trimmed) return null;
  return new RegExp(escapeRegExp(trimmed), "i");
}

function getForbiddenBrandPatterns(options = {}) {
  if (Array.isArray(options.forbiddenPatterns)) {
    return options.forbiddenPatterns.map(normalizeForbiddenPattern).filter(Boolean);
  }

  const rawEntries = [];
  const envRaw = process.env.VELAVANT_FORBIDDEN_BRANDS;
  if (typeof envRaw === "string" && envRaw.trim()) {
    for (const part of envRaw.split(/[,;\r\n]+/)) {
      const cleaned = part.trim();
      if (cleaned) rawEntries.push(cleaned);
    }
  }

  const rootDir = options.rootDir || path.resolve(__dirname, "..");
  const patternsFile =
    options.forbiddenBrandsFile ||
    process.env.VELAVANT_FORBIDDEN_BRANDS_FILE ||
    path.join(rootDir, ".velavant_forbidden_brands");
  if (patternsFile && fs.existsSync(patternsFile) && fs.statSync(patternsFile).isFile()) {
    const fileContent = fs.readFileSync(patternsFile, "utf8");
    for (const line of fileContent.split(/\r?\n/)) {
      const cleaned = line.trim();
      if (!cleaned || cleaned.startsWith("#")) continue;
      rawEntries.push(cleaned);
    }
  }

  return rawEntries.map(normalizeForbiddenPattern).filter(Boolean);
}

function assertNoForbiddenBrand(text, contextLabel, forbiddenPatterns) {
  if (typeof text !== "string") return;
  const patterns = Array.isArray(forbiddenPatterns)
    ? forbiddenPatterns.map(normalizeForbiddenPattern).filter(Boolean)
    : getForbiddenBrandPatterns();
  for (const pattern of patterns) {
    if (pattern.test(text)) {
      throw new Error(`Brand isolation violation detected in ${contextLabel}`);
    }
  }
}

function readJsonFile(filePath, options = {}) {
  const raw = fs.readFileSync(filePath, "utf8");
  assertNoForbiddenBrand(raw, filePath, getForbiddenBrandPatterns(options));
  return JSON.parse(raw);
}

function writeFileEnsuringDir(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content, "utf8");
}

function copyDirRecursive(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(dstDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const dstPath = path.join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, dstPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, dstPath);
    }
  }
}

function prefixPath(lang, subPath) {
  const clean = subPath.startsWith("/") ? subPath : `/${subPath}`;
  if (lang === "en") {
    return clean === "/" ? "/en/" : `/en${clean}`;
  }
  return clean;
}

function readImageDimensions(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24) return null;

  // PNG: 8-byte signature + IHDR chunk (width @ 16, height @ 20)
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf.toString("ascii", 12, 16) === "IHDR"
  ) {
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20)
    };
  }

  // JPEG: scan segments for SOF markers
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (offset < buf.length && buf[offset] === 0xff) {
        offset += 1;
      }
      if (offset >= buf.length) break;
      const marker = buf[offset];
      offset += 1;

      if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
        continue;
      }
      if (offset + 2 > buf.length) break;
      const segLen = buf.readUInt16BE(offset);
      if (segLen < 2 || offset + segLen > buf.length) break;

      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && offset + 7 < buf.length) {
        return {
          height: buf.readUInt16BE(offset + 3),
          width: buf.readUInt16BE(offset + 5)
        };
      }
      offset += segLen;
    }
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP" &&
    buf.length >= 30
  ) {
    const chunk = buf.toString("ascii", 12, 16);
    if (chunk === "VP8X") {
      const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return { width, height };
    }
    if (chunk === "VP8 " && buf.length >= 30) {
      return {
        width: buf.readUInt16LE(26) & 0x3fff,
        height: buf.readUInt16LE(28) & 0x3fff
      };
    }
    if (chunk === "VP8L" && buf.length >= 25) {
      const bits = buf.readUInt32LE(21);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1
      };
    }
  }

  return null;
}

module.exports = {
  escapeHtml,
  sanitizeUrl,
  assertSafeProjectSlug,
  getForbiddenBrandPatterns,
  assertNoForbiddenBrand,
  readJsonFile,
  writeFileEnsuringDir,
  copyDirRecursive,
  prefixPath,
  readImageDimensions
};
