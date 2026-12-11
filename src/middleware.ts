import { NextRequest, NextResponse } from "next/server";
import { TRACK_LANGUAGE_COOKIE, TRACK_LANGUAGE_HEADER, trackLanguage, trackMarketingLanguage } from "./lib/trackMarketingLanguage";

export function middleware(request: NextRequest) {
  // This negotiation applies only to the public marketing homepage.
  const cookie = request.cookies.get(TRACK_LANGUAGE_COOKIE)?.value;
  const selection = trackLanguage(request.nextUrl.searchParams.get("lang"));
  const locale = trackMarketingLanguage({
    selected: selection, saved: cookie, country: request.headers.get("x-vercel-ip-country"),
    acceptLanguage: request.headers.get("accept-language"),
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(TRACK_LANGUAGE_HEADER, locale);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Cache-Control", "private, no-store");
  if (selection && cookie !== selection) response.cookies.set(TRACK_LANGUAGE_COOKIE, selection, {
    httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", maxAge: 365 * 24 * 60 * 60, path: "/",
  });
  return response;
}

export const config = { matcher: ["/"] };
