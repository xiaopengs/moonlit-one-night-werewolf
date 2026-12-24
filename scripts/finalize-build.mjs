import { generateSW } from "workbox-build";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const publicDir = path.join(root, "public");
const outputDir = path.join(root, "dist", "public");

async function writeVerified(destination, contents) {
  await mkdir(path.dirname(destination), { recursive: true });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await writeFile(destination, contents);
    const persisted = await readFile(destination).catch(() => null);
    if (persisted?.equals(contents)) return;
  }
  throw new Error(`Output verification failed: ${destination}`);
}

async function copyDirectory(source, destination) {
  let copied = 0;
  const entries = await readdir(source, { withFileTypes: true });
  for (const entry of entries) {
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copied += await copyDirectory(sourcePath, destinationPath);
    } else if (entry.isFile()) {
      await writeVerified(destinationPath, await readFile(sourcePath));
      copied += 1;
    }
  }
  return copied;
}

const copied = await copyDirectory(publicDir, outputDir);
const index = await readFile(path.join(outputDir, "index.html"), "utf8");
const entry = index.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
if (!entry) throw new Error("Client entry reference is missing");
await readFile(path.join(outputDir, entry));

async function precacheManifest(directory, relativeDirectory = "") {
  const entries = await readdir(path.join(directory, relativeDirectory), { withFileTypes: true });
  const manifest = [];
  for (const item of entries) {
    const relative = path.join(relativeDirectory, item.name);
    if (item.isDirectory()) {
      manifest.push(...await precacheManifest(directory, relative));
      continue;
    }
    const url = relative.split(path.sep).join("/");
    if (!/\.(?:js|css|png|ico|svg|webmanifest|mp3)$/.test(url) || url === "sw.js" || /^workbox-.*\.js$/.test(url)) continue;
    const contents = await readFile(path.join(directory, relative));
    manifest.push({ url, revision: createHash("sha256").update(contents).digest("hex") });
  }
  return manifest;
}

const referencedAssets = [...index.matchAll(/(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/g)].map((match) => match[1]);
const manifestByUrl = new Map();
for (const asset of referencedAssets) {
  const contents = await readFile(path.join(outputDir, asset));
  manifestByUrl.set(asset.slice(1), { url: asset.slice(1), revision: createHash("sha256").update(contents).digest("hex") });
}
for (const item of await precacheManifest(outputDir)) manifestByUrl.set(item.url, item);
const manifest = [...manifestByUrl.values()].sort((a, b) => a.url.localeCompare(b.url));
if (!manifest.some((item) => item.url === entry.slice(1))) throw new Error("Client entry is missing from the explicit precache manifest");

const temporary = await mkdtemp(path.join(tmpdir(), "moonlit-sw-"));
try {
  let serviceWorker;
  let result;
  let hasRequiredAudio = false;
  let hasEntry = false;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const temporarySw = path.join(temporary, `sw-${attempt}.js`);
    result = await generateSW({
      swDest: temporarySw,
      globDirectory: outputDir,
      globPatterns: [],
      additionalManifestEntries: manifest,
      inlineWorkboxRuntime: true,
      maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      cleanupOutdatedCaches: true,
      clientsClaim: true,
      skipWaiting: true,
      disableDevLogs: true,
      sourcemap: false,
      mode: "production",
      runtimeCaching: [
        { urlPattern: ({ request }) => request.mode === "navigate", handler: "NetworkOnly" },
        { urlPattern: ({ url }) => url.pathname.startsWith("/api/"), handler: "NetworkOnly" },
      ],
    });
    serviceWorker = await readFile(temporarySw);
    const requiredAudio = ["voice/lobby.mp3", "audio/moonlit-piano.mp3", ...[1, 2, 3, 4, 5].map((number) => `voice/countdown-${number}.mp3`)];
    hasRequiredAudio = requiredAudio.every((asset) => serviceWorker.includes(Buffer.from(asset)));
    hasEntry = serviceWorker.includes(Buffer.from(path.basename(entry)));
    if (hasRequiredAudio && hasEntry) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (!serviceWorker || !result || !hasRequiredAudio || !hasEntry) {
    throw new Error(`Service worker manifest is incomplete (audio=${hasRequiredAudio}, entry=${hasEntry})`);
  }
  await writeVerified(path.join(outputDir, "sw.js"), serviceWorker);
  if (result.warnings.length > 0) console.warn(result.warnings.join("\n"));
  console.log(`Verified ${copied} public assets, client entry, and ${result.count} precached files.`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
