import api from "@/lib/axios";
import { Bill } from "@/models/bill";
import { BillStatus } from "@/lib/enum";

export const GetAllBills = () => api.get<Bill[]>("/bills");

export const SaveBill = (data: Bill) => api.post<Bill>("/bills", data);

export const UpdateBill = (data: Bill) => api.put<Bill>("/bills", data);

export const DeleteBill = (id: string) => api.delete<boolean>(`/bills/${id}`);

export const UpdateBillStatus = (id: string, status: BillStatus) =>
  api.patch<{ id: string; status: BillStatus }>(`/bills/${id}`, { status });
