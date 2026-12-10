import "./globals.css";

import ThemeProvider from "../components/theme/ThemeProvider";

export const metadata = {
  title: "SETU TRACK",
  description:
    "SETU TRACK by SETU GROUP — connect grow track — workforce time tracking, payroll operations, analytics, and export control.",
  manifest: "/site.webmanifest?v=3",
  applicationName: "SETU Track",
  icons: {
    icon: [
      { url: "/favicon.ico?v=3" },
      { url: "/favicon-16x16.png?v=3", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png?v=3", sizes: "32x32", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png?v=3",
  },
  openGraph: {
    title: "SETU TRACK",
    description:
      "Finance-ready timesheets, payroll runs, exports, and contractor operations in one command workspace.",
    images: ["/marketing/track-social-v3.jpg"],
  },
  twitter: {
    card: "summary_large_image",
    title: "SETU TRACK",
    description:
      "Finance-ready timesheets, payroll runs, exports, and contractor operations in one command workspace.",
    images: ["/marketing/track-social-v3.jpg"],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-theme="light" data-accent="track" data-density="comfortable" data-radius="lg">
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
