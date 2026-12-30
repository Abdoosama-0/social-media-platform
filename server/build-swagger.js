const assert = require("node:assert/strict");
const express = require("express");
const app = express();
app.use("/api-docs", require("./routes/swaggerRoutes"));

const server = app.listen(0, "127.0.0.1", async () => {
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    const html = await (await fetch(base + "/api-docs/")).text();
    const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)];
    assert(assets.length >= 4);
    for (const [, path] of assets) {
      assert(path.startsWith("/api-docs/"));
      const response = await fetch(base + path);
      assert.equal(response.status, 200, path);
      const type = path.endsWith(".js") ? "javascript" : path.endsWith(".css") ? "text/css" : "image/png";
      assert(response.headers.get("content-type").includes(type), path);
      assert((await response.arrayBuffer()).byteLength > 0);
    }
    const spec = await (await fetch(base + "/api-docs/openapi.json")).json();
    const count = Object.keys(spec.paths).length;
    assert(count > 0);
    assert.equal((await fetch(base + "/api-docs/missing.js")).status, 404);
    console.log("Verified", assets.length, "Swagger assets and", count, "API paths");
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
