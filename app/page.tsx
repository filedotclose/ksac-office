import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { jwtVerify } from "jose";
import { DEFAULT_JWT_SECRET } from "@/lib/jwt";

export default async function HomePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("accessToken")?.value;
  const isProd = process.env.NODE_ENV === "production";
  const secret = process.env.JWT_SECRET || (!isProd ? DEFAULT_JWT_SECRET : undefined);


  if (token && secret) {
    try {
      await jwtVerify(token, new TextEncoder().encode(secret));
      redirect("/landing");
    } catch {
      // Invalid or expired token
    }
  }

  // First create a login like the ksac-gatepass we had, then have the landing page
  redirect("/login");
}
