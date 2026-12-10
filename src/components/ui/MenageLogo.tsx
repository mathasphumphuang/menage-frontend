import React from "react";

interface MenageLogoProps {
  // solid = พื้นเขียวเข้มโลโก้ขาว (ใช้บนพื้นขาว เช่น หน้า Login / Favicon)
  // inverse = พื้นขาวโลโก้เขียวเข้ม (ใช้บนแถบ TopNavbar สี Forest Teal เข้ม)
  variant?: "solid" | "inverse";
  className?: string;
}

// โลโก้ประจำระบบ Menage (Draft 2: ตัว M ทรงเรขาคณิตผสานปลายใบเสร็จหยักสไตล์ POS)
export function MenageLogo({
  variant = "solid",
  className = "h-8 w-8",
}: MenageLogoProps) {
  const bgFill = variant === "inverse" ? "#FFFFFF" : "#115E59";
  const mFill = variant === "inverse" ? "#115E59" : "#FFFFFF";
  const receiptFill = "#14B8A6";

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* กรอบเหลี่ยมมุมคมแบบทางการ */}
      <rect width="40" height="40" rx="6" fill={bgFill} />

      {/* ตัว M หลักพร้อมแนวเฉียงสื่อถึงเครื่องหมายถูก / ความแม่นยำ */}
      <path
        d="M8 31V9H12.8L20 17.4L27.2 9H32V12.2L20 24.8L13.2 17.6V31H8Z"
        fill={mFill}
      />

      {/* ขาขวาเป็นทรงสลิปใบเสร็จหยักสีเขียวมิ้นต์ */}
      <path
        d="M32 15.8V31L30.4 29.4L28.8 31L27.2 29.4L25.6 31L24 29.4L22.4 31V25.9L32 15.8Z"
        fill={receiptFill}
      />
    </svg>
  );
}
