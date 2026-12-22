import api from "@/lib/axios";
import { Connection, MainBill, MeterReading } from "@/models/connection";

export const GetAllConnections = () => api.get<Connection[]>("/connections");
export const SaveConnection = (data: Partial<Connection>) => api.post<Connection>("/connections", data);
export const UpdateConnection = (data: Partial<Connection>) => api.put<Connection>("/connections", data);
export const DeleteConnection = (id: string) => api.delete<boolean>(`/connections/${id}`);

export const GetAllMainBills = () => api.get<MainBill[]>("/main-bills");
export const SaveMainBill = (data: Partial<MainBill>) => api.post<MainBill>("/main-bills", data);
export const UpdateMainBill = (data: Partial<MainBill>) => api.put<MainBill>("/main-bills", data);
export const DeleteMainBill = (id: string) => api.delete<boolean>(`/main-bills/${id}`);

export const GetAllReadings = () => api.get<MeterReading[]>("/readings");
export const SaveReadings = (data: {
  connectionId: string;
  dateKey: string;
  date: string;
  periodFrom?: string;
  readings: { propertyId: string; value: number; previousValue?: number }[];
}) => api.post<MeterReading[]>("/readings", data);
export const DeleteReading = (id: string) => api.delete<boolean>(`/readings/${encodeURIComponent(id)}`);
