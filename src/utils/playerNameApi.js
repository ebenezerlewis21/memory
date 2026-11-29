const LOCAL_BACKEND_URL = 'http://localhost:8080';
const DEPLOYED_BACKEND_URL = 'https://seven-card-server-dev.onrender.com';
const isLocalWebHost = globalThis.location?.hostname === 'localhost'
  || globalThis.location?.hostname === '127.0.0.1';

const API_BASE_URL = (
  process.env.EXPO_PUBLIC_BACKEND_BASE_URL
  || (isLocalWebHost ? LOCAL_BACKEND_URL : DEPLOYED_BACKEND_URL)
).replace(/\/+$/, '');

export async function registerPlayerName(name) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth/player-name`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ name }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new Error('The server took too long to respond');
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  const responseBody = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(responseBody.message || 'Could not save your name');
    error.code = responseBody.errorCode;
    throw error;
  }

  return responseBody;
}