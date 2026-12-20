"use client";

import { createContext, useContext, useState, useEffect } from "react";
import {
  clearToken,
  clearUser,
  getToken,
  getUser,
  saveToken,
  saveUser,
} from "../services/local-storage";
import { AuthUser } from "@/models/auth";
import { auth } from "@/lib/firebaseClient";
import { onIdTokenChanged, signOut } from "firebase/auth";

// "loading" means we don't know yet. It must never be treated as signed out,
// otherwise the login screen flashes before the stored session is read.
export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

type AuthState = {
  status: AuthStatus;
  accessToken: string | null;
  user: AuthUser | null;
};

const LOADING: AuthState = { status: "loading", accessToken: null, user: null };
const SIGNED_OUT: AuthState = {
  status: "unauthenticated",
  accessToken: null,
  user: null,
};

const signedIn = (accessToken: string, user: AuthUser): AuthState => ({
  status: "authenticated",
  accessToken,
  user,
});

interface AuthContextType {
  status: AuthStatus;
  accessToken: string | null;
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (token: string, user: AuthUser) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>(LOADING);

  useEffect(() => {
    // Trust the stored session right away so a refresh doesn't have to wait for
    // Firebase (which makes a network call). Firebase confirms or revokes it below.
    const token = getToken();
    const storedUser = getUser<AuthUser>();

    if (token && storedUser) {
      saveUser(storedUser); // re-issues the session hint cookie
      // localStorage can only be read after mount (the page is server rendered).
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState(signedIn(token, storedUser));
    }

    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        // Signed out — clear everything
        clearToken();
        clearUser();
        setState(SIGNED_OUT);
        return;
      }

      try {
        const newToken = await firebaseUser.getIdToken();
        // localStorage may have been cleared while the Firebase session
        // persisted in IndexedDB, so rebuild the user from Firebase if needed.
        const currentUser = getUser<AuthUser>() ?? {
          id: firebaseUser.uid,
          name: firebaseUser.displayName || firebaseUser.email || "Admin",
          type: "1",
        };
        const updatedUser = { ...currentUser, accessToken: newToken };
        saveToken(newToken);
        saveUser(updatedUser);
        setState(signedIn(newToken, updatedUser));
      } catch {
        // Offline with an expired token: keep a restored session, otherwise
        // show the login screen rather than loading forever.
        setState((prev) => (prev.status === "loading" ? SIGNED_OUT : prev));
      }
    });

    return () => unsubscribe();
  }, []);

  const login = (token: string, newUser: AuthUser) => {
    saveToken(token);
    saveUser(newUser);
    setState(signedIn(token, newUser));
  };

  const logout = async () => {
    clearUser();
    clearToken();
    setState(SIGNED_OUT);
    // Also sign out from Firebase to clear IndexedDB session
    await signOut(auth).catch(() => {});
  };

  return (
    <AuthContext.Provider
      value={{
        ...state,
        isAuthenticated: state.status === "authenticated",
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
