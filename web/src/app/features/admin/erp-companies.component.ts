import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AdminApi, ErpCompany } from '../../core/admin.api';
import { Feedback } from '../../core/feedback';

/** ERP companies that may add their distributors through the API. */
@Component({
  selector: 'pc-erp-companies',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <section class="page api-page">
      <h1>ERP companies</h1>
      <p class="muted">A company with a key can add its distributors and their retailers to MargWhatsapp B2B. Give a key only to a company you trust.</p>
      @if (fresh(); as c) {
        <div class="token-new" role="status">
          <strong>Copy the key for {{ c.name }} now</strong>
          <p class="muted small">You won't see it again. Send it only to the company's own developer.</p>
          <div class="token-copy"><input readonly [value]="c.key" aria-label="Key" (focus)="$any($event.target).select()" /><button class="btn primary" (click)="copy(c.key!)">{{ copied() ? 'Copied' : 'Copy' }}</button></div>
          <button class="link" (click)="fresh.set(null)">I've saved it</button>
        </div>
      } @else {
        <form class="token-form" (ngSubmit)="add()">
          <span><label for="company">Company or ERP name</label><input id="company" name="company" [(ngModel)]="name" maxlength="60" placeholder="e.g. Marg ERP, Busy, Tally" autocomplete="off" /></span>
          <button class="btn primary" [disabled]="fb.busy() || name.trim().length < 2">Make a key</button>
        </form>
        <p class="muted small">Chemists see this name on each reminder.</p>
      }
      @if (fb.message()) { <p class="status" [class.error]="fb.isError()" role="status">{{ fb.message() }}</p> }

      <h2>Companies</h2>
      <ul class="rows">
        @for (c of list(); track c.id) {
          <li class="row"><div><strong>{{ c.name }}</strong>&ngsp;<span class="muted small">key ends in {{ c.last4 }}</span>
            <p class="muted small">{{ c.distributors }} {{ c.distributors === 1 ? 'distributor' : 'distributors' }} added, {{ c.lastUsedAt ? 'last used ' + (c.lastUsedAt | date: 'd MMM, h:mm a') : 'key not used yet' }}</p></div>
            <span class="row-actions"><button class="link" [disabled]="fb.busy()" (click)="newKey(c)">New key</button><button class="link danger" [disabled]="fb.busy()" (click)="remove(c)">Remove</button></span></li>
        } @empty { <li class="row muted">{{ loaded() ? 'No companies yet.' : 'Loading…' }}</li> }
      </ul>
      <p class="api-share"><a class="btn" routerLink="/developers">Open the developer page</a></p>
    </section>
  `,
})
export class ErpCompaniesComponent implements OnInit {
  private readonly api = inject(AdminApi);
  protected readonly fb = new Feedback();
  protected readonly list = signal<ErpCompany[]>([]);
  protected readonly loaded = signal(false);
  protected readonly fresh = signal<ErpCompany | null>(null);
  protected readonly copied = signal(false);
  protected name = '';

  ngOnInit(): void { void this.run(async () => null); }

  protected add(): Promise<void> { return this.run(async () => { this.show(await this.api.addErpCompany(this.name.trim())); this.name = ''; return null; }); }
  protected async newKey(c: ErpCompany): Promise<void> {
    if (confirm(`Make a new key for ${c.name}? The old key stops at once. Distributors already added keep working.`))
      await this.run(async () => { this.show(await this.api.newErpKey(c.id)); return null; });
  }
  protected async remove(c: ErpCompany): Promise<void> {
    if (!confirm(`Remove ${c.name}? Its key and the tokens of all its ${c.distributors} distributors stop at once. The distributors stay on MargWhatsapp B2B.`)) return;
    await this.run(async () => { await this.api.removeErpCompany(c.id); if (this.fresh()?.id === c.id) this.fresh.set(null); return `${c.name} removed.`; });
  }
  protected copy(text: string): void { navigator.clipboard?.writeText(text).then(() => this.copied.set(true), () => {}); }

  private show(c: ErpCompany): void { this.copied.set(false); this.fresh.set(c); }
  private async run(work: () => Promise<string | null>): Promise<void> {
    this.fb.start();
    try { const said = await work(); this.list.set(await this.api.erpCompanies()); this.loaded.set(true); this.fb.ok(said); } catch (e) { this.fb.fail(e); }
  }
}
