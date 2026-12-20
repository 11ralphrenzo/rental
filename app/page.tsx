"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { Home, ReceiptText, UsersRound, Zap } from "lucide-react";
import AdminLoginForm from "@/components/custom/admin-login-form";
import GlobalLoader from "@/components/custom/global-loader";
import { useAuth } from "@/context/AuthContext";

const features = [
  { icon: Home, title: "Properties", text: "Units, rates and occupancy" },
  { icon: UsersRound, title: "Renters", text: "Tenants and billing days" },
  { icon: ReceiptText, title: "Bills", text: "Invoices and payment status" },
  { icon: Zap, title: "Utilities", text: "Electricity and water usage" },
];

export default function Login() {
  const { status } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "authenticated") router.replace("/admin");
  }, [status, router]);

  // Only a confirmed signed-out visitor ever sees the login screen.
  if (status !== "unauthenticated") return <GlobalLoader />;

  return (
    <main className="grid min-h-dvh bg-[#f5f5f7] lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative m-3 hidden flex-col justify-between overflow-hidden rounded-[32px] bg-zinc-950 p-12 text-white lg:flex xl:p-16">
        {/* Static glows: no animation or filters to repaint */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_10%,color-mix(in_oklab,var(--primary)_40%,transparent),transparent_45%),radial-gradient(circle_at_0%_100%,color-mix(in_oklab,var(--primary)_20%,transparent),transparent_40%)]" />

        <div className="relative flex items-center gap-3">
          <Image
            src="/logo.svg"
            alt=""
            width={40}
            height={40}
            className="rounded-lg ring-1 ring-white/15"
          />
          <span className="text-sm font-bold uppercase tracking-widest">
            Korp Rentals
          </span>
        </div>

        <div className="relative max-w-lg py-10">
          <h2 className="text-4xl font-black leading-[1.1] tracking-tight xl:text-5xl">
            Run your rentals from one place.
          </h2>
          <p className="mt-4 text-base leading-relaxed text-zinc-400">
            See what is occupied, what is billed and what is still unpaid.
          </p>
        </div>

        <ul className="relative grid grid-cols-2 gap-3">
          {features.map(({ icon: Icon, title, text }) => (
            <li
              key={title}
              className="rounded-2xl border border-white/10 bg-white/5 p-4"
            >
              <Icon className="size-5 text-primary" aria-hidden />
              <p className="mt-3 text-sm font-bold">{title}</p>
              <p className="mt-0.5 text-xs text-zinc-400">{text}</p>
            </li>
          ))}
        </ul>
      </aside>

      <section className="flex items-center justify-center px-5 py-10">
        <AdminLoginForm />
      </section>
    </main>
  );
}
