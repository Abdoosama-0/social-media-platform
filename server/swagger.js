const swaggerJsDoc = require("swagger-jsdoc");

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "Trendy Social Network API",
      version: "1.0.0",
      description: "API Documentation",
    },
    servers: [
      {
        url: process.env.API_URL || "/",
      },
    ],
    components: {
      securitySchemes: {
        cookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "access_token",
        },
      },
    },
  },

  apis: [
    // Explicit paths let the serverless bundler trace the source annotations.
    require.resolve("./docs/admin.swagger.js"),
    require.resolve("./docs/auth.swagger.js"),
    require.resolve("./docs/posts.swagger.js"),
    require.resolve("./docs/users.swagger.js"),
  ].map(file => file.replaceAll("\\", "/")),
};

const swaggerSpec = swaggerJsDoc(options);

module.exports = swaggerSpec;
