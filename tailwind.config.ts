import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        // ใช้ฟอนต์มาตรฐานงานจริง: Inter (ตัวเลข/อังกฤษ) + Noto Sans Thai (ภาษาไทย)
        sans: ['"Inter"', '"Noto Sans Thai"', "sans-serif"],
      },
      colors: {
        // ชุดสี Sidebar ประจำแบรนด์ Menage (Soft Sage POS)
        sidebar: {
          main: "#ECF5F0",      // พื้นหลัง Sidebar หลัก (เขียวพาสเทลอ่อนสบายตา)
          sub: "#DCECE3",       // พื้นหลังแถวเมนูย่อย (เข้มกว่าเล็กน้อยแยกชั้นชัด)
          hover: "#DFF0E7",     // สีตอนชี้เมาส์เมนูหลัก
          active: "#CBE3D5",    // สีตอนเลือกเมนูหลัก (เต็มแกน X)
          subHover: "#CFE5D9",  // สีตอนชี้เมาส์เมนูย่อย
          subActive: "#C2DFCF", // สีตอนเลือกเมนูย่อย
          border: "#D3E6DC",    // เส้นแบ่งบางๆ โทนเขียวอ่อน
        },
        // สีหลักปุ่ม CTA และจุดเน้น (Forest Teal)
        brand: {
          50: "#F0FDFA",
          100: "#CCFBF1",
          400: "#2DD4BF",
          500: "#14B8A6",
          600: "#0F766E", // ปุ่มหลัก (CTA) และแถบเน้นด้านซ้าย
          700: "#115E59", // สีปุ่มตอน hover
        },
      },
    },
  },
  plugins: [],
};

export default config;
