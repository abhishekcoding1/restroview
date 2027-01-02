import "@/styles/base/fonts.css";
import "@/styles/base/globals.css";
import { rootMetadata } from "@/lib/seo/metadata";
import { SITE } from "@/lib/seo/site";

export const metadata = rootMetadata;
export const viewport = { width: "device-width", initialScale: 1, themeColor: SITE.themeColor };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={SITE.lang}>
      <head>
        <link rel="icon" href="/icons/favicon-32.png" sizes="32x32" type="image/png" />
        <link rel="icon" href="/icons/favicon-64.png" sizes="64x64" type="image/png" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <link rel="preload" as="image" href="/brand/logo-icon.png" />
        <link rel="preload" as="font" type="font/woff2" href="/fonts/yatra-one-latin-400.woff2" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
