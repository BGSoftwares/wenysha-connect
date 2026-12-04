import { api } from '@/lib/api';

export interface Application {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  gender: string;
  date_of_birth: string | null;
  address: string;
  previous_school: string;
  result_slip?: string | null;
  guardian_name: string;
  guardian_phone: string;
  applying_for?: string;
  status?: string;
  created_at: string;
}

export const applicationsService = {
  async getAll(): Promise<Application[]> {
    const res = await api.get<Application[] | { results?: Application[] }>('/admissions/admissions/');
    return Array.isArray(res) ? res : (res?.results ?? []);
  },

  async getById(id: number) {
    return api.get<Application>(`/admissions/admissions/${id}/`);
  },

  async create(data: Partial<Application>) {
    return api.post<Application>('/admissions/admissions/', data);
  },

  async update(id: number, data: Partial<Application>) {
    return api.patch<Application>(`/admissions/admissions/${id}/`, data);
  },

  async delete(id: number) {
    return api.delete(`/admissions/admissions/${id}/`);
  },
};
