const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/+$/, '');
const TOKEN_KEY = 'sweety_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request(path, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const error = new Error(data.message || 'Something went wrong.');
    error.status = res.status;
    throw error;
  }

  return data;
}

export const api = {
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),

  getReadings: ({ page = 1, limit = 20, date, month } = {}) => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (date) params.set('date', date);
    if (month) params.set('month', month);
    return request(`/api/readings?${params.toString()}`);
  },
  createReading: (payload) =>
    request('/api/readings', { method: 'POST', body: JSON.stringify(payload) }),
  updateReading: (id, payload) =>
    request(`/api/readings/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteReading: (id) =>
    request(`/api/readings/${id}`, { method: 'DELETE' }),

  getReports: (date) => {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    return request(`/api/reports?${params.toString()}`);
  },

  getDoctorPatients: () => request('/api/doctor/patients'),
  assignPatient: (email) =>
    request('/api/doctor/patients', { method: 'POST', body: JSON.stringify({ email }) }),
  unassignPatient: (patientId) =>
    request(`/api/doctor/patients/${patientId}`, { method: 'DELETE' }),
  getPatientReport: (patientId, date) => {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    return request(`/api/doctor/patients/${patientId}/reports?${params.toString()}`);
  },
  getPatientReadings: (patientId, { page = 1, limit = 100, month } = {}) => {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (month) params.set('month', month);
    return request(`/api/doctor/patients/${patientId}/readings?${params.toString()}`);
  },
};
