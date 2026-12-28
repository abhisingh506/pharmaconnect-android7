import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { IconComponent } from '../../shared/icon.component';
import { Router } from '@angular/router';
import { MeStore } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { parseConnect, pendingConnect } from '../../core/connect';
import { native } from '../../core/native';
import { Feedback } from '../../core/feedback';

@Component({
  selector: 'pc-login',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
    @if (isApp) {
      <main class="signin">
        @if (auth.offline()) {
          <div class="signin-body"><span class="signin-mark big" aria-hidden="true"></span><h1>No internet</h1>
            <p>You're still signed in. Check your connection and try again.</p></div>
          <footer><button class="btn primary lg" [disabled]="retrying()" (click)="retry()">{{ retrying() ? 'Trying…' : 'Try again' }}</button></footer>
        } @else if (step() === 'phone') {
          <form class="signin-form" (ngSubmit)="phone.length === 10 && next()">
            <div class="hero">
              <p class="hero-brand"><span class="signin-mark" aria-hidden="true"></span>MargWhatsapp B2B</p>
              <div class="scene" aria-hidden="true">
                <div class="say me"><b>Dolo 650</b> 30 strips<br /><b>Pan 40</b> 15 strips<i>✓✓</i></div>
                <div class="say them"><span class="bill"><pc-icon name="receipt" [size]="22" /></span><span>Bill ready<strong>₹4,280</strong></span></div>
                <div class="say me paid"><span class="tick"><pc-icon name="check" [size]="16" /></span>Paid by UPI<i>✓✓</i></div>
              </div>
            </div>
            <div class="signin-sheet">
              <h1>Order, bill, pay. All in one chat.</h1>
              <p lang="hi">ऑर्डर, बिल और पेमेंट, सब एक चैट में</p>
              <label class="signin-phone" [class.done]="phone.length === 10"><span>+91</span><input name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="Mobile number" aria-label="10-digit mobile number"
                [ngModel]="phone" (ngModelChange)="phone = digits($event)" />@if (phone.length === 10) { <pc-icon name="check" [size]="22" /> }</label>
              @if (byPassword()) {
                <label class="signin-phone signin-pass"><pc-icon name="lock" [size]="20" /><input name="password" [type]="show() ? 'text' : 'password'" autocomplete="current-password" maxlength="128" placeholder="Password" aria-label="Password" [(ngModel)]="password" />
                  <button type="button" class="link" (click)="show.set(!show())">{{ show() ? 'Hide' : 'Show' }}</button></label>
              }
              @if (fb.message()) { <p class="status" [class.error]="fb.isError()" role="alert">{{ fb.message() }}</p> }
              @if (byPassword()) {
                <button class="btn primary lg" [disabled]="fb.busy() || phone.length !== 10 || !password">{{ fb.busy() ? 'Signing in…' : 'Sign in' }}</button>
                <div class="signin-ways"><button type="button" class="link" [disabled]="fb.busy()" (click)="way(false)">Use OTP instead</button><button type="button" class="link" [disabled]="fb.busy() || phone.length !== 10" (click)="forgot()">Forgot password?</button></div>
              } @else {
                <button class="btn primary lg" [disabled]="fb.busy() || phone.length !== 10">{{ fb.busy() ? 'Sending…' : 'Get code' }}</button>
                @if (!joining) { <div class="signin-ways"><button type="button" class="link" [disabled]="fb.busy()" (click)="way(true)">Use password instead</button></div> }
              }
              @if (joining) { <p class="signin-join"><pc-icon name="check" [size]="18" />Next, we connect your distributor.</p> }
              @else if (!byPassword()) { <button type="button" class="btn lg" [disabled]="fb.busy()" (click)="scan()"><pc-icon name="qr" [size]="20" />Scan your distributor's QR</button> }
              <p class="fine">By continuing you agree to the Terms of Service and Privacy Policy.</p>
            </div>
          </form>
        } @else {
          <form class="signin-form code-step" (ngSubmit)="code.length === 6 && verify()">
            <header><button type="button" class="icon-btn" aria-label="Back" data-back (click)="changeNumber()"><pc-icon name="arrowLeft" [size]="24" /></button></header>
            <div class="signin-body">
              <span class="code-art" aria-hidden="true"><i></i><i></i><i></i></span>
              <h1>Enter the code</h1>
              @if (trialCode()) { <p>SMS is not on yet. For now the code is<br /><strong>{{ trialCode() }}</strong></p> } @else { <p>We sent 6 digits by SMS to<br /><strong>{{ maskedPhone() }}</strong></p> }
              <label class="signin-code" [class.bad]="fb.isError()"><span class="sr-only">6-digit code</span>
                <input name="code" type="tel" inputmode="numeric" autocomplete="one-time-code" maxlength="6" [ngModel]="code" (ngModelChange)="typeCode($event)" autofocus />
                <span class="boxes" aria-hidden="true">@for (i of [0, 1, 2, 3, 4, 5]; track i) { <b [class.now]="code.length === i" [class.full]="i < code.length">{{ code[i] }}</b> }</span></label>
              @if (fb.busy()) { <p role="status">Checking…</p> }
              @else if (trialCode() && code.length === 6) { <button class="btn primary lg">Continue</button> }
              @if (fb.message()) { <p class="status" [class.error]="fb.isError()" role="alert">{{ fb.message() }}</p> }
              <button type="button" class="link" [disabled]="resendIn() > 0 || fb.busy()" (click)="sendOtp()">{{ resendIn() > 0 ? 'Send again in ' + resendIn() + 's' : 'Send the code again' }}</button></div>
          </form>
        }
      </main>
    } @else {
    <main class="auth">
      <section class="auth-story" aria-hidden="true">
        <a class="brand on-dark"><span class="brand-mark"></span>MargWhatsapp B2B</a>
        <div class="auth-story-body">
          <h2 class="auth-headline">Orders, bills and payments with your trade partners, in one chat.</h2>
          <div class="story-chat">
            <div class="story-bubble">Dolo 650, 30 strips. Pan 40, 15 strips. Glycomet 500, 20.</div>
            <div class="story-slip">
              <div class="story-slip-head"><span>Order</span><strong>ORD-1042</strong></div>
              <ul>
                <li><span>DOLO 650 TAB</span><span>30 strip</span></li>
                <li><span>PAN 40 TAB</span><span>15 strip</span></li>
                <li><span>GLYCOMET 500 TAB</span><span>20 strip</span></li>
              </ul>
              <span class="stamp" data-tone="ok">Accepted</span>
            </div>
            <div class="story-bubble mine">Billed on invoice SB/2611. Dispatch by 4 pm.</div>
          </div>
          <ul class="story-points">
            <li><pc-icon name="shield" [size]="18" />Your distributor adds you, or you scan the QR on their bill</li>
            <li><pc-icon name="receipt" [size]="18" />Marg ERP invoices arrive in the chat by themselves</li>
            <li><pc-icon name="chat" [size]="18" />Order by photo, voice or text, in Hindi or English</li>
          </ul>
        </div>
      </section>

      <section class="auth-form">
        <div class="auth-panel">
          <a class="brand auth-brand-mobile"><span class="brand-mark" aria-hidden="true"></span>MargWhatsapp B2B</a>
          @if (auth.offline()) {
            <h1>No internet</h1>
            <p class="muted">You're still signed in. Check your connection and try again.</p>
            <button class="btn primary lg" [disabled]="retrying()" (click)="retry()">{{ retrying() ? 'Trying…' : 'Try again' }}</button>
          } @else if (step() === 'phone') {
            <h1>Sign in</h1>
            <div class="way-tabs" role="tablist" aria-label="How to sign in">
              <button type="button" role="tab" [class.on]="!byPassword()" [attr.aria-selected]="!byPassword()" (click)="way(false)">OTP</button>
              <button type="button" role="tab" [class.on]="byPassword()" [attr.aria-selected]="byPassword()" (click)="way(true)">Password</button>
            </div>
            <p class="muted">{{ byPassword() ? 'Enter your mobile number and password.' : "Enter your mobile number. We'll send you an OTP by SMS." }}</p>
            <form class="stack" (ngSubmit)="next()">
              <label for="phone">Mobile number</label>
              <div class="phone-field">
                <span aria-hidden="true">+91</span>
                <input id="phone" name="phone" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="10-digit number"
                       [ngModel]="phone" (ngModelChange)="phone = digits($event)" required autofocus />
              </div>
              <p class="field-hint" [class.ok]="phone.length === 10">{{ phone.length === 10 ? 'Looks good.' : phone.length + ' of 10 digits' }}</p>
              @if (byPassword()) {
                <label for="password">Password</label>
                <div class="pass-field"><input id="password" name="password" [type]="show() ? 'text' : 'password'" autocomplete="current-password" maxlength="128" [(ngModel)]="password" required />
                  <button type="button" class="link" (click)="show.set(!show())">{{ show() ? 'Hide' : 'Show' }}</button></div>
                <button class="btn primary lg" [disabled]="fb.busy() || phone.length !== 10 || !password">{{ fb.busy() ? 'Signing in…' : 'Sign in' }}</button>
                <button type="button" class="link" [disabled]="fb.busy() || phone.length !== 10" (click)="forgot()">Forgot it, or never set one? Get an OTP</button>
              } @else {
                <button class="btn primary lg" [disabled]="fb.busy() || phone.length !== 10">{{ fb.busy() ? 'Sending…' : 'Send code' }}</button>
              }
            </form>
          } @else {
            <h1>Enter the code</h1>
            <p class="muted">@if (trialCode()) {SMS is not on yet. For now the code is <strong>{{ trialCode() }}</strong>.} @else {We sent a 6-digit code to <strong>{{ maskedPhone() }}</strong>.}
              <button type="button" class="link" (click)="changeNumber()">Change number</button></p>
            <form class="stack" (ngSubmit)="verify()">
              <label for="code">One-time code</label>
              <input id="code" name="code" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6"
                     [ngModel]="code" (ngModelChange)="code = digits($event)" required autofocus />
              <button class="btn primary lg" [disabled]="fb.busy() || code.length !== 6">{{ fb.busy() ? 'Checking…' : 'Verify and sign in' }}</button>
              <button type="button" class="link" [disabled]="resendIn() > 0 || fb.busy()" (click)="sendOtp()">
                @if (resendIn() > 0) { Resend code in {{ resendIn() }}s } @else { Resend code }
              </button>
            </form>
          }

          @if (fb.message()) { <p class="status" [class.error]="fb.isError()" role="alert">{{ fb.message() }}</p> }

          @if (demo() && !auth.offline() && step() === 'phone') {
            <div class="demo-logins">
              <p class="small"><strong>Demo logins.</strong>&ngsp;<span class="muted">Pick one and the code 123456 is filled in for you.</span></p>
              <div class="demo-grid">
                @for (d of demoUsers; track d.phone) {
                  <button type="button" class="demo-pick" (click)="pickDemo(d.phone)" [disabled]="fb.busy()">
                    <strong>{{ d.name }}</strong><span>{{ d.role }}</span>
                  </button>
                }
              </div>
            </div>
          }
          <p class="fine">By continuing you agree to the Terms of Service and Privacy Policy.</p>
        </div>
      </section>
    </main>
    }
  `,
})
export class LoginComponent implements OnDestroy {
  protected readonly auth = inject(AuthService);
  private readonly store = inject(MeStore);
  private readonly router = inject(Router);
  protected readonly fb = new Feedback();
  protected readonly step = signal<'phone' | 'otp'>('phone');
  protected readonly maskedPhone = signal('');
  protected readonly resendIn = signal(0);
  protected readonly trialCode = signal<string | null>(null);
  /** Came here from a distributor's QR. */
  protected readonly joining = !!pendingConnect();
  /** Remembered on this device, because people sign in the same way each time. A new chemist from a QR has no password yet. */
  protected readonly byPassword = signal(!pendingConnect() && lastWay() === 'password');
  protected readonly show = signal(false);
  protected phone = '';
  protected code = '';
  protected password = '';
  /** Came through "Forgot password": after the code, choose a new one. */
  private newPassword = false;
  private timer?: ReturnType<typeof setInterval>;

  /** Demo logins, until the admin turns on SMS. */
  protected readonly demo = signal(false);
  protected readonly demoUsers = [
    { phone: '9999900001', name: 'Rajesh', role: 'Distributor, Marg connected' },
    { phone: '9999900003', name: 'Sunil', role: 'Chemist, Gupta Medical' },
    { phone: '9999900004', name: 'Neha', role: 'Chemist, order waiting' },
    { phone: '9999900011', name: 'Vikas', role: 'Salesman' },
    { phone: '9999900002', name: 'Anil', role: 'Distributor, no Marg' },
    { phone: '9999900006', name: 'Manoj', role: 'Second distributor' },
    { phone: '9999900005', name: 'Amit', role: 'Second chemist' },
    { phone: '9999900000', name: 'Admin', role: 'Platform admin' },
  ];
  private demoPicked = false;

  constructor() {
    if (environment.demo && !native())
      firstValueFrom(inject(HttpClient).get<{ live: boolean }>(`${environment.apiUrl}/api/v1/auth/options`)).then(o => this.demo.set(!o.live), () => {});
  }

  protected pickDemo(phone: string): void {
    this.phone = phone;
    this.demoPicked = true;
    this.sendOtp();
  }

  protected readonly isApp = !!native();
  protected typeCode(v: string): void {
    const before = this.code;
    this.code = this.digits(v).slice(0, 6);
    if (this.code.length === 6 && before !== this.code && !this.fb.busy()) this.verify();
  }

  protected digits(v: string): string { return (v ?? '').replace(/\D/g, ''); }

  protected way(password: boolean): void { this.byPassword.set(password); this.password = ''; this.newPassword = false; this.fb.ok(); }
  protected next(): void { if (this.byPassword()) this.passwordLogin(); else this.sendOtp(); }
  protected forgot(): void { this.newPassword = true; this.sendOtp(); }

  private passwordLogin(): void {
    this.fb.start();
    this.auth.passwordLogin(this.phone, this.password).subscribe({ next: () => void this.enter('password'), error: e => { this.password = ''; this.fb.fail(e); } });
  }

  protected sendOtp(): void {
    this.fb.start();
    this.auth.requestOtp(this.phone).subscribe({
      next: r => {
        this.maskedPhone.set(r.phone);
        this.step.set('otp');
        this.trialCode.set(r.trialCode ?? null);
        this.code = r.trialCode ?? (this.demoPicked ? '123456' : '');
        this.demoPicked = false;
        this.startCountdown(r.resendAfterSeconds);
        this.fb.ok();
      },
      error: e => this.fb.fail(e),
    });
  }

  protected verify(): void {
    this.fb.start();
    this.auth.verifyOtp(this.phone, this.code).subscribe({
      next: () => void this.enter('code'),
      error: e => this.fb.fail(e),
    });
  }

  private async enter(way: 'code' | 'password'): Promise<void> {
    try { localStorage.setItem('signin-way', this.newPassword ? 'password' : way); } catch { /* private window */ }
    this.password = '';
    const me = await this.store.load();
    const target = me.needsProfile ? '/settings/profile' : this.newPassword ? '/settings/password'
      : me.memberships.length ? (this.isApp ? '/chats' : '/') : me.platformRole === 'admin' ? '/admin' : '/business/new';
    await this.router.navigate([target], { queryParams: me.needsProfile ? { welcome: 1 } : {} });
  }

  /** A new chemist starts with the QR on the bill, before typing anything. */
  protected async scan(): Promise<void> {
    this.fb.ok();
    try {
      const text = await native()!.scanQr();
      if (!text) return;
      const l = parseConnect(text);
      if (l) await this.router.navigate(['/d', l.code], { queryParams: l.party ? { p: l.party } : {} });
      else this.fb.failText("That isn't a MargWhatsapp B2B code. Look for the QR marked MargWhatsapp B2B on the bill, not the UPI one.");
    } catch { this.fb.failText('The camera could not open. Allow camera access in your phone settings.'); }
  }

  protected readonly retrying = signal(false);
  protected async retry(): Promise<void> {
    this.retrying.set(true);
    await this.auth.tryRestoreSession();
    this.retrying.set(false);
    if (this.auth.isLoggedIn()) await this.router.navigateByUrl(this.isApp ? '/chats' : '/');
  }

  protected changeNumber(): void {
    this.step.set('phone');
    this.newPassword = false;
    this.fb.ok();
  }

  private startCountdown(seconds: number): void {
    clearInterval(this.timer);
    this.resendIn.set(seconds);
    this.timer = setInterval(() => {
      this.resendIn.update(s => Math.max(0, s - 1));
      if (this.resendIn() === 0) clearInterval(this.timer);
    }, 1000);
  }

  ngOnDestroy(): void { clearInterval(this.timer); }
}

function lastWay(): string | null { try { return localStorage.getItem('signin-way'); } catch { return null; } }
