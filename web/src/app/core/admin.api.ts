import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';

export interface DayRow { day: string; messages: number; orders: number; invoices: number; newBusinesses: number; }
export interface Overview {
  users: number; activeUsers7d: number; distributors: number; retailers: number; verified: number; pendingVerification: number; suspended: number;
  messagesToday: number; messages7d: number; ordersToday: number; ordersOpen: number;
  invoices30d: number; invoiceValue30d: number; outstanding: number; paymentsConfirmed30d: number;
  erpConnectorsActive: number; erpConnectorsOnline: number; aiDraftsToday: number; aiDraftsPlacedToday: number; openReports: number;
  last14Days: DayRow[];
}
export interface AdminBusiness {
  id: string; name: string; kind: string; gstin?: string; city?: string; verificationStatus: string; suspended: boolean;
  ownerName?: string; ownerPhone?: string; members: number; chats: number; orders30d: number; createdAt: string;
}
export interface ErpCompany { id: string; name: string; last4: string; createdAt: string; lastUsedAt?: string; distributors: number; /** Only right after making it. */ key?: string; }
export interface SignInPerson {
  userId: string; name?: string; phone: string; role: string; passwordSet: boolean; passwordChangedAt?: string;
  lastSignInAt?: string; lastWith?: string; devices: number; lockedMinutes?: number; staff: boolean;
}
export interface SignInOverview { people: SignInPerson[]; history: { action: string; person?: string; by?: string; at: string }[]; }
export interface SmsSettings { live: boolean; provider?: string; url?: string; headerName?: string; keyEnding?: string; successText?: string; keyUnreadable?: boolean; }
export interface PushState { on: boolean; projectId?: string; keyUnreadable: boolean; phones: number; myPhones: number; }
export interface PushTest { phones: number; sent: number; error?: string; }
export interface SmsTest { sent: boolean; status: number; answer: string; }

@Injectable({ providedIn: 'root' })
export class AdminApi {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/v1/admin`;

  erpCompanies() { return firstValueFrom(this.http.get<ErpCompany[]>(`${this.base}/erp-companies`)); }
  addErpCompany(name: string) { return firstValueFrom(this.http.post<ErpCompany>(`${this.base}/erp-companies`, { name })); }
  newErpKey(id: string) { return firstValueFrom(this.http.post<ErpCompany>(`${this.base}/erp-companies/${id}/key`, {})); }
  removeErpCompany(id: string) { return firstValueFrom(this.http.delete(`${this.base}/erp-companies/${id}`)); }
  push() { return firstValueFrom(this.http.get<PushState>(`${this.base}/push`)); }
  savePush(json: string) { return firstValueFrom(this.http.put<PushState>(`${this.base}/push`, { json })); }
  removePush() { return firstValueFrom(this.http.delete<PushState>(`${this.base}/push`)); }
  testPush() { return firstValueFrom(this.http.post<PushTest>(`${this.base}/push/test`, {})); }
  sms() { return firstValueFrom(this.http.get<SmsSettings>(`${this.base}/sms`)); }
  testSms(b: { url: string; headerName: string; key: string; successText: string; phone: string }) { return firstValueFrom(this.http.post<SmsTest>(`${this.base}/sms/test`, b)); }
  confirmSms(code: string) { return firstValueFrom(this.http.post<{ adminPhone?: string }>(`${this.base}/sms/confirm`, { code })); }
  signIn(businessId: string) { return firstValueFrom(this.http.get<SignInOverview>(`${this.base}/sign-in/${businessId}`)); }
  unlockPassword(businessId: string, userId: string) { return firstValueFrom(this.http.post(`${this.base}/sign-in/${businessId}/users/${userId}/unlock`, {})); }
  removePassword(businessId: string, userId: string) { return firstValueFrom(this.http.delete(`${this.base}/sign-in/${businessId}/users/${userId}/password`)); }
  signOutAll(businessId: string, userId: string) { return firstValueFrom(this.http.post(`${this.base}/sign-in/${businessId}/users/${userId}/sign-out`, {})); }
  overview() { return firstValueFrom(this.http.get<Overview>(`${this.base}/overview`)); }
  businesses(q: string, kind: string, status: string) {
    return firstValueFrom(this.http.get<AdminBusiness[]>(`${this.base}/businesses`, { params: { q, kind, status } }));
  }
  suspendBusiness(id: string, suspend: boolean, reason: string) {
    return firstValueFrom(this.http.post<void>(`${this.base}/businesses/${id}/suspension`, { suspend, reason }));
  }
}
