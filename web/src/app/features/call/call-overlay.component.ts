import { Component, computed, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationStart, Router } from '@angular/router';
import { CallStore } from '../../core/call.store';
import { callDuration } from '../../core/chat/chat.models';
import { IconComponent, avatarHue, initials } from '../../shared/icon.component';

/** The call screen: the whole phone, or a card on a computer. On a phone it can shrink to a strip, so chats and orders stay in reach. */
@Component({
  selector: 'pc-call-overlay',
  standalone: true,
  imports: [IconComponent],
  template: `
    @if (calls.state(); as s) {
      @if (s.phase !== 'idle') {
        @if (small()) {
          <button type="button" class="call-strip" (click)="calls.minimize(false)">Tap to return to call <b>{{ status() }}</b></button>
        }
        <div class="call-stage" [class.min]="small()" [attr.data-phase]="s.phase" role="dialog" [attr.aria-label]="'Voice call with ' + s.peerName">
          <div class="call-top">
            @if (s.phase !== 'incoming' && s.phase !== 'ended' && !s.locked) { <button type="button" class="icon-btn call-min" data-back (click)="calls.minimize(true)" aria-label="Make the call small"><pc-icon name="chevronDown" [size]="26" /></button> }
            <div class="call-title"><strong>{{ s.peerName }}</strong><span [attr.aria-live]="s.phase === 'active' ? 'off' : 'polite'">{{ status() }}</span></div>
          </div>
          <div class="call-face">
            <span class="call-avatar" [class.pulse]="s.phase === 'incoming' || s.phase === 'outgoing'"><span class="avatar" [style.--hue]="hue(s.peerName)">{{ initials(s.peerName) }}</span></span>
            <div class="call-note" role="status">
              @if (s.phase === 'active') {
                @if (s.peerDetail) { <span>{{ s.peerDetail }}</span> } @else if (s.weak) { <span>Weak network, the voice may break</span> } @else if (s.muted) { <span>Your microphone is off</span> }
              }
            </div>
          </div>
          @if (s.phase === 'incoming') {
            <div class="call-bar ringing">
              <button type="button" class="call-key end" (click)="calls.decline()"><i><pc-icon name="phone" [size]="28" /></i>Decline</button>
              <button type="button" class="call-key answer" (click)="calls.accept()"><i><pc-icon name="phone" [size]="28" /></i>Answer</button>
            </div>
          } @else if (s.phase !== 'ended') {
            <div class="call-bar">
              @if (calls.canUseSpeaker) {
                <button type="button" class="call-key" [class.on]="s.speaker" [attr.aria-pressed]="s.speaker" (click)="calls.toggleSpeaker()"><i><pc-icon name="speaker" [size]="26" /></i>Speaker</button>
              }
              @if (!s.locked) { <button type="button" class="call-key" (click)="openChat()"><i><pc-icon name="chat" [size]="25" /></i>Chat</button> }
              <button type="button" class="call-key" [class.on]="s.muted" [attr.aria-pressed]="s.muted" (click)="calls.toggleMute()"><i><pc-icon [name]="s.muted ? 'micOff' : 'mic'" [size]="26" /></i>Mute</button>
              <button type="button" class="call-key end" (click)="calls.hangup(s.phase === 'active' ? 'hangup' : 'cancelled')"><i><pc-icon name="phone" [size]="26" /></i>End</button>
            </div>
          }
        </div>
      }
    }
  `,
})
export class CallOverlayComponent {
  protected readonly calls = inject(CallStore);
  private readonly router = inject(Router);
  protected readonly hue = avatarHue;
  protected readonly initials = initials;

  protected readonly small = computed(() => { const s = this.calls.state(); return s.minimized && !s.locked && s.phase !== 'incoming' && s.phase !== 'ended'; });
  protected readonly status = computed(() => {
    const s = this.calls.state();
    return s.phase === 'active' ? callDuration(this.calls.elapsed()) : s.phase === 'ended' ? s.endText ?? 'Call ended' : s.peerDetail ?? '';
  });

  constructor() {
    // The phone's Back button shows the page again; the call goes on in the strip.
    this.router.events.pipe(takeUntilDestroyed()).subscribe(e => {
      if (e instanceof NavigationStart && e.navigationTrigger === 'popstate' && this.calls.busy()) this.calls.minimize(true);
    });
  }

  protected openChat(): void {
    this.calls.minimize(true);
    void this.router.navigate(['/chats', this.calls.state().chatId]);
  }
}
