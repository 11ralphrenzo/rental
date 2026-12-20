// lib/axios.ts
import { clearToken, clearUser, getToken } from "@/services/local-storage";
import { auth } from "@/lib/firebaseClient";
import { signOut } from "firebase/auth";
import axios, { AxiosInstance, InternalAxiosRequestConfig } from "axios";

// Create an instance
const api: AxiosInstance = axios.create({
  baseURL: "/api",
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000, // 10 seconds
});

// True if the JWT is still good for at least another minute.
const isFresh = (token: string) => {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).exp * 1000 > Date.now() + 60_000;
  } catch {
    return false;
  }
};

// Firebase ID tokens expire after an hour, so the stored copy is often stale.
const getRequestToken = async () => {
  const stored = getToken();
  if (!auth.currentUser) {
    // Firebase is still restoring its session. Don't hold up the first
    // requests after a refresh if the stored token is still valid.
    if (stored && isFresh(stored)) return stored;
    await auth.authStateReady();
  }
  try {
    // Cached while valid, refreshed automatically once expired.
    return (await auth.currentUser?.getIdToken()) ?? stored;
  } catch {
    return stored;
  }
};

// Optional: Add a request interceptor (e.g., attach token)
api.interceptors.request.use(
  async (config) => {
    if (typeof window !== "undefined") {
      const token = await getRequestToken();
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error),
);

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

let isSigningOut = false;

const endSession = async () => {
  if (isSigningOut) return;
  isSigningOut = true;
  // Sign out of Firebase too, or it restores the session on the next load and
  // bounces between the login page and the dashboard.
  await signOut(auth).catch(() => {});
  clearToken();
  clearUser();
  window.location.replace("/"); // Redirect to login page
};

/** Fired on window after anything is saved; `detail` is the request path */
export const DATA_CHANGED = "data-changed";

// Optional: Add a response interceptor
api.interceptors.response.use(
  (response) => {
    const { method, url } = response.config;
    if (method !== "get" && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(DATA_CHANGED, { detail: url }));
    }
    return response;
  },
  async (error) => {
    // Log the exact error from the server to help debugging Vercel issues
    if (error.response?.data) {
      console.error("Axios server error response:", error.response.data);
    }

    // On 401, retry once with a brand new token before giving up
    if (error.response?.status === 401 && typeof window !== "undefined") {
      const config = error.config as RetriableConfig | undefined;
      await auth.authStateReady();

      if (auth.currentUser && config && !config._retried) {
        config._retried = true;
        const refreshed = await auth.currentUser
          .getIdToken(true)
          .catch(() => null);
        if (refreshed) return api(config);
      }

      await endSession();
    }
    return Promise.reject(error);
  },
);

export default api;
