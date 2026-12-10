"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Store } from "lucide-react";
import { MenageLogo } from "@/components/ui/MenageLogo";
import { registerShop } from "@/features/auth/api";
import { ApiError } from "@/lib/api-client";
import { useAuthStore } from "@/stores/use-auth-store";

export function RegisterShopForm() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);

  const [shopName, setShopName] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร");
      return;
    }

    setLoading(true);
    try {
      const res = await registerShop({
        shop_name: shopName.trim(),
        full_name: fullName.trim(),
        email: email.trim(),
        password,
      });
      setSession(res.access_token, res.user, res.tenant);
      router.replace("/");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 409
            ? "อีเมลหรือชื่อร้านนี้ถูกใช้งานแล้ว กรุณาลองใช้ข้อมูลอื่น"
            : err.message
        );
      } else {
        setError("ไม่สามารถสร้างร้านค้าได้ กรุณาลองใหม่อีกครั้ง");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md space-y-6">
      <div className="space-y-2 text-center">
        <div className="mx-auto flex justify-center">
          <MenageLogo variant="solid" className="h-11 w-11" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          เปิดร้านค้าใหม่บน Menage
        </h1>
        <p className="text-sm text-slate-500">
          สมัครเปิดร้าน ทดลองใช้ฟรี 14 วัน
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-md border border-slate-300/80 bg-white p-6 shadow-xs"
      >
        {error && (
          <div className="flex items-start gap-2.5 rounded border border-red-300 bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="shop_name"
            className="block text-sm font-medium text-slate-700"
          >
            ชื่อร้านค้า
          </label>
          <input
            id="shop_name"
            type="text"
            required
            minLength={2}
            value={shopName}
            onChange={(e) => setShopName(e.target.value)}
            placeholder="เช่น Kraf Screen Studio"
            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="full_name"
              className="block text-sm font-medium text-slate-700"
            >
              ชื่อเจ้าของร้าน
            </label>
            <input
              id="full_name"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="ชื่อ-นามสกุล"
              className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="email"
              className="block text-sm font-medium text-slate-700"
            >
              อีเมล
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@shop.com"
              className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="password"
            className="block text-sm font-medium text-slate-700"
          >
            รหัสผ่าน (อย่างน้อย 8 ตัวอักษร)
          </label>
          <input
            id="password"
            type="password"
            required
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="ตั้งรหัสผ่านอย่างน้อย 8 ตัวอักษร"
            className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600/20"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex w-full items-center justify-center gap-2 rounded bg-brand-600 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Store className="h-4 w-4" />
          )}
          <span>
            {loading ? "กำลังสร้างร้านค้า..." : "สร้างร้านค้าและเริ่มใช้งานฟรี"}
          </span>
        </button>
      </form>

      <p className="text-center text-sm text-slate-500">
        มีบัญชีอยู่แล้ว?{" "}
        <Link
          href="/login"
          className="font-semibold text-brand-600 hover:underline"
        >
          เข้าสู่ระบบ
        </Link>
      </p>
    </div>
  );
}
