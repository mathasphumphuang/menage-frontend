"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// ครอบทั้งแอปด้วย TanStack Query เพื่อจัดการ cache และโหลดข้อมูลจาก API ให้ลื่น
export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000, // เก็บข้อมูลเดิมไว้ 30 วิ ก่อนรีเฟรชใหม่
            retry: 1,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
