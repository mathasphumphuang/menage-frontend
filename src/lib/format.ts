// จัดรูปแบบตัวเลขเป็นเงินบาท เช่น 1250 -> ฿1,250
export function formatTHB(amount: number): string {
  return new Intl.NumberFormat("th-TH", {
    style: "currency",
    currency: "THB",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
}

// แสดงวันที่แบบไทยอ่านง่าย เช่น 9 ธ.ค. 2569
export function formatThaiDate(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

// แสดงวันที่และเวลาแบบไทย เช่น 9 ธ.ค. 2569 14:30 น.
export function formatThaiDateTime(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "-";
  const dateStr = new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${dateStr} น.`;
}

// ดึงอักษรย่อ 2 ตัวจากชื่อคน เอาไว้โชว์ในวงกลม Avatar
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "MN";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// แปลงชื่อตำแหน่งภาษาอังกฤษเป็นภาษาไทยที่เจ้าของร้านเข้าใจทันที
export function formatRoleLabel(roleName?: string): string {
  switch (roleName) {
    case "Owner":
      return "เจ้าของร้าน";
    case "Admin":
      return "แอดมินร้าน";
    case "Sales":
      return "ฝ่ายขาย / ตอบแชต";
    case "Packer":
      return "ฝ่ายผลิต / แพ็กของ";
    default:
      return roleName || "พนักงาน";
  }
}

// แปลงชื่อแพ็กเกจให้อ่านง่ายเป็นภาษาไทย
export function formatPlanLabel(planTier?: string): string {
  switch (planTier) {
    case "starter":
      return "แพ็กเกจเริ่มต้น";
    case "growth":
      return "แพ็กเกจธุรกิจ";
    case "pro":
      return "แพ็กเกจโปร";
    default:
      return "แพ็กเกจเริ่มต้น";
  }
}
