import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import "./globals.css";
import "./theme.css";
import { Navbar } from "@/components/layout/Navbar";
import { PageLoadingBar } from "@/components/layout/PageLoadingBar";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { CookieNotice } from "@/components/layout/CookieNotice";
import { InviteClaim } from "@/components/layout/InviteClaim";
import { MaintenanceBanner } from "@/components/layout/MaintenanceBanner";
import { ReturnTracker } from "@/components/layout/ReturnTracker";
import { SiteAnalytics } from "@/components/layout/SiteAnalytics";
import { SiteChrome } from "@/components/layout/SiteChrome";
import FloatingAITutor from "@/components/ai/FloatingAITutor";
import { PremiumHost } from "@/components/premium/PremiumHost";
import { JsonLd } from "@/components/seo/JsonLd";
import { site } from "@/lib/site";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Printed-paper serif for exam and practice question stems.
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `${site.name} — ${site.tagline}`,
    template: `%s · ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  // Each page's own address, so copies reached through other links or
  // tracking parameters are counted as one page.
  alternates: { canonical: "./" },
  // Let search engines and assistants show full snippets and large previews.
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-snippet": -1, "max-image-preview": "large", "max-video-preview": -1 },
  },
  // Proves ownership to Google Search Console and Bing Webmaster Tools.
  // Paste the codes they give you into these environment variables.
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION && { google: process.env.GOOGLE_SITE_VERIFICATION }),
    ...(process.env.BING_SITE_VERIFICATION && { other: { "msvalidate.01": process.env.BING_SITE_VERIFICATION } }),
  },
  category: "education",
  keywords: [
    "quantum computing",
    "learn quantum computing",
    "quantum circuit simulator",
    "Qiskit",
    "PennyLane",
    "Cirq",
    "AI tutor",
    "qubits",
    "quantum algorithms",
    "quantum computing course",
    "quantum circuit simulator online",
    "Bloch sphere",
    "quantum computing for beginners",
  ],
  openGraph: {
    type: "website",
    siteName: site.name,
    title: `${site.name} — ${site.tagline}`,
    description: site.description,
    url: "/",
    locale: "en_IN",
  },
  // The preview image comes from app/opengraph-image.tsx.
  twitter: {
    card: "summary_large_image",
    title: `${site.name} — ${site.tagline}`,
    description: site.description,
  },
  icons: {
    icon: "/favicon.ico",
    apple: "/images/quantumlearn-logo.png",
  },
};

export const viewport: Viewport = {
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#05070d" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        id="top"
        className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} antialiased`}
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-slate-950"
        >
          Skip to content
        </a>

        {/* Tells search engines the YouTube channel belongs to this site. */}
        <JsonLd
          data={{
            "@graph": [
              {
                "@type": ["Organization", "EducationalOrganization"],
                "@id": `${site.url}/#organization`,
                name: site.name,
                alternateName: site.shortName,
                url: site.url,
                logo: `${site.url}/images/quantumlearn-logo.png`,
                description: site.description,
                sameAs: [site.youtubeChannel],
                contactPoint: { "@type": "ContactPoint", contactType: "customer support", url: `${site.url}/contact`, availableLanguage: "English" },
              },
              {
                "@type": "WebSite",
                "@id": `${site.url}/#website`,
                name: site.name,
                alternateName: site.shortName,
                url: site.url,
                description: site.description,
                inLanguage: "en",
                publisher: { "@id": `${site.url}/#organization` },
              },
            ],
          }}
        />

        <PageLoadingBar />

        <SiteChrome>
          <MaintenanceBanner />
          <Navbar />
        </SiteChrome>

        <div id="main-content">{children}</div>

        <SiteChrome>
          <CommandPalette />
        </SiteChrome>
        <CookieNotice />
        <SiteChrome>
          <FloatingAITutor />
          <PremiumHost />
        </SiteChrome>
        <InviteClaim />
        <ReturnTracker />
        <SiteAnalytics />
      </body>
    </html>
  );
}
