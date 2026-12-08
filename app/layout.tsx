import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

const instrumentSans = localFont({
  src: "./fonts/instrument-sans.ttf",
  weight: "400 700",
  variable: "--instrument-sans",
  display: "swap",
});

const geistMono = localFont({
  src: "./fonts/geist-mono.woff2",
  weight: "100 900",
  variable: "--geist-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KSAC Office & Proposals | KIIT Student Activity Centre",
  description:
    "Official institutional platform of the Office of the Dean, Student Affairs (KSAC), KIIT Deemed to be University. Society event proposal drafting, budgeting, notesheets, and department requisition management.",
  applicationName: "KSAC Office",
  icons: {
    icon: "/logos/ksac-clean.png",
    apple: "/logos/ksac-clean.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#073829" },
    { media: "(prefers-color-scheme: dark)", color: "#073829" },
  ],
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  userScalable: true,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${instrumentSans.variable} ${geistMono.variable}`}>
      <body className="min-h-screen touch-manipulation">
        {children}
      </body>
    </html>
  );
}
