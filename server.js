"use strict";

/**
 * 拾弦 · 零基础吉他课
 * 一个没有第三方依赖的本地静态服务器。
 * 运行：node server.js   （或双击 start.bat）
 */

const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 4173;
const HOST = "127.0.0.1";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff"
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    send(res, 405, "Method Not Allowed");
    return;
  }

  let pathname = "/";
  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${HOST}`).pathname);
  } catch (error) {
    send(res, 400, "Bad Request");
    return;
  }

  if (pathname === "/") pathname = "/index.html";
  const filePath = path.resolve(ROOT, `.${pathname}`);
  const relative = path.relative(ROOT, filePath);

  if (relative.startsWith("..") || path.isAbsolute(relative)) {
    send(res, 403, "Forbidden");
    return;
  }

  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      send(res, 404, "页面没有找到。返回首页：http://127.0.0.1:" + PORT);
      return;
    }

    fs.readFile(filePath, (readError, data) => {
      if (readError) {
        send(res, 500, "读取文件失败");
        return;
      }
      const extension = path.extname(filePath).toLowerCase();
      const type = MIME_TYPES[extension] || "application/octet-stream";
      res.writeHead(200, {
        "Content-Type": type,
        "Content-Length": data.length,
        "Cache-Control": "no-cache",
        "X-Content-Type-Options": "nosniff"
      });
      if (req.method === "HEAD") res.end();
      else res.end(data);
    });
  });
});

function openBrowser(url) {
  if (process.env.NO_OPEN === "1" || process.platform !== "win32") return;
  try {
    const child = spawn("cmd", ["/c", "start", "", url], {
      detached: true,
      stdio: "ignore",
      windowsHide: true
    });
    child.unref();
  } catch (error) {
    /* The printed URL is enough if the browser cannot be opened automatically. */
  }
}

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error("");
    console.error(`  端口 ${PORT} 已经被占用。`);
    console.error("  可能是这个学习网站已经打开过一个窗口，也可能是别的程序占用了端口。");
    console.error(`  先试试直接访问：http://${HOST}:${PORT}`);
    console.error("  如果打不开，请关闭旧的命令行窗口后再运行一次。");
    console.error("");
    process.exit(1);
    return;
  }
  console.error(error);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST}:${PORT}`;
  console.log("");
  console.log("  拾弦 · 零基础吉他课");
  console.log("  ─────────────────────────────");
  console.log(`  已启动：${url}`);
  console.log("  按 Ctrl + C 可以停止。");
  console.log("  麦克风调音器在 localhost 下才能获得权限。");
  console.log("");
  openBrowser(url);
});

process.on("SIGINT", () => {
  server.close(() => process.exit(0));
});
