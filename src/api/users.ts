import { apiFetch } from "./client";
import type {
  CreateUserPayload,
  ManagedUser,
  UpdateUserPayload,
} from "../types/users";

export function getUsers(): Promise<ManagedUser[]> {
  return apiFetch<ManagedUser[]>("/api/users/", {
    method: "GET",
  });
}

export function createUser(
  payload: CreateUserPayload,
): Promise<ManagedUser> {
  return apiFetch<ManagedUser>("/api/users/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateUser(
  userId: number,
  payload: UpdateUserPayload,
): Promise<ManagedUser> {
  return apiFetch<ManagedUser>(`/api/users/${userId}/`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function resetUserPassword(
  userId: number,
  password: string,
): Promise<void> {
  return apiFetch<void>(`/api/users/${userId}/reset-password/`, {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

