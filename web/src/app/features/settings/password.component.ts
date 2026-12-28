import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MeStore } from '../../core/api.service';
import { Feedback } from '../../core/feedback';
import { OtpRequested } from '../../core/models';

interface PasswordStatus { set: boolean; changedAt?: string; allowed: boolean; }

/** A password as a second way to sign in. Setting one needs a code sent to the person's own phone. */
@Component({
  selector: 'pc-password',
  standalone: true,
  imports: [DatePipe, FormsModule],
  template: `
    <section class="page narrow">
      <h1>Password</h1>
      @if (now(); as n) {
        @if (!n.allowed) {
          <p class="muted">{{ store.me()?.platformRole ? 'Admins always sign in with a one-time code, so this account has no password.' : 'Passwords can be used once sign-in codes go out by SMS.' }}</p>
        } @else {
          <p class="muted">{{ n.set ? 'You can sign in with a password or a one-time code.' : 'Set a password to sign in without waiting for an SMS. The one-time code keeps working too.' }}</p>
          @if (n.set) { <p class="muted small">Last changed {{ n.changedAt | date: 'd MMM y, h:mm a' }}.</p> }
          @if (!sentTo()) {
            <button class="btn primary" [disabled]="fb.busy()" (click)="send()">{{ fb.busy() ? 'Sending…' : n.set ? 'Change password' : 'Set a password' }}</button>
            <p class="muted small">We first send a code to {{ store.me()?.phone }}.</p>
            @if (n.set) { <button class="link danger" [disabled]="fb.busy()" (click)="remove()">Remove password</button> }
          } @else {
            <form class="stack" (ngSubmit)="save()">
              <input type="text" name="username" autocomplete="username" class="sr-only" tabindex="-1" aria-hidden="true" [value]="store.me()?.phone ?? ''" readonly />
              <label for="pCode">Code sent to {{ sentTo() }}</label>
              <input id="pCode" name="code" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" [ngModel]="code" (ngModelChange)="code = digits($event)" />
              <label for="pNew">New password</label>
              <div class="pass-field"><input id="pNew" name="new" [type]="show() ? 'text' : 'password'" autocomplete="new-password" maxlength="128" [(ngModel)]="password" />
                <button type="button" class="link" (click)="show.set(!show())">{{ show() ? 'Hide' : 'Show' }}</button></div>
              <p class="field-hint" [class.ok]="password.length >= 8">At least 8 characters, with letters. Not your mobile number.</p>
              @if (n.set) { <p class="muted small">Your other devices are signed out when you change it.</p> }
              <div class="form-actions"><button class="btn primary" [disabled]="fb.busy() || code.length !== 6 || password.length < 8">{{ fb.busy() ? 'Saving…' : 'Save password' }}</button>
                <button type="button" class="btn" (click)="cancel()">Cancel</button></div>
            </form>
          }
        }
      } @else if (!fb.message()) { <p class="muted">Loading…</p> }
      @if (fb.message()) { <p class="status" [class.error]="fb.isError()" role="status">{{ fb.message() }}</p> }
    </section>
  `,
})
export class PasswordComponent implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/api/v1/me/password`;
  protected readonly store = inject(MeStore);
  protected readonly fb = new Feedback();
  protected readonly now = signal<PasswordStatus | null>(null);
  protected readonly sentTo = signal<string | null>(null);
  protected readonly show = signal(false);
  protected code = '';
  protected password = '';

  async ngOnInit(): Promise<void> {
    try { if (!this.store.me()) await this.store.load(); await this.load(); } catch (e) { this.fb.fail(e); }
  }
  protected digits(v: string): string { return (v ?? '').replace(/\D/g, ''); }

  protected send(): Promise<void> {
    return this.run(async () => { const r = await firstValueFrom(this.http.post<OtpRequested>(`${this.base}/code`, {})); this.code = ''; this.password = ''; this.sentTo.set(r.phone); return null; });
  }
  protected save(): Promise<void> {
    return this.run(async () => { await firstValueFrom(this.http.put(this.base, { code: this.code, password: this.password })); this.cancel(); await this.load(); return 'Password saved. Use it with your mobile number next time.'; });
  }
  protected async remove(): Promise<void> {
    if (confirm('Remove your password? You then sign in only with a one-time code.'))
      await this.run(async () => { await firstValueFrom(this.http.delete(this.base)); await this.load(); return 'Password removed.'; });
  }
  protected cancel(): void { this.sentTo.set(null); this.code = ''; this.password = ''; this.show.set(false); this.fb.ok(); }

  private async load(): Promise<void> { this.now.set(await firstValueFrom(this.http.get<PasswordStatus>(this.base))); }
  private async run(work: () => Promise<string | null>): Promise<void> { this.fb.start(); try { this.fb.ok(await work()); } catch (e) { this.fb.fail(e); } }
}
