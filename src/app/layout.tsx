import type { Metadata, Viewport } from "next";
import { getServerEnv } from "@/lib/env";
import "./globals.css";

const env = getServerEnv();

export const metadata: Metadata = {
  title: {
    default: "Eastern Palace Hotel | Bududa, Uganda",
    template: "%s | Eastern Palace Hotel",
  },
  description:
    "The digital home of Eastern Palace Hotel. Verified hotel information and guest enquiries will appear here as they are approved.",
  applicationName: "Eastern Palace Hotel",
  metadataBase: new URL(env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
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
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
