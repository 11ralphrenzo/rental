"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import {
  CirclePlus,
  Gauge,
  Home,
  Inbox,
  LayoutGrid,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  ReceiptText,
  Settings,
  UsersRound,
  Zap,
} from "lucide-react";

import { SideBarCalendar } from "@/components/custom/sidebar/sidebar-calendar";
import { NavUser } from "@/components/custom/sidebar/nav-user";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useSidebarData } from "@/components/custom/sidebar/use-sidebar-data";
import { cn } from "@/lib/utils";
import { colorOf } from "@/app/admin/utilities/components/meter-colors";

const adminNavItems = [
  { name: "Dashboard", href: "/admin", icon: LayoutGrid },
  { name: "Properties", href: "/admin/properties", icon: Home },
  { name: "Renters", href: "/admin/renters", icon: UsersRound },
  { name: "Bills", href: "/admin/bills", icon: ReceiptText },
  { name: "Utilities", href: "/admin/utilities", icon: Zap },
  { name: "Requests", href: "/admin/requests", icon: Inbox },
  { name: "Settings", href: "/admin/settings", icon: Settings },
];

const renterNavItems = [
  { name: "Dashboard", href: "/renter/dashboard", icon: LayoutGrid },
  { name: "QR Payments", href: "/renter/channels", icon: QrCode },
];

const navButton =
  "h-9 rounded-xl px-3 font-bold group-data-[collapsible=icon]:size-10! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!";

const dueText = (days: number) =>
  days < 0 ? `${-days} day${days === -1 ? "" : "s"} late`
    : days === 0 ? "today"
    : days === 1 ? "tomorrow"
    : `in ${days} days`;

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuth();
  const pathname = usePathname();
  const { isMobile, state, setOpenMobile, toggleSidebar } = useSidebar();
  const { newRequests, billing, readings } = useSidebarData();

  // On a phone the menu covers the page, so it has to get out of the way
  const close = () => setOpenMobile(false);

  const badges: Record<string, { count: number; label: string; color: string }> = {
    Bills: { count: billing?.overdue ?? 0, label: "overdue", color: "bg-red-600 text-white!" },
    Utilities: { count: readings?.length ?? 0, label: "to read", color: "bg-amber-400 text-zinc-900!" },
    Requests: { count: newRequests, label: "new", color: "bg-amber-400 text-zinc-900!" },
  };

  return (
    <Sidebar variant="floating" collapsible="icon" {...props}>
      <SidebarHeader className="gap-2 pb-1 group-data-[collapsible=icon]:px-1">
        <NavUser user={user} />
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              asChild
              tooltip="New bill"
              className={cn(navButton, "justify-center bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground")}
            >
              <Link href="/admin/bills?action=new" onClick={close}>
                <CirclePlus aria-hidden />
                <span className="group-data-[collapsible=icon]:sr-only">New bill</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent className="gap-0">
        <SidebarGroup className="shrink-0 group-data-[collapsible=icon]:px-1">
          <nav aria-label="Main menu">
            <SidebarMenu className="gap-0.5">
              {adminNavItems.map((item) => {
                const isActive = item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
                const badge = badges[item.name];
                return (
                  <SidebarMenuItem key={item.name}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={badge?.count ? `${item.name} · ${badge.count} ${badge.label}` : item.name}
                      className={cn(navButton, "text-zinc-600 data-[active=true]:bg-zinc-900 data-[active=true]:text-white data-[active=true]:hover:text-white")}
                    >
                      <Link href={item.href} onClick={close} aria-current={isActive ? "page" : undefined}>
                        <item.icon aria-hidden />
                        <span className="flex-1 group-data-[collapsible=icon]:sr-only">{item.name}</span>
                      </Link>
                    </SidebarMenuButton>
                    {!!badge?.count && (
                      <SidebarMenuBadge
                        className={cn("top-2! rounded-full font-black", badge.color)}
                      >
                        {badge.count}
                        <span className="sr-only"> {badge.label}</span>
                      </SidebarMenuBadge>
                    )}
                    {/* The icon rail has no room for a number, so it shows a dot */}
                    {!!badge?.count && state === "collapsed" && !isMobile && (
                      <span className={cn("pointer-events-none absolute right-1.5 top-1.5 size-2 rounded-full ring-2 ring-white", badge.color)} aria-hidden />
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </nav>
        </SidebarGroup>

        {!!readings?.length && (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel className="h-6 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              To read · {readings.length}
            </SidebarGroupLabel>
            <ul className="max-h-40 space-y-1 overflow-y-auto">
              {readings.map(({ connection, days, date }) => (
                <li key={connection.id}>
                  <Link
                    href="/admin/utilities"
                    onClick={close}
                    aria-label={`Read the sub-meters of ${connection.name}, ${dueText(days)}`}
                    className="group/read flex items-center gap-2 rounded-xl border border-zinc-200/60 bg-white px-2.5 py-1.5 outline-none hover:border-zinc-400 focus-visible:ring-[3px] focus-visible:ring-primary/50"
                  >
                    <span className={cn("h-7 w-1 shrink-0 rounded-full", colorOf(connection).bar)} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-zinc-900">{connection.name}</span>
                      <span className="block truncate text-[11px] text-zinc-500">
                        {date.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ·{" "}
                        <span className={cn(days <= 0 && "font-bold text-red-600")}>{dueText(days)}</span>
                      </span>
                    </span>
                    <Gauge className="size-4 shrink-0 text-zinc-400 group-hover/read:text-zinc-900" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          </SidebarGroup>
        )}

        {billing && (
          <SidebarGroup className="min-h-28 flex-1 group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel className="h-6 text-[10px] font-bold uppercase tracking-widest text-zinc-500">
              To bill{billing.due.length > 0 && ` · ${billing.due.length}`}
            </SidebarGroupLabel>
            {billing.due.length === 0 ? (
              <p className="px-2 text-[11px] text-zinc-500">No bills due in the next 14 days.</p>
            ) : (
              <ul className="min-h-0 space-y-1 overflow-y-auto">
                {billing.due.map(({ renter, days }) => (
                  <li key={renter.id}>
                    <Link
                      href={`/admin/bills?action=new&renterId=${renter.id}`}
                      onClick={close}
                      aria-label={`Create a bill for ${renter.name}, ${dueText(days)}`}
                      className="group/due flex items-center gap-2 rounded-xl border border-zinc-200/60 bg-white px-2.5 py-1.5 outline-none hover:border-zinc-400 focus-visible:ring-[3px] focus-visible:ring-primary/50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-bold text-zinc-900">{renter.name}</span>
                        <span className="block truncate text-[11px] text-zinc-500">
                          {renter.property?.name ?? "No unit"} ·{" "}
                          <span className={cn(days <= 3 && "font-bold text-red-600")}>{dueText(days)}</span>
                        </span>
                      </span>
                      <CirclePlus className="size-4 shrink-0 text-zinc-400 group-hover/due:text-zinc-900" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="gap-0 group-data-[collapsible=icon]:px-1">
        {!isMobile && (
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                onClick={toggleSidebar}
                tooltip="Expand menu (⌘B / Ctrl+B)"
                title="⌘B / Ctrl+B"
                className={cn(navButton, "text-zinc-500")}
              >
                {state === "collapsed" ? <PanelLeftOpen aria-hidden /> : <PanelLeftClose aria-hidden />}
                <span className="flex-1 group-data-[collapsible=icon]:sr-only">
                  {state === "collapsed" ? "Expand menu" : "Collapse menu"}
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        )}
        <span className="px-3 pt-1 text-[10px] font-medium text-zinc-400 group-data-[collapsible=icon]:hidden">
          Version {process.env.NEXT_PUBLIC_APP_VERSION || "1.0.0"}
        </span>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

export function AppRenterSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuth();
  const pathname = usePathname();
  
  return (
    <Sidebar variant="floating" {...props}>
      <SidebarHeader className="pt-2 pb-2">
        <NavUser user={user} />
      </SidebarHeader>
      
      <SidebarContent className="gap-0">
        <SidebarGroup className="pt-2 pb-0">
          <SidebarGroupLabel className="text-[10px] font-bold tracking-widest text-zinc-400 uppercase mb-2 px-2">Main Menu</SidebarGroupLabel>
          <SidebarMenu className="gap-2 px-2">
            {renterNavItems.map((item) => {
              const isActive = pathname.startsWith(item.href);
              return (
                <SidebarMenuItem key={item.name}>
                  <SidebarMenuButton 
                    asChild 
                    isActive={isActive} 
                    className={`transition-all duration-300 rounded-[16px] px-4 py-5 ${
                      isActive 
                        ? "bg-zinc-900 text-white shadow-md shadow-zinc-900/20 hover:bg-zinc-800 hover:text-white data-[active=true]:bg-zinc-900 data-[active=true]:text-white" 
                        : "text-zinc-600 hover:bg-white/60 hover:text-zinc-900 hover:shadow-sm"
                    }`}
                  >
                    <Link href={item.href} className="flex items-center gap-3">
                      <item.icon className={`w-5 h-5 ${isActive ? "stroke-[2.5]" : "stroke-2"}`} />
                      <span className="font-bold text-[13px] tracking-wide">{item.name}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>

        <div className="mt-4 px-2">
          <SideBarCalendar />
        </div>
      </SidebarContent>
      
      <SidebarFooter className="p-4 pb-6 mt-auto">
        <div className="flex items-center justify-center gap-2.5 py-2.5 px-5 bg-white/60 backdrop-blur-xl rounded-full border border-white/80 shadow-[0_4px_20px_-2px_rgba(0,0,0,0.04)] mx-auto w-fit transition-all hover:shadow-[0_8px_30px_-4px_rgba(0,0,0,0.08)] hover:bg-white/80">
          <div className="relative flex items-center justify-center">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
            <div className="absolute w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping opacity-75" />
          </div>
          <span className="text-[10px] font-black tracking-widest text-zinc-600 uppercase">
            V.{process.env.NEXT_PUBLIC_APP_VERSION || "1.0.0"}
          </span>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
