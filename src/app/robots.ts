import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  // Let crawlers see the noindex on the sign-in page. Protected app routes
  // still use their existing authentication, not robots.txt, for access.
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard", "/admin/", "/auth/"] }, sitemap: "https://www.setutrack.com/sitemap.xml" };
}
