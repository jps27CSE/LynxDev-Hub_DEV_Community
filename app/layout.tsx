import type { Metadata } from "next";
import { Geist, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import Provider from "@/app/provider";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { SiteNoticeBanner } from "@/components/SiteNoticeBanner";
import { getActiveSiteNotice } from "@/lib/site-notice";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://lynxdev.io"),
  title: {
    default: "LynxDEV",
    template: "%s | LynxDEV",
  },
  description:
    "Free developer community — courses, interview prep, DSA problems, and AI mentorship for web developers.",
  icons: {
    icon: "/logo.png",
  },
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "LynxDEV",
    title: "LynxDEV",
    description:
      "Free developer community — courses, interview prep, DSA problems, and AI mentorship for web developers.",
  },
  twitter: {
    card: "summary_large_image",
    title: "LynxDEV",
    description:
      "Free developer community — courses, interview prep, DSA problems, and AI mentorship for web developers.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const notice = await getActiveSiteNotice();
  const isVercel = process.env.VERCEL === "1";

  return (
    <html lang="en" suppressHydrationWarning className="dark">
      <body
        suppressHydrationWarning
        className={`${geistSans.variable} ${jetbrainsMono.variable} ${spaceGrotesk.variable} antialiased overflow-x-hidden`}
      >
        {/* The app is designed dark-only: its surfaces are hardcoded dark
            (#05060a, #07090e, #0e1015). Letting next-themes switch to `.light`
            for system-light visitors inverted the text tokens while keeping
            the dark surfaces, producing unreadable contrast. */}
        <Provider
          attribute="class"
          defaultTheme="dark"
          forcedTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          {children}
        </Provider>
        <SiteNoticeBanner notice={notice} />
        {/* @vercel/analytics and @vercel/speed-insights inject /_vercel/*
            scripts in production mode even under `next start`, where those
            routes do not exist and 404. Only mount them on actual Vercel
            deployments, which set VERCEL=1. */}
        {isVercel && (
          <>
            <Analytics />
            <SpeedInsights />
          </>
        )}
      </body>
    </html>
  );
}
