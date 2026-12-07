import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { InviteHandoff } from "@/components/invite-handoff";
import { StudioAtmosphere } from "@/components/studio-atmosphere";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "REGAL 8",
  description: "Studio operations for REGAL 8.",
  applicationName: "REGAL 8",
  appleWebApp: {
    capable: true,
    title: "REGAL 8",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f7f4ee",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full antialiased" suppressHydrationWarning>
        <StudioAtmosphere />
        <InviteHandoff />
        {children}
      </body>
    </html>
  );
}
