"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AppSidebar } from "@/components/custom/sidebar/app-sidebar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbLink,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Home } from "lucide-react";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import React, { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import NoAccess from "@/components/custom/no-access";
import GlobalLoader from "@/components/custom/global-loader";

function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { status, user } = useAuth();

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/");
  }, [status, router]);

  // Don't mount the pages (and their API calls) until we know who this is.
  if (status !== "authenticated") return <GlobalLoader />;

  if (!user?.type) return <NoAccess />;

  // "/admin/bills" -> [Bills]; the "admin" root is the Home icon, and "/admin"
  // on its own is the Dashboard.
  const titleCase = (segment: string) =>
    segment.charAt(0).toUpperCase() + segment.slice(1).replace(/-/g, " ");
  const segments = pathname.split("/").filter(Boolean).slice(1);
  const crumbs = segments.map((segment, index) => ({
    href: "/admin/" + segments.slice(0, index + 1).join("/"),
    label: titleCase(segment),
  }));

  return (
    // This only renders in the browser, so the saved choice can be read directly
    <SidebarProvider
      className="bg-[#eaebed]"
      defaultOpen={typeof document === "undefined" || !document.cookie.includes("sidebar_state=false")}
    >
      <AppSidebar />
      <SidebarInset className="bg-transparent">
        <header className="sticky top-0 z-50 flex h-12 shrink-0 items-center gap-2 bg-[#eaebed]/80 px-4 backdrop-blur-xl">
          <SidebarTrigger className="-ml-2 size-8 rounded-lg text-zinc-500 hover:bg-zinc-900/5 hover:text-zinc-900" />
          <Breadcrumb className="min-w-0">
            <BreadcrumbList className="flex-nowrap gap-1 text-sm sm:gap-1.5">
              {crumbs.length > 0 && (
                <>
                  <BreadcrumbItem>
                    <BreadcrumbLink asChild>
                      <Link
                        href="/admin"
                        aria-label="Dashboard"
                        className="flex size-6 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-900/5 hover:text-zinc-900"
                      >
                        <Home className="size-3.5" aria-hidden />
                      </Link>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator className="text-zinc-300 [&>svg]:size-3.5" />
                </>
              )}
              {(crumbs.length > 0 ? crumbs : [{ href: "/admin", label: "Dashboard" }]).map((item, index, all) => (
                <React.Fragment key={item.href}>
                  <BreadcrumbItem className="min-w-0">
                    {index === all.length - 1 ? (
                      <BreadcrumbPage className="truncate font-bold tracking-tight text-zinc-900">
                        {item.label}
                      </BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink asChild className="font-medium text-zinc-500 hover:text-zinc-900">
                        <Link href={item.href}>{item.label}</Link>
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                  {index < all.length - 1 && <BreadcrumbSeparator className="text-zinc-300 [&>svg]:size-3.5" />}
                </React.Fragment>
              ))}
            </BreadcrumbList>
          </Breadcrumb>
        </header>
        <main className="flex flex-1 flex-col gap-4 p-4 pt-1">{children}</main>
      </SidebarInset>
    </SidebarProvider>
  );
}

export default AdminLayout;
