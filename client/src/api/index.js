const BASE = '';

async function request(url, options = {}) {
  const res = await fetch(BASE + url, {
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
    body: options.body instanceof FormData ? options.body : options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

// Auth
export const authAPI = {
  login: (username, password) => request('/api/auth/login', { method: 'POST', body: { username, password } }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  me: () => request('/api/auth/me'),
};

// Admin
export const adminAPI = {
  getFiles: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/api/admin/files${q ? '?' + q : ''}`);
  },
  uploadFiles: (formData) => request('/api/admin/files', { method: 'POST', body: formData }),
  updateFile: (id, data) => request(`/api/admin/files/${id}`, { method: 'PATCH', body: data }),
  deleteFile: (id) => request(`/api/admin/files/${id}`, { method: 'DELETE' }),
  getInviteLink: (id) => request(`/api/admin/files/${id}/invite-link`),
  regenerateToken: (id) => request(`/api/admin/files/${id}/regenerate-token`, { method: 'POST' }),
  bulkPermission: (file_ids, access_level, password) =>
    request('/api/admin/files/bulk-permission', { method: 'POST', body: { file_ids, access_level, password } }),
  getFolders: () => request('/api/admin/folders'),
  createFolder: (name, parent_id) => request('/api/admin/folders', { method: 'POST', body: { name, parent_id } }),
  updateFolder: (id, data) => request(`/api/admin/folders/${id}`, { method: 'PATCH', body: data }),
  deleteFolder: (id) => request(`/api/admin/folders/${id}`, { method: 'DELETE' }),
  // Analytics
  getAnalytics: () => request('/api/admin/analytics/overview'),
  getDownloadLog: (params = {}) => {
    const q = new URLSearchParams(params).toString();
    return request(`/api/admin/analytics/downloads${q ? '?' + q : ''}`);
  },
  // Settings
  getSettings: () => request('/api/admin/settings'),
  updateSettings: (data) => request('/api/admin/settings', { method: 'PATCH', body: data }),
};

// Public
export const publicAPI = {
  getFiles: (search) => {
    const q = search ? `?search=${encodeURIComponent(search)}` : '';
    return request(`/api/public/files${q}`);
  },
  getFile: (id) => request(`/api/public/files/${id}`),
  getSettings: () => request(`/api/public/settings`),
  verifyAccess: (id, data) => request(`/api/public/access/${id}`, { method: 'POST', body: data }),
  verifyInvite: (token) => request(`/api/public/invite/${token}`),
  downloadUrl: (id, token) => `${BASE}/api/public/download/${id}${token ? '?token=' + token : ''}`,
  previewUrl: (id, token) => `${BASE}/api/public/preview/${id}${token ? '?token=' + token : ''}`,
};

// Projects (Sanva Editor)
export const projectsAPI = {
  list: () => request('/api/projects'),
  get: (id) => request(`/api/projects/${id}`),
  create: (data) => request('/api/projects', { method: 'POST', body: data }),
  update: (id, data) => request(`/api/projects/${id}`, { method: 'PATCH', body: data }),
  remove: (id) => request(`/api/projects/${id}`, { method: 'DELETE' }),
  share: (id, mode) => request(`/api/projects/${id}/share`, { method: 'POST', body: { mode } }),
  getShared: (token) => request(`/api/projects/shared/${token}`),
};
