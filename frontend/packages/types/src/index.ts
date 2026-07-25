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

// --- Property inventory (Phase 2) ---
export interface Project {
  id: string;
  name: string;
  code: string;
  slug: string;
  description: string;
  status: string;
  project_type: string;
  city: string;
  currency: string;
  default_price_per_m2: string | null;
  is_active: boolean;
  archived_at: string | null;
  created_at: string;
  row_version: number;
}

export interface Building {
  id: string;
  project: string;
  name: string;
  code: string;
  building_number: string;
  status: string;
  construction_type: string;
  floors_above_ground: number;
  is_active: boolean;
  archived_at: string | null;
  sort_order: number;
  row_version: number;
}

export interface Unit {
  id: string;
  project: string;
  building: string;
  block: string | null;
  entrance: string | null;
  floor: string | null;
  unit_type: string | null;
  number: string;
  label: string;
  status: string;
  rooms: number;
  floor_number: number | null;
  total_area: string | null;
  currency: string;
  base_price: string | null;
  current_price: string | null;
  is_active: boolean;
  archived_at: string | null;
  position: number;
  sort_order: number;
  row_version: number;
}

export interface ChessboardCell {
  id: string;
  number: string;
  label: string;
  status: string;
  rooms: number;
  total_area: string | null;
  base_price: string | null;
  current_price: string | null;
  currency: string;
  position: number;
  unit_type: string | null;
}

export interface ChessboardFloor {
  floor_number: number | null;
  units: ChessboardCell[];
}

export interface Chessboard {
  building: { id: string; name: string; code: string; status: string };
  floors: ChessboardFloor[];
  unit_count: number;
  status_counts: Record<string, number>;
}

export interface InventoryStats {
  unit_count: number;
  by_status: Record<string, number>;
  area: { total: string; available: string; sold: string };
  value: { total: string; available: string; sold: string };
  available_count: number;
  reserved_count: number;
  sold_count: number;
  avg_price_per_m2: string | null;
  sell_through_rate: string;
}

export interface ImportRowResult {
  row: number;
  valid: boolean;
  errors: Record<string, unknown> | null;
  number: string | null;
}

export interface ImportJob {
  id: string;
  kind: string;
  project: string | null;
  building: string | null;
  original_filename: string;
  status: string;
  total_rows: number;
  valid_rows: number;
  error_rows: number;
  created_rows: number;
  created_at: string;
  header_errors?: Array<Record<string, unknown>>;
  row_results?: ImportRowResult[];
}
