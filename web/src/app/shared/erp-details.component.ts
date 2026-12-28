import { HttpClient } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, OnInit, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { Feedback } from '../core/feedback';

interface ErpDetails {
  name?: string; phone?: string; gstin?: string; address?: { line1?: string; city?: string; state?: string; pincode?: string };
  erpId?: number; erpLicenceNo?: number; syncId?: string; branch?: string; email?: string; contactPerson?: string; businessType?: string;
  lat?: number; lng?: number; paymentValidity?: string; isActive: boolean;
}

/** What the ERP keeps about a business: licence number, sync ID, branch, contact, location, validity. On a page, or as a dialog. */
@Component({
  selector: 'pc-erp-details',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet],
  template: `
    @if (dialog()) { <dialog #dlg class="dialog erp-dialog" (close)="closed.emit()"><h2>{{ heading() }}</h2><ng-container [ngTemplateOutlet]="form" /></dialog> }
    @else { <h2>ERP details</h2><ng-container [ngTemplateOutlet]="form" /> }
    <ng-template #form>
      @if (d(); as d) {
        @if (dialog()) { <p class="muted small">{{ d.phone }}@if (d.gstin) {, GSTIN {{ d.gstin }}}</p> }
        <form class="grid-form" (ngSubmit)="save()">
          <fieldset [disabled]="fb.busy()">
            <div class="field"><label for="eLic">ERP licence number</label><input id="eLic" name="eLic" type="number" min="1" max="2147483647" step="1" [(ngModel)]="d.erpLicenceNo" /></div>
            <div class="field"><label for="eSync">Sync ID</label><input id="eSync" name="eSync" [(ngModel)]="d.syncId" maxlength="36" /></div>
            <div class="field"><label for="eId">ERP ID</label><input id="eId" name="eId" type="number" min="1" max="2147483647" step="1" [(ngModel)]="d.erpId" /></div>
            <div class="field"><label for="eBr">Branch</label><input id="eBr" name="eBr" [(ngModel)]="d.branch" maxlength="80" /></div>
            <div class="field"><label for="eCon">Contact person</label><input id="eCon" name="eCon" [(ngModel)]="d.contactPerson" maxlength="80" /></div>
            <div class="field"><label for="eMail">Email</label><input id="eMail" name="eMail" type="email" [(ngModel)]="d.email" maxlength="120" /></div>
            <div class="field"><label for="eType">Business type</label><input id="eType" name="eType" list="eTypes" [(ngModel)]="d.businessType" maxlength="40" />
              <datalist id="eTypes"><option value="Retailer"></option><option value="Wholesaler"></option><option value="Stockist"></option><option value="Hospital"></option><option value="C&amp;F agent"></option></datalist></div>
            @if (address()) {
              <div class="field"><label for="eAdr">Address</label><input id="eAdr" name="eAdr" [(ngModel)]="adr.line1" maxlength="200" /></div>
              <div class="field"><label for="eCity">City</label><input id="eCity" name="eCity" [(ngModel)]="adr.city" maxlength="80" /></div>
              <div class="field"><label for="eState">State</label><input id="eState" name="eState" [(ngModel)]="adr.state" maxlength="80" /></div>
              <div class="field"><label for="ePin">Pincode</label><input id="ePin" name="ePin" inputmode="numeric" [(ngModel)]="adr.pincode" maxlength="6" /></div>
            }
            <div class="field"><label for="eLat">Latitude</label><input id="eLat" name="eLat" type="number" step="any" min="-90" max="90" [(ngModel)]="d.lat" placeholder="26.449923" /></div>
            <div class="field"><label for="eLng">Longitude</label><input id="eLng" name="eLng" type="number" step="any" min="-180" max="180" [(ngModel)]="d.lng" placeholder="80.331874" /></div>
            @if (account()) {
              <div class="field"><label for="eVal">Payment valid till</label><input id="eVal" name="eVal" type="date" [(ngModel)]="d.paymentValidity" /></div>
              <label class="check"><input type="checkbox" name="eAct" [(ngModel)]="d.isActive" /> Active in the ERP</label>
            }
          </fieldset>
          @if (!account()) {
            <p class="muted small span-2">Payment valid till: {{ day(d.paymentValidity) }}. {{ d.isActive ? 'Active' : 'Not active' }} in the ERP. Your ERP company or MargWhatsapp B2B sets these.</p>
          }
          <div class="span-2 form-actions"><button class="btn primary" [disabled]="fb.busy()">Save ERP details</button>
            @if (dialog()) { <button type="button" class="btn" (click)="dlg()?.nativeElement?.close()">Close</button> }
            @if (fb.message()) { <span class="status" [class.error]="fb.isError()" role="status">{{ fb.message() }}</span> }</div>
        </form>
      } @else if (!fb.message()) { <p class="muted">Loading…</p> }
      @if (!d() && fb.message()) { <p class="status error" role="alert">{{ fb.message() }}</p>
        @if (dialog()) { <button type="button" class="btn" (click)="dlg()?.nativeElement?.close()">Close</button> } }
    </ng-template>
  `,
})
export class ErpDetailsComponent implements OnInit {
  private readonly http = inject(HttpClient);
  /** After /api/v1, for example "erp-details/{businessId}". */
  readonly path = input.required<string>();
  readonly dialog = input(false);
  readonly heading = input('ERP details');
  /** May change payment validity and active. */
  readonly account = input(false);
  readonly address = input(false);
  readonly closed = output<void>();
  protected readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');
  protected readonly d = signal<ErpDetails | null>(null);
  protected adr: NonNullable<ErpDetails['address']> = {};
  protected readonly fb = new Feedback();

  constructor() { effect(() => { const e = this.dlg()?.nativeElement; if (e && !e.open) e.showModal(); }); }

  async ngOnInit(): Promise<void> {
    try { this.fill(await firstValueFrom(this.http.get<ErpDetails>(this.url()))); } catch (e) { this.fb.fail(e); }
  }
  protected async save(): Promise<void> {
    const v = this.d()!;
    this.fb.start();
    try {
      this.fill(await firstValueFrom(this.http.put<ErpDetails>(this.url(), {
        erpId: v.erpId, erpLicenceNo: v.erpLicenceNo, syncId: v.syncId, branch: v.branch, email: v.email, contactPerson: v.contactPerson, businessType: v.businessType,
        lat: v.lat, lng: v.lng, ...(this.account() ? { paymentValidity: v.paymentValidity || null, isActive: v.isActive } : {}), ...(this.address() ? { address: this.adr } : {}),
      })));
      this.fb.ok('Saved.');
    } catch (e) { this.fb.fail(e); }
  }
  protected day(d?: string): string { return d ? new Date(d + 'T00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'not set'; }
  private url(): string { return `${environment.apiUrl}/api/v1/${this.path()}`; }
  private fill(v: ErpDetails): void { this.adr = { ...v.address }; this.d.set(v); }
}
