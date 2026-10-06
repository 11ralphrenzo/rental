import { Calendar } from "@/components/ui/calendar";
import { useRouter } from "next/navigation";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Renter } from "@/models/renter";
import { useEffect, useState, useMemo } from "react";
import { GetAllRenters } from "@/services/renter-service";
import { Clock, CalendarClock, AlertCircle, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import NoData from "@/components/custom/no-data";

export function SideBarCalendar() {
  const { user } = useAuth();
  const isRenter = !!user?.propertyId;
  const router = useRouter();

  const handleCardClick = () => {
    if (!isRenter && closestBilling) {
      router.push(`/admin/bills?action=new&renterId=${closestBilling.renter.id}`);
    }
  };

  const [renters, setRenters] = useState<Renter[]>([]);
  const [loading, setLoading] = useState(true);

  // Fetch renters data
  useEffect(() => {
    async function fetchRenters() {
      try {
        const response = await GetAllRenters();
        if (response?.data) {
          setRenters(response.data);
        }
      } catch (error) {
        console.error("Failed to fetch renters for calendar", error);
      } finally {
        setLoading(false);
      }
    }
    fetchRenters();
  }, []);

  // Compute billing dates and remaining days
  const { closestBilling } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const calcList: { renter: Renter; days: number; date: Date }[] = [];

    // Filter renters if the user is a renter (only show their own property/renter info)
    const activeRenters = isRenter
      ? renters.filter((r) => r.propertyId === user.propertyId && r.active !== false)
      : renters.filter((r) => r.active !== false);

    activeRenters.forEach((renter) => {
      if (typeof renter.billing_day === "number") {
        let nextBillingDate = new Date(
          today.getFullYear(),
          today.getMonth(),
          renter.billing_day,
        );

        if (nextBillingDate < today) {
          nextBillingDate = new Date(
            today.getFullYear(),
            today.getMonth() + 1,
            renter.billing_day,
          );
        }

        const diffTime = nextBillingDate.getTime() - today.getTime();
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        calcList.push({ renter, days: diffDays, date: nextBillingDate });
      }
    });

    calcList.sort((a, b) => a.days - b.days);

    return {
      closestBilling: calcList.length > 0 ? calcList[0] : null,
    };
  }, [renters, isRenter, user?.propertyId]);

  return (
    <SidebarGroup className="px-3 pt-3 pb-4">
      {!loading &&
        (closestBilling ? (
          <div 
            onClick={handleCardClick}
            className={cn(
              "flex items-center justify-between p-3 rounded-[16px] bg-white/60 backdrop-blur-md border border-white/60 transition-colors shadow-sm",
              !isRenter ? "cursor-pointer hover:bg-white/80" : ""
            )}
          >
            <div className="flex items-center gap-3">
              <div className={cn(
                "flex h-9 w-9 items-center justify-center rounded-[12px]",
                closestBilling.days <= 3 ? "bg-red-50 text-red-500" : "bg-white text-zinc-500 shadow-sm"
              )}>
                {closestBilling.days <= 3 ? (
                  <AlertCircle size={16} strokeWidth={2.5} />
                ) : (
                  <CalendarClock size={16} strokeWidth={2.5} />
                )}
              </div>
              <div className="flex flex-col">
                <span className="text-[11px] font-medium text-zinc-500">
                  Next Invoice
                </span>
                <span className="text-sm font-semibold text-zinc-800 truncate">
                  {!isRenter && <span className="text-zinc-400 font-normal">{closestBilling.renter.name?.split(' ')[0] || "Renter"} • </span>}
                  {closestBilling.date.toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </span>
              </div>
            </div>
            
            <div className="flex flex-col items-end">
              <span className={cn(
                "text-base font-bold leading-none",
                closestBilling.days <= 3 ? "text-red-500" : "text-zinc-800"
              )}>
                {closestBilling.days}
              </span>
              <span className="text-[10px] font-medium text-zinc-400 mt-0.5">
                {closestBilling.days === 1 ? "Day" : "Days"} left
              </span>
            </div>
          </div>
        ) : (
          <NoData
            icon={Receipt}
            title="No billing schedule"
            description="Your next invoice date will appear once set up."
            className="py-8 px-4 bg-white/50 backdrop-blur-xl border border-white/60 rounded-[24px]"
          />
        ))}
    </SidebarGroup>
  );
}
