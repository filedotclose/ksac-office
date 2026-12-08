import type { Metadata, Viewport } from "next";
import "./globals.css";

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
    { media: "(prefers-color-scheme: light)", color: "#047857" },
    { media: "(prefers-color-scheme: dark)", color: "#022c22" },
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
    <html lang="en">
      <body className="min-h-screen overscroll-none touch-manipulation">
        {children}
      </body>
    </html>
  );
}
