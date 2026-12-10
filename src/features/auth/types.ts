// ข้อมูลโครงสร้างจาก Go Backend หมวดร้านค้า, พนักงาน และสิทธิ์ (RBAC)

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  plan_tier: "starter" | "growth" | "pro";
  subscription_status: "TRIAL" | "ACTIVE" | "PAST_DUE" | "SUSPENDED";
  max_users: number;
  storage_limit_mb: number;
  storage_used_bytes: number;
  slip_provider?: string | null;
  shop_phone?: string | null;
  shop_address?: string | null;
  bank_name?: string | null;
  bank_account_name?: string | null;
  bank_account_number?: string | null;
  promptpay_id?: string | null;
  trial_ends_at?: string | null;
  plan_expires_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Role {
  id: string;
  tenant_id: string;
  name: string;
  is_system: boolean;
  permissions: Record<string, boolean>;
  created_at: string;
}

export interface User {
  id: string;
  tenant_id: string;
  role_id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  role_name?: string;
  permissions?: Record<string, boolean>;
  created_at: string;
  updated_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_at: string;
  user: User;
  tenant: Tenant;
}
