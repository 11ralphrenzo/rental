'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { GetAllProperties } from "@/services/property-service";
import { GetAllBills } from "@/services/bills-service";
import { GetAllRenters } from "@/services/renter-service";
import { Property } from "@/models/property";
import { Bill } from "@/models/bill";
import { Renter } from "@/models/renter";
import { format, isThisMonth } from "date-fns";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip } from 'recharts';
import {
  TrendingUp,
  Building2,
  Users,
  AlertCircle,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  Wallet,
  Home,
  Receipt
} from 'lucide-react';

export default function AdminDashboardV2() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [renters, setRenters] = useState<Renter[]>([]);

  useEffect(() => {
    GetAllProperties().then(res => setProperties(res.data)).catch(console.error);
    GetAllBills().then(res => setBills(res.data)).catch(console.error);
    GetAllRenters().then(res => setRenters(res.data)).catch(console.error);
  }, []);

  // --- Derived Metrics ---
  const occupiedProps = properties.filter(p => p.status === 'Occupied');
  const expectedMonthlyRevenue = occupiedProps.reduce((acc, p) => acc + (p.monthly || 0), 0);
  const occupancyRate = properties.length > 0 ? (occupiedProps.length / properties.length) * 100 : 0;

  const paidBills = bills.filter(b => b.status === 'paid');
  const overdueBills = bills.filter(b => b.status === 'overdue');
  const pendingBills = bills.filter(b => b.status === 'pending');

  const totalCollected = paidBills.reduce((acc, b) => acc + (b.total || 0), 0);

  const pieData = [
    { name: 'Occupied', value: occupiedProps.length, color: '#10b981' },
    { name: 'Available', value: properties.filter(p => p.status === 'Available').length, color: '#3b82f6' },
    { name: 'Maintenance', value: properties.filter(p => p.status === 'Maintenance').length, color: '#f59e0b' },
  ].filter(d => d.value > 0);

  return (
    <div className="min-h-screen bg-[#eaebed] text-zinc-900 font-sans p-4 md:p-8 antialiased selection:bg-purple-100 selection:text-purple-700 space-y-8">
      <div className="max-w-[1520px] mx-auto space-y-8">
        
        {/* Header / Title */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 px-2">
          <div>
            <h1 className="text-3xl font-black tracking-tight text-zinc-900">Portfolio Overview</h1>
            <p className="text-sm text-zinc-500 font-medium mt-1">Here's what's happening with your properties today.</p>
          </div>
          <div className="flex items-center gap-3 bg-white/70 backdrop-blur-md px-4 py-2 rounded-full border border-white/60 shadow-sm">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
            </span>
            <span className="text-xs font-bold text-zinc-600 uppercase tracking-wider">Live Sync Active</span>
          </div>
        </div>

        {/* --- Top Metrics Bento Grid --- */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Revenue Card */}
          <div className="bg-white/80 backdrop-blur-xl border border-white/80 rounded-[24px] p-6 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] hover:shadow-[0_12px_40px_-4px_rgba(0,0,0,0.06)] transition-all duration-300 group overflow-hidden relative">
            <div className="absolute top-0 right-0 -mr-8 -mt-8 w-32 h-32 bg-purple-500/10 rounded-full blur-2xl group-hover:bg-purple-500/20 transition-all duration-500" />
            <div className="flex items-center justify-between mb-4 relative z-10">
              <div className="w-10 h-10 rounded-2xl bg-purple-100 text-purple-600 flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <span className="flex items-center gap-1 text-[11px] font-bold text-purple-600 bg-purple-50 px-2.5 py-1 rounded-full">
                <TrendingUp className="w-3 h-3" /> Monthly
              </span>
            </div>
            <p className="text-[13px] font-bold text-zinc-500 mb-1 relative z-10">Expected Revenue</p>
            <h3 className="text-3xl font-black text-zinc-900 tracking-tight relative z-10">₱{expectedMonthlyRevenue.toLocaleString()}</h3>
          </div>

          {/* Collection Status */}
          <div className="bg-white/80 backdrop-blur-xl border border-white/80 rounded-[24px] p-6 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] hover:shadow-[0_12px_40px_-4px_rgba(0,0,0,0.06)] transition-all duration-300 group">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-bold text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-full border border-zinc-200/50">
                Total Collected
              </span>
            </div>
            <p className="text-[13px] font-bold text-zinc-500 mb-1">Paid Invoices (All Time)</p>
            <div className="flex items-end gap-3">
              <h3 className="text-3xl font-black text-zinc-900 tracking-tight">₱{totalCollected.toLocaleString()}</h3>
              <p className="text-sm font-semibold text-emerald-600 mb-1">{paidBills.length} Bills</p>
            </div>
          </div>

          {/* Occupancy Rate */}
          <div className="bg-white/80 backdrop-blur-xl border border-white/80 rounded-[24px] p-6 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] hover:shadow-[0_12px_40px_-4px_rgba(0,0,0,0.06)] transition-all duration-300 group">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <span className="text-[11px] font-bold text-blue-600 bg-blue-50 px-2.5 py-1 rounded-full">
                {occupiedProps.length} / {properties.length} Leased
              </span>
            </div>
            <p className="text-[13px] font-bold text-zinc-500 mb-1">Occupancy Rate</p>
            <div className="flex items-center gap-4">
              <h3 className="text-3xl font-black text-zinc-900 tracking-tight">{occupancyRate.toFixed(0)}%</h3>
              <div className="flex-1 h-2 bg-zinc-100 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-blue-500 rounded-full transition-all duration-1000 ease-out" 
                  style={{ width: `${occupancyRate}%` }}
                />
              </div>
            </div>
          </div>

          {/* Alerts / Overdue */}
          <div className="bg-white/80 backdrop-blur-xl border border-white/80 rounded-[24px] p-6 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] hover:shadow-[0_12px_40px_-4px_rgba(0,0,0,0.06)] transition-all duration-300 group">
            <div className="flex items-center justify-between mb-4">
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${overdueBills.length > 0 ? 'bg-red-100 text-red-600' : 'bg-zinc-100 text-zinc-400'}`}>
                <AlertCircle className="w-5 h-5" />
              </div>
              <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${overdueBills.length > 0 ? 'text-red-600 bg-red-50' : 'text-zinc-500 bg-zinc-100 border border-zinc-200/50'}`}>
                Action Needed
              </span>
            </div>
            <p className="text-[13px] font-bold text-zinc-500 mb-1">Overdue Invoices</p>
            <div className="flex items-end gap-2">
              <h3 className={`text-3xl font-black tracking-tight ${overdueBills.length > 0 ? 'text-red-600' : 'text-zinc-900'}`}>
                {overdueBills.length}
              </h3>
              <p className="text-sm font-medium text-zinc-400 mb-1">Requiring follow-up</p>
            </div>
          </div>
        </div>

        {/* --- Middle Section: Invoices & Chart --- */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Table */}
          <div className="lg:col-span-2 bg-white/80 backdrop-blur-xl border border-white/80 rounded-[28px] p-6 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center">
                  <Receipt className="w-4 h-4 text-zinc-600" />
                </div>
                <h3 className="text-lg font-bold text-zinc-900 tracking-tight">Recent Invoices</h3>
              </div>
              <button className="text-sm font-semibold text-purple-600 hover:text-purple-700 transition-colors flex items-center gap-1 group">
                View All <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </button>
            </div>

            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-100 text-[11px] font-extrabold text-zinc-400 uppercase tracking-widest">
                    <th className="pb-4 pl-2 font-medium">Tenant</th>
                    <th className="pb-4 font-medium">Unit</th>
                    <th className="pb-4 font-medium">Amount</th>
                    <th className="pb-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-50/80 text-sm font-medium text-zinc-700">
                  {bills.slice(0, 5).map((bill) => {
                    const statusStr = bill.status?.toString().toLowerCase() || 'unknown';
                    let statusStyle = 'bg-zinc-100 text-zinc-600';
                    let dotColor = 'bg-zinc-400';
                    if (statusStr === 'paid') { statusStyle = 'bg-emerald-50 text-emerald-700'; dotColor = 'bg-emerald-500'; }
                    if (statusStr === 'pending') { statusStyle = 'bg-amber-50 text-amber-700'; dotColor = 'bg-amber-500'; }
                    if (statusStr === 'overdue') { statusStyle = 'bg-red-50 text-red-700'; dotColor = 'bg-red-500'; }

                    return (
                      <tr key={bill.id} className="hover:bg-zinc-50/50 transition-colors group">
                        <td className="py-4 pl-2">
                          <div className="flex items-center gap-3">
                            <img src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${bill.renterId}`} alt="avatar" className="w-8 h-8 rounded-full object-cover bg-zinc-100 ring-2 ring-white shadow-sm" />
                            <div>
                              <p className="font-bold text-zinc-900 group-hover:text-purple-600 transition-colors">{bill.renter?.name || 'Unknown'}</p>
                              <p className="text-[11px] text-zinc-400 font-medium">Due {bill.month ? format(new Date(bill.month), 'MMM dd') : 'N/A'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 text-zinc-600 font-semibold">{bill.renter?.property?.name || '--'}</td>
                        <td className="py-4 font-bold text-zinc-900">₱{bill.total?.toLocaleString() || 0}</td>
                        <td className="py-4">
                          <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold capitalize ${statusStyle}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                            {bill.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                  {bills.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-zinc-400 text-sm font-medium">
                        No invoices generated yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Chart */}
          <div className="lg:col-span-1 bg-white/80 backdrop-blur-xl border border-white/80 rounded-[28px] p-6 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)] flex flex-col">
            <h3 className="text-lg font-bold text-zinc-900 tracking-tight mb-2">Portfolio Snapshot</h3>
            <p className="text-xs text-zinc-500 font-medium mb-6">Current property statuses.</p>
            
            <div className="flex-1 flex items-center justify-center min-h-[200px] relative">
              {pieData.length > 0 ? (
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={80}
                      paddingAngle={5}
                      dataKey="value"
                      stroke="none"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <RechartsTooltip 
                      contentStyle={{ borderRadius: '16px', border: 'none', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', fontWeight: 'bold', fontSize: '12px' }}
                      itemStyle={{ color: '#18181b' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="text-sm font-medium text-zinc-400">No property data.</div>
              )}
              {pieData.length > 0 && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none flex-col">
                  <span className="text-3xl font-black text-zinc-900">{properties.length}</span>
                  <span className="text-[10px] uppercase font-bold text-zinc-400 tracking-wider">Total</span>
                </div>
              )}
            </div>

            <div className="mt-4 space-y-3">
              {pieData.map(d => (
                <div key={d.name} className="flex items-center justify-between text-sm font-medium">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: d.color }} />
                    <span className="text-zinc-600">{d.name}</span>
                  </div>
                  <span className="font-bold text-zinc-900">{d.value}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* --- Bottom Section: Property Pods --- */}
        <div className="bg-white/80 backdrop-blur-xl border border-white/80 rounded-[28px] p-6 shadow-[0_8px_30px_-4px_rgba(0,0,0,0.04)]">
           <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center">
                  <Home className="w-4 h-4 text-zinc-600" />
                </div>
                <h3 className="text-lg font-bold text-zinc-900 tracking-tight">Active Properties</h3>
              </div>
              <span className="px-3 py-1 bg-purple-50 text-purple-600 text-[11px] font-bold rounded-full border border-purple-100">
                {properties.length} Managed Units
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {properties.map((prop) => {
                let statusDot = 'bg-zinc-400';
                if (prop.status === 'Occupied') statusDot = 'bg-emerald-500';
                if (prop.status === 'Available') statusDot = 'bg-blue-500';
                if (prop.status === 'Maintenance') statusDot = 'bg-amber-500';

                return (
                  <div key={prop.id} className="group relative bg-zinc-50 hover:bg-white border border-zinc-200/60 hover:border-purple-200 rounded-[20px] p-4 transition-all duration-300 hover:shadow-[0_8px_30px_-4px_rgba(147,51,234,0.12)] cursor-pointer">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-[10px] font-black uppercase tracking-widest text-zinc-400 group-hover:text-purple-400 transition-colors">
                        #{prop.id.substring(0,6)}
                      </span>
                      <div className={`w-2 h-2 rounded-full shadow-sm ${statusDot}`} />
                    </div>
                    <h4 className="text-sm font-bold text-zinc-900 truncate mb-1">{prop.name}</h4>
                    <p className="text-[11px] text-zinc-500 font-medium mb-4">{prop.type || 'Unit'}</p>
                    <div className="flex items-end justify-between pt-3 border-t border-zinc-200/60">
                      <div>
                        <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-wide mb-0.5">Rate</p>
                        <p className="text-sm font-black text-zinc-900">₱{prop.monthly?.toLocaleString() || 0}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
              {properties.length === 0 && (
                 <div className="col-span-full py-10 text-center text-zinc-400 text-sm font-medium">
                   No properties found in your portfolio.
                 </div>
              )}
            </div>
        </div>

      </div>
    </div>
  );
}
