import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApi, SmsSettings, SmsTest } from '../../core/admin.api';
import { AuthService } from '../../core/auth.service';
import { Feedback } from '../../core/feedback';

/** The SMS service for sign-in codes. Nothing is saved until a code sent with these settings was typed in. */
@Component({
  selector: 'pc-sms',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="page api-page sms-page">
      <h1>SMS and sign-in</h1>
      @if (now(); as n) {
        @if (step() === 'done') { } @else if (n.live) { <p class="sms-state ok"><strong>SMS is on.</strong>&ngsp;Everyone signs in with a code sent to their own mobile number.</p> }
        @else { <p class="sms-state"><strong>SMS is off.</strong>&ngsp;Anyone who knows a mobile number can sign in with 123456. Turn SMS on before real customers use the app.</p> }
        @if (n.keyUnreadable) { <p class="status error" role="alert">The saved key can't be read any more, because the server's signing key changed. Codes are not being sent. Enter the settings again.</p> }

        @if (step() === 'form') {
          <form class="stack sms-form" (ngSubmit)="test()">
            <label for="sUrl">Address of the SMS service</label>
            <textarea id="sUrl" name="url" rows="3" class="fmt-url" maxlength="500" spellcheck="false" [(ngModel)]="f.url"></textarea>
            <p class="muted small">{{ '{mobile}' }} becomes the 10-digit number and {{ '{otp}' }} the 6-digit code. The address is called with POST.</p>
            <label for="sHead">Name of the key's header</label>
            <input id="sHead" name="head" maxlength="60" spellcheck="false" autocapitalize="off" [(ngModel)]="f.headerName" />
            <label for="sKey">API key</label>
            <input id="sKey" name="key" type="password" autocomplete="off" maxlength="300" [(ngModel)]="f.key" [placeholder]="n.provider === 'gateway' && !n.keyUnreadable ? 'Saved' + (n.keyEnding ? ', ends in ' + n.keyEnding : '') + '. Leave empty to keep it' : ''" />
            <label for="sOk">Text in a successful answer <span class="muted">(optional)</span></label>
            <input id="sOk" name="ok" maxlength="100" [(ngModel)]="f.successText" />
            <p class="muted small">Fill this in if the service answers "200 OK" even when it did not send the SMS.</p>
            <label for="sPhone">{{ n.live ? 'Send a test code to' : 'Your own mobile number' }}</label>
            <div class="phone-field"><span aria-hidden="true">+91</span><input id="sPhone" name="phone" inputmode="numeric" maxlength="10" placeholder="10-digit number" [ngModel]="f.phone" (ngModelChange)="f.phone = digits($event)" /></div>
            @if (!n.live) { <p class="muted small">This number becomes the admin. You sign in with it from then on.</p> }
            <button class="btn primary" [disabled]="fb.busy() || f.phone.length !== 10 || !f.url.trim() || !f.headerName.trim()">{{ fb.busy() ? 'Sending…' : 'Send a test code' }}</button>
          </form>
        } @else if (step() === 'code') {
          <form class="stack sms-form" (ngSubmit)="confirm()">
            <label for="sCode">Code sent to +91 {{ f.phone }}</label>
            <input id="sCode" name="code" class="otp" inputmode="numeric" autocomplete="one-time-code" maxlength="6" [ngModel]="code" (ngModelChange)="code = digits($event)" />
            @if (!n.live) {
              <div class="sms-what"><strong>When you turn SMS on</strong><ul>
                <li>123456 and the demo logins stop working.</li>
                <li>Everyone is signed out, you too, and signs in again with an SMS code.</li>
                <li>+91 {{ f.phone }} is the admin.</li></ul></div>
            }
            <button class="btn primary" [disabled]="fb.busy() || code.length !== 6">{{ fb.busy() ? 'Checking…' : n.live ? 'Save settings' : 'Turn on SMS' }}</button>
            <button type="button" class="link" (click)="back()">The SMS didn't come. Change the settings</button>
          </form>
        } @else {
          <div class="sms-what" role="status"><strong>SMS is on</strong><p>Sign in again with {{ boss() }}. That number is the admin now.</p></div>
          <button class="btn primary" (click)="leave()">Sign in</button>
        }
        @if (answer(); as a) {
          <p class="small sms-answer"><strong>{{ a.sent ? 'The service accepted it.' : 'The service did not accept it.' }}</strong> {{ a.status ? 'Status ' + a.status : '' }}@if (a.answer) {<code>{{ a.answer }}</code>}</p>
        }
      } @else if (!fb.message()) { <p class="muted">Loading…</p> }
      @if (fb.message()) { <p class="status" [class.error]="fb.isError()" role="status">{{ fb.message() }}</p> }
    </section>
  `,
})
export class SmsComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly auth = inject(AuthService);
  protected readonly fb = new Feedback();
  protected readonly now = signal<SmsSettings | null>(null);
  protected readonly step = signal<'form' | 'code' | 'done'>('form');
  protected readonly answer = signal<SmsTest | null>(null);
  protected readonly boss = signal('');
  protected code = '';
  protected f = { url: 'https://erp2erp.margerp.com/api/DataSync/SendOTP?mobileNumber={mobile}&otp={otp}', headerName: 'OTPAPIKey', key: '', successText: '', phone: '' };

  async ngOnInit(): Promise<void> { try { await this.load(); } catch (e) { this.fb.fail(e); } }

  protected digits(v: string): string { return (v ?? '').replace(/\D/g, ''); }

  protected async test(): Promise<void> {
    this.fb.start(); this.answer.set(null);
    try {
      const a = await this.api.testSms(this.f);
      this.answer.set(a); this.fb.ok();
      if (a.sent) { this.code = ''; this.step.set('code'); }
    } catch (e) { this.fb.fail(e); }
  }

  protected async confirm(): Promise<void> {
    this.fb.start();
    try {
      const r = await this.api.confirmSms(this.code);
      this.answer.set(null); this.f.key = '';
      if (r.adminPhone) { this.boss.set(r.adminPhone); this.step.set('done'); this.fb.ok(); return; }
      await this.load(); this.step.set('form'); this.fb.ok('Saved. Codes now go out with these settings.');
    } catch (e) { this.fb.fail(e); }
  }

  protected back(): void { this.step.set('form'); this.fb.ok(); }
  protected leave(): void { this.auth.clearSession(); }

  private async load(): Promise<void> {
    const n = await this.api.sms();
    if (n.url) Object.assign(this.f, { url: n.url, headerName: n.headerName, successText: n.successText ?? '' });
    this.now.set(n);
  }
}
