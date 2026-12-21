import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "calendar-mercury-lab/styles";
import { QueryProvider } from "@/providers/QueryProvider";
import { BottomNav } from "@/components/layout/BottomNav";
import { UserSetup } from "@/components/layout/UserSetup";
import { AuthBootstrap } from "@/components/layout/AuthBootstrap";
import { AnnouncementPopup } from "@/components/layout/AnnouncementPopup";

const pretendard = localFont({
  src: "../../node_modules/pretendard/dist/web/variable/woff2/PretendardVariable.woff2",
  variable: "--font-pretendard",
  display: "swap",
  weight: "45 920",
});

export const metadata: Metadata = {
  title: "Poo Diary",
  description: "나의 배변 활동을 기록하고 건강을 관리해요",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Poo Diary",
  },
};

export const viewport: Viewport = {
  themeColor: "#fdf6ee",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ko">
      <body className={`${pretendard.variable} font-pretendard pb-20`}>
        <QueryProvider>
          <AuthBootstrap />
          <UserSetup />
          <AnnouncementPopup />
          {children}
          <BottomNav />
        </QueryProvider>
      </body>
    </html>
  );
}
