import { DatePipe } from '@angular/common';
import { Component, ElementRef, OnInit, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { AdminApi, SignInOverview, SignInPerson } from '../../core/admin.api';
import { Feedback } from '../../core/feedback';

/** Helps a distributor's or chemist's team sign in. Passwords themselves can't be shown: the server keeps only their hash. */
@Component({
  selector: 'pc-sign-in-help',
  standalone: true,
  imports: [DatePipe],
  template: `
    <dialog #dlg class="dialog signin-help" (close)="closed.emit()">
      <h2>Sign-in: {{ heading() }}</h2>
      <p class="muted small">Passwords are saved scrambled, so nobody can read them. If someone forgot theirs, "Forgot password?" on the sign-in page sends an OTP.</p>
      @if (fb.message()) { <p class="status" [class.error]="fb.isError()" role="status">{{ fb.message() }}</p> }
      @if (d(); as d) {
        <ul class="signin-people">
          @for (p of d.people; track p.userId) {
            <li>
              <div class="signin-who"><strong>{{ p.name || 'No name yet' }}</strong><span class="muted small signin-phone">{{ p.phone }}, {{ p.role }}</span>
                @if (p.lockedMinutes) { <span class="tag bad">Password locked, {{ wait(p.lockedMinutes) }} left</span> }</div>
              <dl>
                <div><dt>Password</dt><dd>@if (p.staff) { Admin, OTP only } @else if (p.passwordSet) { Set<span class="muted">, changed {{ p.passwordChangedAt | date: 'd MMM y' }}</span> } @else { Not set }</dd></div>
                <div><dt>Last sign-in</dt><dd>@if (p.lastSignInAt) { {{ p.lastSignInAt | date: 'd MMM y, h:mm a' }}<span class="muted">, by {{ p.lastWith === 'password' ? 'password' : 'OTP' }}</span> } @else { Never }</dd></div>
                <div><dt>Signed in on</dt><dd>{{ p.devices === 1 ? '1 device' : p.devices + ' devices' }}</dd></div>
              </dl>
              @if (!p.staff && (p.lockedMinutes || p.passwordSet || p.devices)) {
                <div class="row-actions start">
                  @if (p.lockedMinutes) { <button class="btn small" [disabled]="fb.busy()" (click)="unlock(p)">Unlock</button> }
                  @if (p.passwordSet) { <button class="btn small" [disabled]="fb.busy()" (click)="remove(p)">Remove password</button> }
                  @if (p.devices) { <button class="btn small" [disabled]="fb.busy()" (click)="signOut(p)">Sign out all devices</button> }
                </div>
              }
            </li>
          } @empty { <li class="muted">Nobody is in this team.</li> }
        </ul>
        @if (d.history.length) {
          <h3>What admins did</h3>
          <ul class="signin-history">@for (h of d.history; track $index) { <li>{{ said(h.action) }} {{ h.person }}<span class="muted">, {{ h.by }}, {{ h.at | date: 'd MMM y, h:mm a' }}</span></li> }</ul>
        }
      } @else if (!fb.message()) { <p class="muted">Loading…</p> }
      <div class="form-actions"><button type="button" class="btn" (click)="dlg.close()">Close</button></div>
    </dialog>
  `,
})
export class SignInHelpComponent implements OnInit {
  private readonly api = inject(AdminApi);
  readonly businessId = input.required<string>();
  readonly heading = input('');
  readonly closed = output<void>();
  protected readonly dlg = viewChild<ElementRef<HTMLDialogElement>>('dlg');
  protected readonly d = signal<SignInOverview | null>(null);
  protected readonly fb = new Feedback();

  constructor() { effect(() => { const e = this.dlg()?.nativeElement; if (e && !e.open) e.showModal(); }); }

  async ngOnInit(): Promise<void> {
    try { this.d.set(await this.api.signIn(this.businessId())); } catch (e) { this.fb.fail(e); }
  }

  protected unlock(p: SignInPerson): Promise<void> {
    return this.run(() => this.api.unlockPassword(this.businessId(), p.userId), `${this.name(p)} can try the password again now.`);
  }
  protected async remove(p: SignInPerson): Promise<void> {
    if (!confirm(`Remove the password of ${this.name(p)}? They sign in with an OTP and can set a new password. Devices already signed in stay signed in.`)) return;
    await this.run(() => this.api.removePassword(this.businessId(), p.userId), `Password of ${this.name(p)} removed. If someone else knew it, sign out all devices too.`);
  }
  protected async signOut(p: SignInPerson): Promise<void> {
    if (!confirm(`Sign out ${this.name(p)} on ${p.devices === 1 ? 'their device' : `all ${p.devices} devices`}? They can sign in again.`)) return;
    await this.run(() => this.api.signOutAll(this.businessId(), p.userId), `${this.name(p)} is signed out everywhere. Someone who left the business must also be removed from its team.`);
  }

  protected said(a: string): string {
    return ({ password_unlocked: 'Unlocked the password of', password_removed: 'Removed the password of', signed_out: 'Signed out' } as Record<string, string>)[a] ?? a;
  }
  protected wait(minutes: number): string { return minutes < 60 ? `${minutes} min` : `${Math.ceil(minutes / 60)} h`; }
  private name(p: SignInPerson): string { return p.name || p.phone; }

  private async run(act: () => Promise<unknown>, done: string): Promise<void> {
    this.fb.start();
    try {
      await act();
      this.d.set(await this.api.signIn(this.businessId()));
      this.fb.ok(done);
    } catch (e) { this.fb.fail(e); }
  }
}
