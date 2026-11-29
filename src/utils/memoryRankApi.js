const LOCAL_BACKEND_URL = 'http://localhost:8080';
const DEPLOYED_BACKEND_URL = 'https://seven-card-server-dev.onrender.com';
const isLocalWebHost = globalThis.location?.hostname === 'localhost'
  || globalThis.location?.hostname === '127.0.0.1';

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_BACKEND_BASE_URL
  || (isLocalWebHost ? LOCAL_BACKEND_URL : DEPLOYED_BACKEND_URL)
).replace(/\/+$/, '');

async function request(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(body.message || 'Memory ranking request failed');
    }
    return body;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('The ranking server took too long to respond');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function updateMemoryRank(playerName, boardGrid, level) {
  return request('/api/memory-rank/update', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ playerName, boardGrid, level }),
  });
}

export function getMemoryTopTen(boardGrid) {
  return request(`/api/memory-rank/${encodeURIComponent(boardGrid)}`);
}
