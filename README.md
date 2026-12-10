# Menage Frontend (Next.js + Tailwind CSS)

หน้าบ้าน (Web Application) สำหรับระบบจัดการร้านค้าและออเดอร์ **Menage** (สไตล์ Deep Plum POS)

## เทคโนโลยีหลัก
- **Next.js 15 (App Router)** + **TypeScript**
- **Tailwind CSS** + **Lucide Icons** (`lucide-react` ไม่มี Emoji)
- **Inter + Noto Sans Thai** (`next/font/google`)
- **TanStack Query** + **Zustand**

## วิธีรันในเครื่อง

1. ตรวจสอบไฟล์ `.env.local` ให้ชี้ไปที่ Go Backend:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:8081/api/v1
   ```
2. ติดตั้งแพ็กเกจ (ทำครั้งแรกครั้งเดียว):
   ```bash
   npm install
   ```
3. รันหน้าเว็บ:
   ```bash
   npm run dev
   ```
4. เปิดเบราว์เซอร์ที่ `http://localhost:3000`
