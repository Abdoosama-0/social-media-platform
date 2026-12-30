const router = require("express").Router();
const spec = require("../swagger");

// Explicit dependencies keep these files in the serverless function bundle.
const assets = {
  "swagger-ui.css": require.resolve("swagger-ui-dist/swagger-ui.css"),
  "swagger-ui-bundle.js": require.resolve("swagger-ui-dist/swagger-ui-bundle.js"),
  "swagger-ui-standalone-preset.js": require.resolve("swagger-ui-dist/swagger-ui-standalone-preset.js"),
  "favicon-16x16.png": require.resolve("swagger-ui-dist/favicon-16x16.png"),
  "favicon-32x32.png": require.resolve("swagger-ui-dist/favicon-32x32.png"),
};

for (const [name, file] of Object.entries(assets)) {
  router.get("/" + name, (req, res) => res.sendFile(file));
}

router.get("/openapi.json", (req, res) => res.json(spec));
router.get("/swagger-ui-init.js", (req, res) => {
  res.type("js").send(`
    window.ui = SwaggerUIBundle({
      url: "/api-docs/openapi.json",
      dom_id: "#swagger-ui",
      withCredentials: true,
      presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
      layout: "StandaloneLayout"
    });
  `);
});

const html = require("swagger-ui-express").generateHTML(spec)
  .replaceAll('"./', '"/api-docs/');
router.get(["/", "/index.html"], (req, res) => res.send(html));

module.exports = router;
