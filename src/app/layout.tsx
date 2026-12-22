import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, DM_Sans } from "next/font/google";
import { getServerEnv } from "@/lib/env";
import "./globals.css";

const displayFont = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-display",
  display: "swap",
});

const bodyFont = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const env = getServerEnv();

export const metadata: Metadata = {
  title: {
    default: "Eastern Palace Hotel | Bududa, Uganda",
    template: "%s | Eastern Palace Hotel",
  },
  description:
    "The digital home of Eastern Palace Hotel. Verified hotel information and guest enquiries will appear here as they are approved.",
  applicationName: "Eastern Palace Hotel",
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
  openGraph: {
    type: "website",
    siteName: "Eastern Palace Hotel",
    title: "Eastern Palace Hotel | Bududa, Uganda",
    description:
      "The digital home of Eastern Palace Hotel. Verified hotel information will appear here as it is approved.",
    locale: "en_UG",
  },
  twitter: {
    card: "summary",
    title: "Eastern Palace Hotel | Bududa, Uganda",
    description:
      "The digital home of Eastern Palace Hotel. Verified hotel information will appear here as it is approved.",
  },
  ...(env.NEXT_PUBLIC_SITE_URL
    ? { metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL) }
    : {}),
};

export const viewport: Viewport = {
  themeColor: "#101416",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body>{children}</body>
    </html>
  );
}
