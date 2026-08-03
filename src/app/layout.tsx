import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { APP_DESCRIPTOR } from "@/config/app";
import { ThemeScript } from "@/components/ThemeScript";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Deliberately static and client-neutral. The branded title is set by the
// layouts that already load OrgSettings (see (app)/layout.tsx and login/page).
// Doing the DB read here instead would drag `/_not-found` into a database
// query and break the build wherever DATABASE_URL is absent.
export const metadata: Metadata = {
  title: APP_DESCRIPTOR,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // suppressHydrationWarning: ThemeScript writes data-theme onto <html>
    // before React hydrates, so the client markup legitimately differs from
    // what the server sent.
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <ThemeScript />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
