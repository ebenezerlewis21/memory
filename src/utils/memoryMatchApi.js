const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || '').replace(/\/+$/, '');

async function request(path, options = {}) {
  const timeoutMs = options.timeoutMs || 45000;
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeout = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller?.signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('Server connection timed out');
    throw error;
  } finally {
    if (timeout) clearTimeout(timeout);
  }
  if (response.status === 204) return null;
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || 'Memory multiplayer request failed');
  return body;
}

export async function joinMemoryMatch(payload) {
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await request('/api/memory-multiplayer/join', {
        method: 'POST',
        body: JSON.stringify(payload),
        timeoutMs: 45000,
      });
    } catch (error) {
      lastError = error;
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
    }
  }
  throw lastError;
}
export function getMemoryMatch(matchId) {
  return request(`/api/memory-multiplayer/${encodeURIComponent(matchId)}`);
}
export function startMemoryMatch(matchId, playerId) {
  return request(`/api/memory-multiplayer/${encodeURIComponent(matchId)}/start`, { method: 'POST', body: JSON.stringify({ playerId }) });
}
export function flipMemoryCard(matchId, playerId, cardIndex) {
  return request(`/api/memory-multiplayer/${encodeURIComponent(matchId)}/flip`, { method: 'POST', body: JSON.stringify({ playerId, cardIndex }) });
}
export function resolveMemoryMismatch(matchId, playerId) {
  return request(`/api/memory-multiplayer/${encodeURIComponent(matchId)}/resolve`, { method: 'POST', body: JSON.stringify({ playerId }) });
}
export function leaveMemoryMatch(matchId, playerId) {
  return request(`/api/memory-multiplayer/${encodeURIComponent(matchId)}/players/${encodeURIComponent(playerId)}`, { method: 'DELETE' });
}
