import jwt from "jsonwebtoken";

export const DEFAULT_JWT_SECRET = "ksac_office_default_development_jwt_secret_min_32_bytes";

let hasWarnedJwtSecret = false;

export function getJwtSecrets() {
  const isProd = process.env.NODE_ENV === "production";
  const accessSecret = process.env.JWT_SECRET || (!isProd ? DEFAULT_JWT_SECRET : undefined);
  const refreshSecret = process.env.REFRESH_SECRET || (!isProd ? DEFAULT_JWT_SECRET : undefined);

  if (!accessSecret) {
    throw new Error("Security Misconfiguration: JWT_SECRET environment variable is missing.");
  }
  if (!refreshSecret) {
    throw new Error("Security Misconfiguration: REFRESH_SECRET environment variable is missing.");
  }

  if ((!process.env.JWT_SECRET || !process.env.REFRESH_SECRET) && !hasWarnedJwtSecret) {
    console.warn(
      "⚠️ [SECURITY WARNING] JWT_SECRET or REFRESH_SECRET not set in environment. Using local development fallback."
    );
    hasWarnedJwtSecret = true;
  }

  return { accessSecret, refreshSecret };
}

export function generateAccessToken(user: any) {
  const { accessSecret } = getJwtSecrets();
  const tokenVersion = typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
  const userId = user._id ? String(user._id) : String(user.id || "");
  return jwt.sign(
    { id: userId, role: user.role, tokenVersion },
    accessSecret,
    { expiresIn: "15m" }
  );
}

export function generateRefreshToken(user: any) {
  const { refreshSecret } = getJwtSecrets();
  const tokenVersion = typeof user.tokenVersion === "number" ? user.tokenVersion : 0;
  const userId = user._id ? String(user._id) : String(user.id || "");
  return jwt.sign(
    { id: userId, tokenVersion },
    refreshSecret,
    { expiresIn: "7d" }
  );
}

export function verifyAccessToken(token: string) {
  const { accessSecret } = getJwtSecrets();
  return jwt.verify(token, accessSecret);
}

