import type { Role } from "./auth";

export interface ManagedUser {
  id: number;
  username: string;
  role: Role;
  is_active: boolean;
  date_joined: string;
}

export type AssignableRole = "auditor" | "technician";

export interface CreateUserPayload {
  username: string;
  password: string;
  role: AssignableRole;
}

export interface UpdateUserPayload {
  role?: AssignableRole;
  is_active?: boolean;
}

