export type Role = "admin" | "auditor" | "technician";

export interface User {
  username: string;
  role: Role;
}

export interface AuthTokens {
  access: string;
  refresh: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  fields: Record<string, string[]>;
}

