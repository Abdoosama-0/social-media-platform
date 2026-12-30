// The hosted frontend and API run on separate sites. Local HTTP uses Lax.
const secure = process.env.FRONTEND_URL?.startsWith("https://") ||
  process.env.VERCEL === "1";

module.exports = {
  httpOnly: true,
  secure,
  sameSite: secure ? "none" : "lax",
  path: "/",
};
