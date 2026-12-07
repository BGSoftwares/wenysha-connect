import { api, fetchAuthenticatedBlob } from "@/lib/api";

export type IdCardStatus = "pending" | "issued" | "revoked";
export type IdCardAction = "photo_added" | "photo_changed" | "photo_removed" | "issued" | "reissued" | "revoked";

export interface IdCardRow {
  student: number;
  student_id: string;
  name: string;
  gender: string;
  class_id: number;
  class_name: string;
  has_photo: boolean;
  photo_updated_at: string | null;
  status: IdCardStatus;
  issued_at: string | null;
  issued_by: string | null;
  reissue_count: number;
  date_of_birth: string | null;
  has_account: boolean;
  account_username: string | null;
  account_email: string | null;
  guardians: string[];
}

export interface IdCardLogEntry {
  id: number;
  student: number | null;
  student_number: string;
  student_name: string;
  class_name: string;
  actor_name: string;
  action: IdCardAction;
  action_label: string;
  detail: string;
  created_at: string;
}

export interface IdCardLogPage {
  count: number;
  next: string | null;
  previous: string | null;
  results: IdCardLogEntry[];
}

const base = "/school/id-cards";

export const idCardsService = {
  list: (params: { class?: string; status?: string; search?: string; photo?: string } = {}) => {
    const query = Object.fromEntries(Object.entries(params).filter(([, value]) => Boolean(value))) as Record<string, string>;
    return api.get<IdCardRow[]>(`${base}/`, query);
  },
  uploadPhoto: (student: number, photo: Blob) => {
    const form = new FormData();
    form.append("photo", photo, "photo.jpg");
    return api.postForm<IdCardRow>(`${base}/${student}/photo/`, form);
  },
  removePhoto: (student: number) => api.delete<IdCardRow>(`${base}/${student}/photo/`),
  photoBlob: (student: number) => fetchAuthenticatedBlob(`${base}/${student}/photo/`),
  issue: (student: number, reason = "") => api.post<IdCardRow>(`${base}/${student}/issue/`, reason ? { reason } : {}),
  revoke: (student: number, reason: string) => api.post<IdCardRow>(`${base}/${student}/revoke/`, { reason }),
  logs: (params: { page?: number; search?: string; action?: string } = {}) => {
    const query: Record<string, string> = {};
    if (params.page) query.page = String(params.page);
    if (params.search) query.search = params.search;
    if (params.action) query.action = params.action;
    return api.get<IdCardLogPage>(`${base}/logs/`, query);
  },
};
