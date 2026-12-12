import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  const cafeName =
    process.env.NEXT_PUBLIC_CAFE_NAME?.trim() || "Kafe Kasir POS";

  return {
    name: cafeName,
    short_name: cafeName,
    description:
      "Aplikasi kasir kafe tablet Android dengan rekap shift, foto bukti QRIS, dan analisis penjualan.",
    start_url: "/pos/pin",
    display: "standalone",
    orientation: "any",
    background_color: "#F4EFE6",
    theme_color: "#2D211B",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-maskable.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
