// Shared domain types mirroring the backend API (06-api/*).

export interface ApiErrorDetailField {
  field: string;
  code: string;
  message: string;
  params?: Record<string, unknown>;
}

export interface ApiError {
  code: string;
  message: string;
  details: ApiErrorDetailField[] | Record<string, unknown> | null;
  request_id: string;
}

export interface User {
  id: string;
  email: string;
  phone: string;
  first_name: string;
  last_name: string;
  full_name: string;
  preferred_language: "tg" | "ru";
  timezone: string;
  is_active: boolean;
}

export interface CompanySummary {
  id: string;
  name: string;
  slug: string;
  membership_id: string;
  job_title: string;
}

export interface MeResponse {
  user: User;
  current_company_id: string | null;
  permissions: string[];
  companies: CompanySummary[];
}

export interface LoginResponse {
  access: string;
  refresh: string;
  user: User;
  companies: CompanySummary[];
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  email: string;
  is_head_office: boolean;
  status: "active" | "inactive";
  created_at: string;
}

export interface Membership {
  id: string;
  user: { id: string; email: string; full_name: string };
  status: string;
  job_title: string;
  roles: string[];
  joined_at: string | null;
  created_at: string;
}

export interface AuditEvent {
  id: string;
  action: string;
  category: string;
  actor: string | null;
  severity: string;
  entity_type: string;
  occurred_at: string;
}

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}
