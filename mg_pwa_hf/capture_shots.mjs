import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const projectDir = path.resolve("mg_pwa_hf");
const outDir = path.join(projectDir, "assets", "shots");
fs.mkdirSync(outDir, { recursive: true });

function findChromeBinary() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  const cacheRoots = [
    path.join(os.homedir(), ".cache", "hyperframes"),
    path.join(os.homedir(), ".cache", "puppeteer"),
    "/usr/bin",
  ];
  const walk = (dir, depth = 0) => {
    if (depth > 5 || !fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, depth + 1);
      else if (entry.name === "chrome" || entry.name === "chrome-headless-shell" || entry.name === "chromium") {
        candidates.push(full);
      }
    }
  };
  for (const r of cacheRoots) walk(r);
  return candidates.find((p) => {
    try {
      fs.accessSync(p, fs.constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".css": "text/css",
  ".js": "application/javascript",
  ".json": "application/json",
};

const server = http.createServer((req, res) => {
  const cleanPath = (req.url || "/").split("?")[0].replace(/^\/+/, "");
  const filePath = path.join(projectDir, cleanPath || "shots_renderer.html");
  if (!filePath.startsWith(projectDir) || !fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();

const require = createRequire(path.resolve("node_modules/hyperframes/package.json"));
const puppeteer = require("puppeteer-core");
const executablePath = findChromeBinary();

const browser = await puppeteer.launch({
  executablePath,
  headless: true,
  args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
});

try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 920, deviceScaleFactor: 2 });
  await page.goto(`http://127.0.0.1:${port}/shots_renderer.html`, { waitUntil: "networkidle0" });

  const targets = [
    ["#shot-home", "home.png"],
    ["#shot-account", "account.png"],
    ["#shot-rider-modal", "rider_modal.png"],
    ["#shot-radar-active", "radar_active.png"],
  ];

  for (const [selector, filename] of targets) {
    const el = await page.$(selector);
    if (!el) throw new Error(`Missing element ${selector}`);
    await el.screenshot({ path: path.join(outDir, filename) });
    console.log(`Captured ${filename} (@2x 390x844 -> 780x1688)`);
  }

  // Extract exact normalized boundingBoxes relative to each 390x844 shot frame
  const boxes = await page.evaluate(() => {
    const relBox = (frameId, elemId) => {
      const fr = document.getElementById(frameId).getBoundingClientRect();
      const el = document.getElementById(elemId).getBoundingClientRect();
      return {
        leftPct: +(((el.left - fr.left) / fr.width) * 100).toFixed(2),
        topPct: +(((el.top - fr.top) / fr.height) * 100).toFixed(2),
        widthPct: +((el.width / fr.width) * 100).toFixed(2),
        heightPct: +((el.height / fr.height) * 100).toFixed(2),
      };
    };
    return {
      btnTrabajar: relBox("shot-account", "btn-trabajar"),
      fieldCedulaMoto: relBox("shot-rider-modal", "field-cedula-moto"),
      uploadCedula: relBox("shot-rider-modal", "upload-cedula"),
      uploadMoto: relBox("shot-rider-modal", "upload-moto"),
      btnEnviar: relBox("shot-rider-modal", "btn-enviar"),
      btnContraofertar: relBox("shot-radar-active", "btn-contraofertar"),
    };
  });

  fs.writeFileSync(path.join(outDir, "boxes.json"), JSON.stringify(boxes, null, 2));
  console.log("Saved exact bounding boxes to assets/shots/boxes.json:", JSON.stringify(boxes));
} finally {
  await browser.close();
  server.close();
}
