"use strict";

const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const DEFAULT_DIST = path.resolve(__dirname, "..", "dist");
const DEFAULT_HOST = "127.0.0.1";
const DEFAULT_PORT = Number(process.env.PORT || 4173);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8"
};

function resolveFilePath(distDir, urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split("?")[0]);
  } catch {
    return null;
  }

  if (decoded.includes("\0")) return null;
  const clean = decoded.replace(/^\/+/, "");
  const rootResolved = path.resolve(distDir);
  const candidate = path.resolve(rootResolved, clean);

  if (candidate !== rootResolved && !candidate.startsWith(rootResolved + path.sep)) {
    return null;
  }

  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
    return candidate;
  }

  const indexFile = path.join(candidate, "index.html");
  if (fs.existsSync(indexFile) && fs.statSync(indexFile).isFile()) {
    return indexFile;
  }

  return undefined;
}

function createStaticServer(distDir = DEFAULT_DIST) {
  return http.createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Method Not Allowed");
      return;
    }

    const filePath = resolveFilePath(distDir, req.url || "/");
    if (filePath === null) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Forbidden");
      return;
    }

    if (!filePath) {
      const notFoundPath = path.join(distDir, "404.html");
      if (fs.existsSync(notFoundPath)) {
        res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        if (req.method === "HEAD") {
          res.end();
        } else {
          fs.createReadStream(notFoundPath).pipe(res);
        }
      } else {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("Not Found");
      }
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || "application/octet-stream";
    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    if (req.method === "HEAD") {
      res.end();
    } else {
      fs.createReadStream(filePath).pipe(res);
    }
  });
}

if (require.main === module) {
  if (!fs.existsSync(DEFAULT_DIST)) {
    console.error(`dist/ not found at ${DEFAULT_DIST}. Run "node scripts/build.js" first.`);
    process.exit(1);
  }
  const server = createStaticServer(DEFAULT_DIST);
  server.listen(DEFAULT_PORT, DEFAULT_HOST, () => {
    console.log(`Velavant static preview running at http://${DEFAULT_HOST}:${DEFAULT_PORT}/`);
  });
}

module.exports = { createStaticServer, resolveFilePath };
