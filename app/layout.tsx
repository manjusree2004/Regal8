import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { InviteHandoff } from "@/components/invite-handoff";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "REGAL 8",
  description: "Studio operations for REGAL 8.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full`} suppressHydrationWarning>
      <body className="min-h-full antialiased" suppressHydrationWarning>
        <InviteHandoff />
        {children}
      </body>
    </html>
  );
}
