export const API_BASE_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
export const apiUrl = (path) => `${API_BASE_URL}/api${path}`;

export async function api(path, method = 'GET', body, options = {}) {
  const token = sessionStorage.getItem('token');
  const multipart = body instanceof FormData;
  const res = await fetch(apiUrl(path), {
    method,
    headers: { ...(!multipart && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && (multipart ? body : JSON.stringify(body)),
    signal: options.signal
  });
  const responseText = res.status === 204 ? '' : await res.text();
  let data = null;
  if (responseText) {
    try { data = JSON.parse(responseText); }
    catch { data = { message: responseText.trim().slice(0, 240) }; }
  }
  if (!res.ok) {
    const error = new Error(data?.message || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return data;
}
