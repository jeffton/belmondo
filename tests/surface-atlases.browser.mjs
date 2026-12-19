import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch();
  const page = await browser.newPage();
  const url = new URL("/__atlases__", server.resolvedUrls.local[0]).href;
  await page.route(url, (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.goto(url);
  const receipts = await page.evaluate(async () => {
    const { circuitTextures } = await import("/src/materials.ts");
    const { TRACKS, isCoastLayout } = await import("/src/track.ts");
    const result = {};
    for (const { name, layoutId } of TRACKS) {
      const pairs = [0, 1].map(() =>
        circuitTextures(name, "#d6a757", isCoastLayout(layoutId)),
      );
      for (const surface of ["concrete", "facade", "paint", "edge"]) {
        const [first, second] = pairs.map((textures) => textures[surface]);
        const { width, height } = first.image;
        const toPixels = ({ image }) =>
          image.getContext("2d").getImageData(0, 0, width, height).data;
        const a = toPixels(first);
        const b = toPixels(second);
        const key = name + "/" + surface;
        if (!a.every((byte, i) => byte === b[i]))
          throw Error(key + " changes when the scene rebuilds");
        if (a.some((byte, i) => i % 4 === 3 && byte !== 255))
          throw Error(key + " has unpainted or translucent pixels");
        const digest = new Uint8Array(
          await crypto.subtle.digest("SHA-256", a),
        ).toHex();
        (result[surface] ??= []).push({ width, height, digest });
      }
      for (const textures of pairs)
        for (const texture of Object.values(textures)) texture.dispose();
    }
    return result;
  });
  for (const [family, entries] of Object.entries(receipts)) {
    assert.equal(entries.length, 8, family);
    assert.equal(new Set(entries.map(({ digest }) => digest)).size, 8, family);
    const height = family === "concrete" || family === "facade" ? 256 : 128;
    assert(
      entries.every((entry) => entry.width === 128 && entry.height === height),
    );
  }
  console.log(
    "PASS: 32 unique, opaque, deterministic circuit maps at the original upload sizes",
  );
} finally {
  await browser?.close();
  await server.close();
}
