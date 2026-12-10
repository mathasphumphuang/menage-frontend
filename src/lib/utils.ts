import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// รวม class ของ Tailwind ให้ไม่ตีกันเวลาส่ง className เสริมเข้า Component
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
