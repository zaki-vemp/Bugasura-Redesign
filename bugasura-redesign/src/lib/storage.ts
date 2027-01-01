import * as SecureStore from 'expo-secure-store';
import type { StoredCredentials } from '../types/bugasura';

const CREDENTIALS_KEY = 'bugasura_redesign_credentials_v1';
let memoryFallback: StoredCredentials | null = null;

export async function saveCredentials(creds: StoredCredentials): Promise<void> {
  memoryFallback = creds;
  try {
    await SecureStore.setItemAsync(CREDENTIALS_KEY, JSON.stringify(creds));
  } catch {
    // SecureStore unavailable (e.g. web preview); keep in-memory fallback
  }
}

export async function loadCredentials(): Promise<StoredCredentials | null> {
  try {
    const raw = await SecureStore.getItemAsync(CREDENTIALS_KEY);
    if (!raw) return memoryFallback;
    const parsed = JSON.parse(raw) as Partial<StoredCredentials>;
    if (
      (parsed.scheme === 'Basic' || parsed.scheme === 'Bearer') &&
      typeof parsed.token === 'string' &&
      parsed.token.trim().length > 0
    ) {
      memoryFallback = { scheme: parsed.scheme, token: parsed.token };
      return memoryFallback;
    }
    return null;
  } catch {
    return memoryFallback;
  }
}

export async function clearCredentials(): Promise<void> {
  memoryFallback = null;
  try {
    await SecureStore.deleteItemAsync(CREDENTIALS_KEY);
  } catch {
    // Ignore storage cleanup error
  }
}
