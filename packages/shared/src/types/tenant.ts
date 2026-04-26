export type SubscriptionPlan = "starter" | "professional" | "enterprise";
export type SubscriptionStatus = "trial" | "active" | "suspended" | "cancelled";

export interface Tenant {
  id: string;
  name: string;
  cui: string;
  regCom?: string;
  address?: string;
  county?: string;
  phone?: string;
  email: string;
  subscriptionPlan: SubscriptionPlan;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt?: string;
  stripeCustomerId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Store {
  id: string;
  tenantId: string;
  name: string;
  address?: string;
  county?: string;
  phone?: string;
  fiscalSerial?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Terminal {
  id: string;
  storeId: string;
  tenantId: string;
  name: string;
  printerType?: PrinterType;
  printerConfig?: PrinterConfig;
  isActive: boolean;
  lastSyncAt?: string;
  createdAt: string;
}

export type PrinterType = "datecs" | "tremol" | "custom" | "none";

export interface PrinterConfig {
  connection: "usb" | "serial" | "network";
  port?: string;
  baudRate?: number;
  host?: string;
  networkPort?: number;
}
