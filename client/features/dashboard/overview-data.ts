export type OverviewOrderStatus = "confirmed" | "pending" | "cancelled";

export type OverviewOrder = {
  id: string;
  tourId: string;
  departureId: string;
  createdAt: number;
  status: OverviewOrderStatus;
  guestCount: number;
};

export type OverviewDeparture = {
  id: string;
  tourId: string;
  departAt: number;
  capacity: number;
};

export type OverviewTransaction = {
  orderId: string;
  occurredAt: number;
  amount: number;
  kind: "payment" | "refund";
  status: "successful" | "pending";
};

export type OverviewInquiry = {
  tourId?: string;
  createdAt: number;
  status: "new" | "working" | "closed";
};

export type OverviewSampleData = {
  orders: OverviewOrder[];
  departures: OverviewDeparture[];
  tours: { id: string; title: { vi: string; en: string }; image: string }[];
  transactions: OverviewTransaction[];
  inquiries: OverviewInquiry[];
  customers: { createdAt: number }[];
};
