"use client";

import { useState } from "react";
import Image from "next/image";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { FirebaseError } from "firebase/app";
import { signInWithPopup, GoogleAuthProvider } from "firebase/auth";
import { auth } from "@/lib/firebaseClient";
import { useAuth } from "@/context/AuthContext";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

function AdminLoginForm() {
  const { login } = useAuth();
  const [isSigningIn, setIsSigningIn] = useState(false);

  const handleGoogleLogin = async () => {
    setIsSigningIn(true);
    try {
      const provider = new GoogleAuthProvider();
      const { user } = await signInWithPopup(auth, provider);
      const token = await user.getIdToken();
      // The login page redirects as soon as the auth status changes.
      login(token, {
        id: user.uid,
        name: user.displayName || user.email || "Admin",
        accessToken: token,
        type: "1",
      });
      toast.success("Welcome back!");
    } catch (err) {
      const code = err instanceof FirebaseError ? err.code : "";
      // A newer popup replaced this one and is still in progress
      if (code === "auth/cancelled-popup-request") return;

      setIsSigningIn(false);
      if (code === "auth/popup-closed-by-user") return;
      toast.error(
        code === "auth/popup-blocked"
          ? "Your browser blocked the sign-in window. Allow popups for this site and try again."
          : "Google sign-in failed. Please try again.",
      );
    }
  };

  return (
    <div className="w-full max-w-sm">
      <Image
        src="/logo.svg"
        alt="Korp Rentals"
        width={56}
        height={56}
        className="mb-8 lg:hidden"
      />

      <h1 className="text-3xl font-black tracking-tight text-zinc-900">
        Admin sign in
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-zinc-500">
        Use your Google account to manage your properties and tenants.
      </p>

      {/* Stays clickable while waiting: a closed popup can take seconds to report back */}
      <button
        type="button"
        onClick={handleGoogleLogin}
        aria-busy={isSigningIn}
        className="mt-8 flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-zinc-900 text-[15px] font-bold text-white shadow-[0_8px_20px_-4px_rgba(0,0,0,0.2)] outline-none transition hover:bg-zinc-800 focus-visible:ring-[3px] focus-visible:ring-primary/50 active:scale-[0.98]"
      >
        {isSigningIn ? (
          <>
            <Loader2 className="size-5 animate-spin" aria-hidden />
            Waiting for Google…
          </>
        ) : (
          <>
            <GoogleIcon />
            Continue with Google
          </>
        )}
      </button>

      <p className="mt-8 border-t border-zinc-200 pt-6 text-[13px] leading-relaxed text-zinc-500">
        Are you a tenant? Open the link your landlord sent you to see your bills.
      </p>
    </div>
  );
}

export default AdminLoginForm;
