const fs = require("node:fs");
const path = require("node:path");
const dist = require("swagger-ui-dist").getAbsoluteFSPath();
const spec = require("./swagger");

if (!Object.keys(spec.paths || {}).length) {
  throw new Error("No Swagger paths found. Check the docs directory.");
}

// Vercel serves public files directly instead of using Express static middleware.
const output = path.join(__dirname, "public", "api-docs");
fs.mkdirSync(output, { recursive: true });
const html = require("swagger-ui-express").generateHTML(spec);
fs.writeFileSync(path.join(output, "index.html"), html.replaceAll('"./', '"/api-docs/'));
for (const file of [
  "swagger-ui.css", "swagger-ui-bundle.js", "swagger-ui-standalone-preset.js",
  "favicon-16x16.png", "favicon-32x32.png",
]) {
  fs.copyFileSync(path.join(dist, file), path.join(output, file));
}

// Keep the spec with the UI so the deployed function doesn't need the source docs.
spec.servers = [{ url: "/" }];
fs.writeFileSync(path.join(output, "openapi.json"), JSON.stringify(spec));
fs.writeFileSync(path.join(output, "swagger-ui-init.js"), `
window.onload = function () {
  window.ui = SwaggerUIBundle({
    url: "/api-docs/openapi.json",
    dom_id: "#swagger-ui",
    withCredentials: true,
    presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
    layout: "StandaloneLayout",
  });
};
`);
