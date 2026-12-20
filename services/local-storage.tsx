import { Admin } from "@/models/admin";
import {
  getEncryptedItem,
  removeItem,
  setEncryptedItem,
} from "./local/secured-local-storage";
import {
  clearSessionCookie,
  setSessionCookie,
} from "./local/session-cookie";
import { AuthUser } from "@/models/auth";

const KEY = "user_session";
const ACCESS_KEY = "user_token";

export const saveUser = (user: Admin | AuthUser) => {
  setEncryptedItem(KEY, JSON.stringify(user));
  // Only admins (who have a type) live behind /admin.
  if (user.type) setSessionCookie();
  else clearSessionCookie();
};

export function getUser<T>() {
  const raw = getEncryptedItem<T>(KEY);
  return raw ? (JSON.parse(String(raw)) as T) : null;
}

export const clearUser = () => {
  removeItem(KEY);
  clearSessionCookie();
};

// Access Token

export const saveToken = (token: string) => setEncryptedItem(ACCESS_KEY, token);

export const getToken = () => getEncryptedItem<string>(ACCESS_KEY);

export const clearToken = () => removeItem(ACCESS_KEY);
