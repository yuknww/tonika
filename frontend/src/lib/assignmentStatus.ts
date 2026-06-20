/** Маппинг статусов участия: API (snake) ↔ UI (StatusPill). */

export type ApiAssignmentStatus = "pending" | "confirmed" | "declined" | "maybe";
export type UiAssignmentStatus = "going" | "no" | "maybe" | "pending";

const API_TO_UI: Record<ApiAssignmentStatus, UiAssignmentStatus> = {
  confirmed: "going",
  declined: "no",
  maybe: "maybe",
  pending: "pending",
};

const UI_TO_API: Record<UiAssignmentStatus, ApiAssignmentStatus> = {
  going: "confirmed",
  no: "declined",
  maybe: "maybe",
  pending: "pending",
};

export function toUiStatus(status: string): UiAssignmentStatus {
  return API_TO_UI[status as ApiAssignmentStatus] ?? "pending";
}

export function toApiStatus(status: UiAssignmentStatus): ApiAssignmentStatus {
  return UI_TO_API[status];
}

export function isApiAssignmentStatus(value: string): value is ApiAssignmentStatus {
  return value in API_TO_UI;
}
