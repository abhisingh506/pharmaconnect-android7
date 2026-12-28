import { Component, OnInit, inject, signal } from '@angular/core';
import { AdminApi, PushState } from '../../core/admin.api';
import { Feedback } from '../../core/feedback';

/** The Firebase key for notifications. The server saves it only after Google has accepted it, and never shows it again. */
@Component({
  selector: 'pc-push',
  standalone: true,
  template: `
    <section class="page api-page sms-page">
      <h1>Notifications</h1>
      @if (now(); as n) {
        @if (n.on) { <p class="sms-state ok"><strong>Notifications are on.</strong>&ngsp;Phones get messages and ring for calls when the app is closed.</p> }
        @else { <p class="sms-state"><strong>Notifications are off.</strong>&ngsp;Messages and calls arrive only while the app is open.</p> }
        @if (n.keyUnreadable) { <p class="status error" role="alert">The saved key can't be read any more, because the server's signing key changed. Choose the file again.</p> }

        @if (n.on) {
          <p>Firebase project <strong>{{ n.projectId }}</strong>. {{ n.phones === 1 ? '1 phone is' : n.phones + ' phones are' }} ready for notifications.</p>
          <div class="stack sms-form">
            <button type="button" class="btn primary" (click)="test()" [disabled]="fb.busy() || !n.myPhones">Send a test to my phone</button>
            @if (!n.myPhones) { <p class="muted small">To test, sign in to the Android app with this account and allow notifications. Then open this page again.</p> }
          </div>
        } @else {
          <div class="sms-what"><strong>Where to get the key</strong><ol>
            <li>Open console.firebase.google.com and choose your project.</li>
            <li>Project settings, then Service accounts.</li>
            <li>Generate new private key. A .json file is downloaded.</li></ol></div>
        }
        <div class="stack sms-form">
          <label for="pFile">{{ n.on ? 'Use another key' : 'Service account key (.json file)' }}</label>
          <input id="pFile" type="file" accept=".json,application/json" (change)="choose($event)" [disabled]="fb.busy()" />
          <p class="muted small">Anyone with this file can send notifications in your name. Don't share it in chats or email.</p>
          @if (n.on) {
            @if (sure()) { <button type="button" class="btn danger" (click)="remove()" [disabled]="fb.busy()">Yes, turn off notifications</button> }
            @else { <button type="button" class="link" style="justify-self: start; align-self: flex-start" (click)="sure.set(true)">Turn off notifications</button> }
          }
        </div>
      } @else if (!fb.message()) { <p class="muted">Loading…</p> }
      @if (fb.message()) { <p class="status" [class.error]="fb.isError()" role="status">{{ fb.message() }}</p> }
    </section>
  `,
})
export class PushComponent implements OnInit {
  private readonly api = inject(AdminApi);
  protected readonly fb = new Feedback();
  protected readonly now = signal<PushState | null>(null);
  protected readonly sure = signal(false);

  async ngOnInit(): Promise<void> { try { this.now.set(await this.api.push()); } catch (e) { this.fb.fail(e); } }

  protected async choose(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.fb.start();
    try {
      this.now.set(await this.api.savePush(await file.text()));
      this.fb.ok('Google accepted the key. Notifications are on.');
    } catch (err) { this.fb.fail(err); }
    input.value = '';
  }

  protected async test(): Promise<void> {
    this.fb.start();
    try {
      const r = await this.api.testPush();
      if (r.sent) this.fb.ok('Sent. Put the app in the background to see it arrive.');
      else this.fb.failText(r.error ? `It could not be sent: ${r.error}` : 'No phone of yours is ready for notifications.');
    } catch (e) { this.fb.fail(e); }
  }

  protected async remove(): Promise<void> {
    this.fb.start();
    try { this.now.set(await this.api.removePush()); this.sure.set(false); this.fb.ok('Notifications are off.'); } catch (e) { this.fb.fail(e); }
  }
}
