"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Loader2,
  Shield,
  SlidersHorizontal,
  UserPlus,
  Users,
} from "lucide-react";
import type { User } from "@/features/auth/types";
import { PermissionGate } from "@/features/auth/components/PermissionGate";
import { listRoles, listTeamUsers } from "@/features/settings/api";
import { EditTeamUserModal } from "@/features/settings/components/EditTeamUserModal";
import { InviteUserModal } from "@/features/settings/components/InviteUserModal";
import {
  formatPlanLabel,
  formatRoleLabel,
  formatThaiDate,
  getInitials,
} from "@/lib/format";
import { useAuthStore } from "@/stores/use-auth-store";

export default function TeamSettingsPage() {
  const queryClient = useQueryClient();
  const tenant = useAuthStore((s) => s.tenant);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<User | null>(null);

  const usersQuery = useQuery({
    queryKey: ["team", "users"],
    queryFn: listTeamUsers,
  });

  const rolesQuery = useQuery({
    queryKey: ["team", "roles"],
    queryFn: listRoles,
  });

  const users = usersQuery.data ?? [];
  const roles = rolesQuery.data ?? [];
  const activeUsersCount = users.filter((u) => u.is_active).length;
  const maxUsers = tenant?.max_users ?? 2;
  const quotaPct = Math.min(100, Math.round((activeUsersCount / maxUsers) * 100));
  const isQuotaFull = activeUsersCount >= maxUsers;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* หัวหน้าจอ + ปุ่มเพิ่มพนักงาน (ซ่อนอัตโนมัติถ้าไม่มีสิทธิ์ team.manage) */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            พนักงานและสิทธิ์
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            จัดการบัญชีพนักงานและสิทธิ์การใช้งานในร้าน
          </p>
        </div>

        <PermissionGate permission="team.manage">
          <button
            type="button"
            disabled={isQuotaFull}
            onClick={() => setInviteOpen(true)}
            className="inline-flex items-center gap-2 rounded bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            <span>
              {isQuotaFull ? "โควต้าพนักงานเต็มแล้ว" : "เพิ่มพนักงานใหม่"}
            </span>
          </button>
        </PermissionGate>
      </div>

      {/* โควต้าแพ็กเกจ + รายการตำแหน่ง RBAC */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="space-y-3 rounded-md border border-slate-300/80 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Users className="h-4 w-4 text-brand-600" />
              โควต้าพนักงาน ({formatPlanLabel(tenant?.plan_tier)})
            </span>
            <span className="tabular-nums text-sm font-bold text-brand-600">
              {activeUsersCount} / {maxUsers} คน
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-sm bg-slate-200">
            <div
              className="h-full bg-brand-600 transition-all"
              style={{ width: `${quotaPct}%` }}
            />
          </div>

          <p className="text-xs text-slate-500">
            {isQuotaFull
              ? "ใช้ครบตามโควต้าแพ็กเกจแล้ว หากต้องการเพิ่มพนักงานสามารถอัปเกรดเป็น Growth (5 Users) หรือ Pro (15 Users)"
              : `สามารถเพิ่มพนักงานได้อีก ${maxUsers - activeUsersCount} คนในแพ็กเกจปัจจุบัน`}
          </p>
        </div>

        <div className="space-y-2.5 rounded-md border border-slate-300/80 bg-white p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Shield className="h-4 w-4 text-brand-600" />
            ตำแหน่งงานและสิทธิ์ในร้าน
          </div>

          {rolesQuery.isLoading ? (
            <div className="text-xs text-slate-400">กำลังโหลดตำแหน่งงาน...</div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {roles.map((r) => (
                <span
                  key={r.id}
                  className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700"
                >
                  {formatRoleLabel(r.name)}
                  <span className="ml-1.5 text-slate-400">
                    ({r.permissions["*"]
                      ? "ทำได้ทุกอย่าง"
                      : `${Object.values(r.permissions).filter(Boolean).length} สิทธิ์`})
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* รายชื่อพนักงานทั้งหมด (ดึงจาก PostgreSQL ผ่าน Go API จริง) */}
      <div className="overflow-hidden rounded-md border border-slate-300/80 bg-white">
        <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
          <h2 className="text-sm font-bold text-slate-900">
            รายชื่อพนักงานทั้งหมด ({users.length})
          </h2>
        </div>

        {usersQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>กำลังโหลดรายชื่อพนักงาน...</span>
          </div>
        ) : usersQuery.isError ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-red-600">
            <AlertCircle className="h-4 w-4" />
            <span>ไม่สามารถโหลดรายชื่อพนักงานได้</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded bg-sidebar-main text-xs font-bold text-brand-700">
                    {getInitials(u.full_name)}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {u.full_name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {u.email} · เพิ่มเมื่อ {formatThaiDate(u.created_at)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 text-xs">
                  <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-semibold text-slate-800">
                    {formatRoleLabel(u.role_name)}
                  </span>
                  <span
                    className={
                      u.is_active
                        ? "rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700"
                        : "rounded border border-slate-200 bg-slate-100 px-2 py-0.5 font-semibold text-slate-500"
                    }
                  >
                    {u.is_active ? "ใช้งานอยู่" : "ปิดใช้งาน"}
                  </span>
                  <PermissionGate permission="team.manage">
                    <button
                      type="button"
                      onClick={() => setEditTarget(u)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-brand-600 hover:text-brand-700"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>จัดการ</span>
                    </button>
                  </PermissionGate>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <InviteUserModal
        open={inviteOpen}
        roles={roles}
        onClose={() => setInviteOpen(false)}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ["team", "users"] });
        }}
      />

      <EditTeamUserModal
        open={Boolean(editTarget)}
        user={editTarget}
        roles={roles}
        onClose={() => setEditTarget(null)}
        onSuccess={() => {
          void queryClient.invalidateQueries({ queryKey: ["team", "users"] });
        }}
      />
    </div>
  );
}
