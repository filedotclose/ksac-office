import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { getCookieFromRequestOrStore } from "@/lib/auth";
import User from "@/models/User";
import { generateAccessToken, generateRefreshToken } from "@/lib/jwt";
import { getClientIp, checkAuthRateLimit, setRateLimitHeaders } from "@/lib/rateLimit";
import { parseAndValidateBody, sanitizeEmail, sanitizeString } from "@/lib/sanitize";

export async function POST(req: Request) {
  let rateLimitResult = {
    allowed: true,
    remaining: 10,
    resetTime: Date.now() + 15 * 60 * 1000,
    retryAfterSeconds: 0,
  };

  try {
    const reqUrl = new URL(req.url);
    if (reqUrl.search && reqUrl.search !== "") {
      return NextResponse.json(
        { message: "Security Alert: URL query parameter tampering is prohibited on authentication endpoints." },
        { status: 400 }
      );
    }

    const clientIp = getClientIp(req);

    const bodyResult = await parseAndValidateBody<{
      email?: unknown;
      password?: unknown;
      deviceId?: unknown;
    }>(req);
    if (!bodyResult.ok) {
      return bodyResult.response;
    }

    const { email, password, deviceId: clientDeviceId } = bodyResult.data;

    const emailCheck = sanitizeEmail(email);
    if (!emailCheck.valid) {
      return NextResponse.json({ message: emailCheck.error }, { status: 400 });
    }
    const cleanEmail = emailCheck.email;

    const passwordCheck = sanitizeString(password, 128, "Password");
    if (!passwordCheck.valid || !passwordCheck.value) {
      return NextResponse.json({ message: "Password is required." }, { status: 400 });
    }
    const cleanPassword = passwordCheck.value;

    const rateLimitKey = `${clientIp}:${cleanEmail}`;
    rateLimitResult = await checkAuthRateLimit(rateLimitKey);

    if (!rateLimitResult.allowed) {
      const response = NextResponse.json(
        {
          message: `Too many login attempts. Please try again in ${rateLimitResult.retryAfterSeconds} seconds.`,
          retryAfter: rateLimitResult.retryAfterSeconds,
        },
        { status: 429 }
      );
      setRateLimitHeaders(response.headers, rateLimitResult);
      return response;
    }

    await connectDB();

    // Strict RBAC lookup of pre-seeded institutional @kiit.ac.in accounts (matching ksac-gatepass)
    const user = await User.findOne({ email: cleanEmail }).select("+passwordHash");

    if (!user || !user.passwordHash) {
      const response = NextResponse.json(
        { message: "Invalid credentials. Please verify your email and password." },
        { status: 401 }
      );
      setRateLimitHeaders(response.headers, rateLimitResult);
      return response;
    }

    const isMatch = await bcrypt.compare(cleanPassword, user.passwordHash).catch(() => false);
    if (!isMatch) {
      const response = NextResponse.json(
        { message: "Invalid credentials. Please verify your email and password." },
        { status: 401 }
      );
      setRateLimitHeaders(response.headers, rateLimitResult);
      return response;
    }

    const accessToken = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);

    user.refreshToken = refreshToken;
    await User.updateOne({ _id: user._id }, { $set: { refreshToken } });

    const existingDeviceCookie = await getCookieFromRequestOrStore("device_id", req);
    const sanitizedClientDevice =
      typeof clientDeviceId === "string" && /^[a-zA-Z0-9_-]{8,128}$/.test(clientDeviceId.trim())
        ? clientDeviceId.trim()
        : null;
    const deviceId = existingDeviceCookie || sanitizedClientDevice || crypto.randomUUID();

    const userObj = user.toObject ? user.toObject() : { ...user };
    delete userObj.passwordHash;
    delete userObj.refreshToken;

    const response = NextResponse.json(
      {
        message: "Login successful",
        user: {
          _id: String(userObj._id),
          name: String(userObj.name || ""),
          email: String(userObj.email || ""),
          rollNo: String(userObj.rollNo || ""),
          role: userObj.role,
          department: userObj.department,
          hostel: userObj.hostel || "KP-7A",
          isSocietyLead: Boolean(userObj.isSocietyLead),
          society: userObj.society,
          assignedSocieties: Array.isArray(userObj.assignedSocieties) ? userObj.assignedSocieties : [],
          position: userObj.position,
          allocatedRoom: userObj.allocatedRoom,
          societyPositions: Array.isArray(userObj.societyPositions) ? userObj.societyPositions : [],
          tokenVersion: typeof userObj.tokenVersion === "number" ? userObj.tokenVersion : 0,
        },
      },
      { status: 200 }
    );

    const proto =
      req.headers.get("x-forwarded-proto") ||
      (req.url.startsWith("https://") ? "https" : "http");
    const isHttps = proto === "https";
    const isProd = process.env.NODE_ENV === "production";
    const secureCookie = isHttps && isProd;
    const sameSitePolicy = secureCookie ? "strict" : "lax";

    response.cookies.set("accessToken", accessToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: sameSitePolicy,
      maxAge: 15 * 60,
      path: "/",
    });

    response.cookies.set("refreshToken", refreshToken, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: sameSitePolicy,
      maxAge: 7 * 24 * 60 * 60,
      path: "/",
    });

    response.cookies.set("device_id", deviceId, {
      httpOnly: true,
      secure: secureCookie,
      sameSite: sameSitePolicy,
      path: "/",
      maxAge: 365 * 24 * 60 * 60,
    });

    setRateLimitHeaders(response.headers, rateLimitResult);
    return response;
  } catch (error: any) {
    console.error("Login error:", error);

    const errorMessage = String(error?.message || "").toLowerCase();
    const errorName = String(error?.name || "");
    const errorCode = String(error?.code || "");

    const isDbError =
      errorName.includes("Mongo") ||
      errorName.includes("Mongoose") ||
      errorCode === "ECONNREFUSED" ||
      errorCode === "ENOTFOUND" ||
      errorCode === "ETIMEDOUT" ||
      errorCode === "ECONNRESET" ||
      errorMessage.includes("buffering timed out") ||
      errorMessage.includes("connection timed out") ||
      errorMessage.includes("connect econnrefused") ||
      errorMessage.includes("mongodb_uri is missing") ||
      errorMessage.includes("server selection") ||
      errorMessage.includes("topology was closed") ||
      errorMessage.includes("failed to connect to server") ||
      errorMessage.includes("cannot call user.");

    if (isDbError) {
      const response = NextResponse.json(
        {
          message:
            "Database connection unavailable. Please ensure MongoDB is running or check your connection string.",
        },
        { status: 503 }
      );
      setRateLimitHeaders(response.headers, rateLimitResult);
      return response;
    }

    const response = NextResponse.json(
      {
        message:
          process.env.NODE_ENV !== "production" && error?.message
            ? `Login error: ${error.message}`
            : "Internal server error. Please try again later.",
      },
      { status: 500 }
    );
    setRateLimitHeaders(response.headers, rateLimitResult);
    return response;
  }
}
