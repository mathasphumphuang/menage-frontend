"use client";

import { useEffect, useRef, useState } from "react";
import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface DatePickerInputProps {
  id?: string;
  value: string; // รูปแบบมาตรฐาน YYYY-MM-DD หรือ ""
  onChange: (isoDate: string) => void;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

const THAI_WEEKDAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

// แปลง YYYY-MM-DD -> dd/mm/yyyy สำหรับแสดงในช่องกรอก
function isoToDisplay(iso: string): string {
  if (!iso) return "";
  const parts = iso.split("-");
  if (parts.length !== 3) return "";
  const [y, m, d] = parts;
  if (!y || !m || !d) return "";
  return `${d.padStart(2, "0")}/${m.padStart(2, "0")}/${y}`;
}

// แปลง dd/mm/yyyy -> YYYY-MM-DD พร้อมเช็กว่าเป็นวันที่ที่มีจริงในปฏิทิน
function displayToIso(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const match = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dateToIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function parseIsoDate(iso: string): Date | null {
  if (!iso) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

// ช่องเลือกวันที่รูปแบบ dd/mm/yyyy พร้อมปฏิทินเลือกวัน (แก้ปัญหาเบราว์เซอร์แสดง mm/dd/yyyy)
export function DatePickerInput({
  id,
  value,
  onChange,
  placeholder = "dd/mm/yyyy",
  className,
  ariaLabel,
}: DatePickerInputProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [textValue, setTextValue] = useState(() => isoToDisplay(value));

  const parsedSelected = parseIsoDate(value);
  const today = new Date();
  const todayIso = dateToIso(today);

  const [viewYear, setViewYear] = useState(
    () => parsedSelected?.getFullYear() ?? today.getFullYear()
  );
  const [viewMonth, setViewMonth] = useState(
    () => parsedSelected?.getMonth() ?? today.getMonth()
  );

  // อัปเดตข้อความในช่องกรอกเมื่อค่าจากภายนอกเปลี่ยน (เช่น กดปุ่มช่วงเวลาด่วน)
  useEffect(() => {
    setTextValue(isoToDisplay(value));
    const parsed = parseIsoDate(value);
    if (parsed) {
      setViewYear(parsed.getFullYear());
      setViewMonth(parsed.getMonth());
    }
  }, [value]);

  // ปิดปฏิทินเมื่อคลิกนอกพื้นที่
  useEffect(() => {
    function handleOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  function handleInputChange(raw: string) {
    // อนุญาตเฉพาะตัวเลขและเครื่องหมาย /
    const cleaned = raw.replace(/[^\d/]/g, "").slice(0, 10);
    setTextValue(cleaned);

    if (cleaned === "") {
      onChange("");
      return;
    }
    const iso = displayToIso(cleaned);
    if (iso) {
      onChange(iso);
    }
  }

  function handleInputBlur() {
    if (!textValue.trim()) {
      onChange("");
      return;
    }
    const iso = displayToIso(textValue);
    if (iso !== null) {
      onChange(iso);
      setTextValue(isoToDisplay(iso));
    } else {
      // ถ้าพิมพ์ไม่ครบหรือวันที่ผิด ให้คืนค่าเดิมที่ถูกต้อง
      setTextValue(isoToDisplay(value));
    }
  }

  function goPrevMonth() {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  }

  function selectDate(iso: string) {
    onChange(iso);
    setTextValue(isoToDisplay(iso));
    setOpen(false);
  }

  // สร้างตารางวันของเดือนที่เปิดดูอยู่
  const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div ref={containerRef} className={cn("relative inline-block", className)}>
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={textValue}
          onChange={(e) => handleInputChange(e.target.value)}
          onBlur={handleInputBlur}
          onFocus={() => setOpen(true)}
          placeholder={placeholder}
          aria-label={ariaLabel}
          autoComplete="off"
          className="tabular-nums w-[114px] rounded border border-slate-200 bg-slate-50 py-1 pl-2 pr-7 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:bg-white focus:outline-none"
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => setOpen((prev) => !prev)}
          aria-label="เปิดปฏิทินเลือกวันที่"
          className="absolute right-1.5 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
        >
          <Calendar className="h-3.5 w-3.5" />
        </button>
      </div>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-64 rounded-md border border-slate-300 bg-white p-3 text-slate-900 shadow-lg">
          {/* หัวปฏิทินเลือกเดือน/ปี */}
          <div className="mb-2.5 flex items-center justify-between">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="เดือนก่อนหน้า"
              className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="tabular-nums text-xs font-bold text-slate-900">
              {THAI_MONTHS[viewMonth]} {viewYear}
            </div>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="เดือนถัดไป"
              className="rounded p-1 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* แถวชื่อวัน */}
          <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold text-slate-500">
            {THAI_WEEKDAYS.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>

          {/* ตารางวันที่ */}
          <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
            {cells.map((day, idx) => {
              if (day === null) {
                return <div key={`empty-${idx}`} className="h-7" />;
              }
              const cellIso = `${viewYear}-${String(viewMonth + 1).padStart(
                2,
                "0"
              )}-${String(day).padStart(2, "0")}`;
              const isSelected = cellIso === value;
              const isToday = cellIso === todayIso;

              return (
                <button
                  key={cellIso}
                  type="button"
                  onClick={() => selectDate(cellIso)}
                  className={cn(
                    "tabular-nums flex h-7 w-full items-center justify-center rounded text-xs transition-colors",
                    isSelected
                      ? "bg-brand-600 font-bold text-white"
                      : isToday
                        ? "border border-brand-600/50 bg-brand-50 font-semibold text-brand-700 hover:bg-brand-100"
                        : "font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                  )}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* ปุ่มลัดด้านล่างปฏิทิน */}
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-200 pt-2 text-xs">
            <button
              type="button"
              onClick={() => selectDate("")}
              className="font-medium text-slate-500 hover:text-slate-800"
            >
              ล้างค่า
            </button>
            <button
              type="button"
              onClick={() => selectDate(todayIso)}
              className="font-semibold text-brand-700 hover:underline"
            >
              วันนี้ ({isoToDisplay(todayIso)})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
