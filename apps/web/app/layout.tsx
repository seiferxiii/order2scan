import { ViewTransitions } from "next-view-transitions";
import localFont from "next/font/local";

import { ConvexClientProvider } from "@/core/providers/convex-provider";
import UiProviders from "@repo/ui/ui-providers";
import "@repo/ui/globals.css";

import type { Metadata } from "next";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://scan2order.net"),
  title: "Scan2Order",
  description: "QR ordering, kitchen display, and cashier settlement for restaurants.",
  keywords: ["restaurant QR ordering", "kitchen display", "cashier", "Convex"],
  openGraph: {
    siteName: "Scan2Order",
    title: "Scan2Order",
    description: "QR ordering, kitchen display, and cashier settlement for restaurants.",
    images: "/banner.png",
    type: "website",
  },
  twitter: {
    title: "Scan2Order",
    description: "QR ordering, kitchen display, and cashier settlement for restaurants.",
    images: "/banner.png",
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ViewTransitions>
      <html lang="en" className={`scroll-smooth ${geistSans.variable} ${geistMono.variable}`}>
        <body>
          <ConvexClientProvider>
            <UiProviders>{children}</UiProviders>
          </ConvexClientProvider>
        </body>
      </html>
    </ViewTransitions>
  );
}
