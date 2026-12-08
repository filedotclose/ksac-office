import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { connectDB } from "@/lib/db";
import { getCookieFromRequestOrStore } from "@/lib/auth";
import User from "@/models/User";
import { generateAccessToken, getJwtSecrets } from "@/lib/jwt";
import { getClientIp, checkGeneralRateLimit, setRateLimitHeaders } from "@/lib/rateLimit";

export async function POST(req: Request) {
  try {
    const clientIp = getClientIp(req);
    const rateLimitResult = await checkGeneralRateLimit(clientIp);
    if (!rateLimitResult.allowed) {
      const response = NextResponse.json(
        { message: `Too many requests. Please try again in ${rateLimitResult.retryAfterSeconds} seconds.` },
        { status: 429 }
      );
      setRateLimitHeaders(response.headers, rateLimitResult);
      return response;
    }

    const { refreshSecret } = getJwtSecrets();
    const refreshToken = await getCookieFromRequestOrStore("refreshToken", req);

    if (!refreshToken) {
      return NextResponse.json({ message: "No refresh token provided" }, { status: 401 });
    }

    await connectDB();

    let decoded: any;
    try {
      decoded = jwt.verify(refreshToken, refreshSecret);
    } catch {
      return NextResponse.json({ message: "Invalid or expired refresh token" }, { status: 403 });
    }

    const user = await User.findById(decoded.id);
    const dbTokenVersion = typeof user?.tokenVersion === "number" ? user.tokenVersion : 0;
    const jwtTokenVersion = typeof decoded?.tokenVersion === "number" ? decoded.tokenVersion : 0;

    if (!user || user.refreshToken !== refreshToken || jwtTokenVersion !== dbTokenVersion) {
      return NextResponse.json({ message: "Unauthorized refresh token" }, { status: 403 });
    }

    const accessToken = generateAccessToken(user);

    const proto =
      req.headers.get("x-forwarded-proto") ||
      (req.url.startsWith("https://") ? "https" : "http");
    const isHttps = proto === "https";
    const isProd = process.env.NODE_ENV === "production";
    const secureCookie = isHttps && isProd;
    const sameSitePolicy = secureCookie ? "strict" : "lax";

    const response = NextResponse.json({ message: "Token refreshed successfully" }, { status: 200 });
    setRateLimitHeaders(response.headers, rateLimitResult);

    response.cookies.set("accessToken", accessToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: sameSitePolicy,
      path: "/",
      maxAge: 15 * 60,
    });

    return response;
  } catch (error) {
    console.error("Token refresh error:", error);
    return NextResponse.json({ message: "Server error during token refresh" }, { status: 500 });
  }
}
