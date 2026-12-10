import type { Metadata } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/noto-sans-thai/400.css";
import "@fontsource/noto-sans-thai/500.css";
import "@fontsource/noto-sans-thai/600.css";
import "@fontsource/noto-sans-thai/700.css";
import { Providers } from "@/components/layout/Providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Menage",
  description:
    "Mini ERP & Order Management สำหรับร้านค้าออนไลน์ งานสั่งทำ และร้านพรีออเดอร์",
};

// โหลดฟอนต์ Inter + Noto Sans Thai จากในเครื่องผ่าน @fontsource เพื่อให้เปิดเร็วและไม่พังเวลา build
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
