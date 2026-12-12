import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Plus_Jakarta_Sans,
  IBM_Plex_Mono,
} from "next/font/google";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-bricolage",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const ibmMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-ibm-mono",
  display: "swap",
});

const cafeName = process.env.NEXT_PUBLIC_CAFE_NAME?.trim() || "Kafe Kasir POS";

export const metadata: Metadata = {
  title: {
    default: cafeName,
    template: `%s | ${cafeName}`,
  },
  description:
    "Sistem kasir digital kafe untuk tablet kasir, pencatatan shift, bukti QRIS, dan analisis penjualan pemilik.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: cafeName,
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#2D211B",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${bricolage.variable} ${jakarta.variable} ${ibmMono.variable}`}
    >
      <body className="bg-canvas text-text-primary font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
