import { HttpClient } from '@angular/common/http';
import { Injectable, NgZone, computed, effect, inject, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { Chat, callDuration } from './chat/chat.models';
import { ChatStore } from './chat/chat.store';
import { CallNotice, native } from './native';

export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active' | 'ended';

export interface CallState {
  phase: CallPhase;
  callId: string;
  chatId: string;
  peerName: string;
  peerDetail?: string;
  startedAt?: number;
  muted: boolean;
  /** Heard on the loudspeaker. Only the phone app can change it. */
  speaker: boolean;
  /** On a phone: the call is a strip at the top while the person looks at chats and orders. */
  minimized: boolean;
  /** Much of the sound is being lost on the way. */
  weak: boolean;
  /** Shown over the lock screen: nothing but the call may be opened. */
  locked: boolean;
  /** Shown for a moment after the call: "Call ended, 3:42", "No answer", "Busy". */
  endText?: string;
}

interface Incoming { callId: string; chatId: string; callerUserId: string; callerName: string; callerBusinessName?: string; sdp: string; }
interface IceConfig { iceServers: { urls: string[]; username?: string; credential?: string }[]; ttlSeconds: number; hasRelay: boolean; }

const IDLE: CallState = { phase: 'idle', callId: '', chatId: '', peerName: '', muted: false, speaker: false, minimized: false, weak: false, locked: false };

/**
 * One-to-one voice calls over WebRTC. Signalling goes through the chat hub: the caller sends one offer, the callee one answer,
 * each with all its network candidates already inside (we wait for ICE gathering), so no candidate trickling is needed.
 * The TURN relay from /calls/ice carries the audio when a network blocks direct connections.
 */
@Injectable({ providedIn: 'root' })
export class CallStore {
  private readonly http = inject(HttpClient);
  private readonly chats = inject(ChatStore);
  private readonly zone = inject(NgZone);

  readonly state = signal<CallState>(IDLE);
  readonly elapsed = signal(0);
  readonly busy = computed(() => this.state().phase !== 'idle' && this.state().phase !== 'ended');

  private pc?: RTCPeerConnection;
  private local?: MediaStream;
  private remoteAudio?: HTMLAudioElement;
  private pendingOffer?: Incoming;
  /** The notification this call came from, if any. Then the phone itself rings. */
  private notice?: CallNotice;
  private wantAnswer = false;
  /** Our answer has gone to the server; before that, leaving the call means declining it. */
  private answered = false;
  private clock?: ReturnType<typeof setInterval>;
  private titleTimer?: ReturnType<typeof setInterval>;
  private readonly tone = new Tone();
  private wired = false;
  private statsTimer?: ReturnType<typeof setInterval>;
  readonly canUseSpeaker = !!native()?.callSound;
  private dropTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    // After the chat connection comes back, tell the server which connection this call now lives on.
    effect(() => {
      const connected = this.chats.connectedAt();
      untracked(() => {
        const s = this.state();
        if (s.callId && (s.phase === 'active' || s.phase === 'connecting')) void this.chats.invokeHub('CallResume', s.callId).catch(() => {});
        if (connected) void this.lookForCall();
      });
    });
  }

  /** Called once by the shell: listen for call events on the chat connection. */
  init(): void {
    if (this.wired) return;
    this.wired = true;
    const run = (fn: (...a: any[]) => void) => (...a: any[]) => this.zone.run(() => fn(...a));
    this.chats.onHub('callIncoming', run((c: Incoming) => this.onIncoming(c)));
    this.chats.onHub('callAccepted', run((a: { callId: string; sdp: string; calleeName: string; calleeBusinessName?: string }) => void this.onAccepted(a)));
    this.chats.onHub('callTaken', run((t: { callId: string; onConnection: string }) => this.onTaken(t)));
    this.chats.onHub('callEnded', run((e: { callId: string; status: string; reason: string; durationSecs?: number }) => this.onEnded(e)));
    this.chats.inCall = () => this.busy() && !(this.state().phase === 'incoming');
    native()?.callNotices?.(run((c: CallNotice) => this.onNotice(c)), run(() => this.hangup()));
    // Opened while a call rings, without tapping its notification: this page takes over the ringing.
    document.addEventListener('visibilitychange', () => setTimeout(() => this.zone.run(() => {
      if (document.hidden) { if (this.state().phase === 'incoming' && this.chats.getsPush) this.tone.stop(); return; }
      if (this.state().phase !== 'incoming' || this.notice) return;
      void native()?.callShown?.(false).catch(() => {});
      this.tone.ring();
    }), 700));
    // Browsers only allow sound after the person has clicked somewhere; unlock the ringtone on the first click.
    document.addEventListener('pointerdown', () => this.tone.unlock(), { once: true });
  }

  // ---------------- outgoing ----------------
  async call(chat: Chat): Promise<void> {
    if (this.busy()) return;
    // Ask once, on a click, so incoming calls can show a notification when this tab is in the background.
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission().catch(() => {});
    const callId = crypto.randomUUID();
    this.wantAnswer = this.answered = false;
    this.state.set({ ...IDLE, phase: 'outgoing', callId, chatId: chat.id, peerName: chat.title, peerDetail: 'Calling…' });
    try {
      await this.prepare();
      const offer = await this.pc!.createOffer();
      await this.pc!.setLocalDescription(offer);
      await gathered(this.pc!);
      const r = await this.chats.invokeHub<{ callId: string; status: string; reason?: string }>('CallStart', chat.id, callId, clearVoice(this.pc!.localDescription!.sdp));
      if (r.status === 'busy') { this.finish(r.reason ?? 'Busy on another call'); return; }
      if (this.state().callId === callId && this.state().phase === 'outgoing') {
        this.patch({ peerDetail: 'Ringing…' });
        this.tone.ringback();
      }
    } catch (e) {
      if (this.state().callId === callId) this.finish(this.explain(e)); // not a newer call
    }
  }

  private async onAccepted(a: { callId: string; sdp: string; calleeName: string; calleeBusinessName?: string }): Promise<void> {
    const s = this.state();
    if (s.callId !== a.callId || !this.pc) return;
    this.tone.stop();
    this.patch({ phase: 'connecting', peerDetail: a.calleeName ? `${a.calleeName} answered. Connecting…` : 'Connecting…' });
    try { await this.pc.setRemoteDescription({ type: 'answer', sdp: a.sdp }); }
    catch { this.hangup('failed'); }
  }

  // ---------------- incoming ----------------
  /** After every (re)connect: is somebody calling? The app may have been closed when the call came in. */
  private async lookForCall(): Promise<void> {
    let c: Incoming | null;
    const before = this.state();
    try { c = await this.chats.invokeHub<Incoming | null>('CallPending'); } catch { return; }
    this.zone.run(() => {
      if (c) this.onIncoming(c);
      const s = this.state();
      const waiting = s.phase === 'incoming' || (this.wantAnswer && !this.answered && !this.pendingOffer);
      if (waiting && s.callId === before.callId && c?.callId !== s.callId) this.finish('This call has ended');
    });
  }

  private onNotice(c: CallNotice): void {
    const s = this.state();
    if (this.busy() && s.callId !== c.callId) { void native()?.callShown?.(false).catch(() => {}); return; }
    this.notice = c;
    if (!this.busy()) {
      this.wantAnswer = this.answered = false;
      this.state.set({ ...IDLE, phase: 'incoming', callId: c.callId, chatId: c.chatId, peerName: c.name, peerDetail: c.person !== c.name ? `${c.person} is calling` : 'Voice call' });
      setTimeout(() => this.zone.run(() => {
        if (this.state().callId === c.callId && this.busy() && !this.pendingOffer && !this.answered) this.finish('No internet. The call could not be opened.');
      }), 30_000);
      if (this.chats.connection() === 'connected') void this.lookForCall();
    }
    this.patch({ locked: c.locked });
    this.tone.stop();
    // Two frames later the call is really on the screen.
    requestAnimationFrame(() => requestAnimationFrame(() => void native()?.callShown?.(!c.answer).catch(() => {})));
    if (c.answer) void this.accept();
  }

  private onIncoming(c: Incoming): void {
    if (this.busy() && this.state().callId === c.callId) { // known from the notification
      if (this.pendingOffer || this.answered) return;
      this.pendingOffer = c;
      if (this.wantAnswer) void this.answer();
      return;
    }
    if (this.busy()) { void this.chats.invokeHub('CallDecline', c.callId, 'busy').catch(() => {}); return; }
    this.pendingOffer = c;
    this.notice = undefined;
    this.wantAnswer = this.answered = false;
    this.state.set({
      ...IDLE, phase: 'incoming', callId: c.callId, chatId: c.chatId,
      peerName: c.callerBusinessName ?? c.callerName, peerDetail: c.callerBusinessName ? `${c.callerName} is calling` : 'Voice call',
    });
    if (!(document.hidden && this.chats.getsPush)) this.tone.ring(); // in the background the phone's own notification rings
    this.flashTitle(`📞 ${c.callerBusinessName ?? c.callerName} is calling`);
    if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Incoming voice call', { body: `${c.callerName}${c.callerBusinessName ? ', ' + c.callerBusinessName : ''}`, tag: c.callId }); } catch { /* ignore */ }
    }
  }

  async accept(): Promise<void> {
    if (this.state().phase !== 'incoming') return;
    this.wantAnswer = true;
    this.tone.stop();
    this.stopTitle();
    void native()?.callShown?.(false).catch(() => {});
    this.patch({ phase: 'connecting', peerDetail: 'Connecting…' });
    if (this.pendingOffer) await this.answer(); // otherwise as soon as the server has sent the call
  }

  private async answer(): Promise<void> {
    const offer = this.pendingOffer!;
    try {
      await this.prepare();
      await this.pc!.setRemoteDescription({ type: 'offer', sdp: offer.sdp });
      const answer = await this.pc!.createAnswer();
      await this.pc!.setLocalDescription(answer);
      await gathered(this.pc!);
      this.answered = true;
      await this.chats.invokeHub('CallAccept', offer.callId, clearVoice(this.pc!.localDescription!.sdp));
    } catch (e) {
      const msg = this.explain(e);
      void this.chats.invokeHub('CallDecline', offer.callId, 'failed').catch(() => {});
      if (this.state().callId === offer.callId) this.finish(msg);
    }
  }

  decline(): void {
    const s = this.state();
    if (s.phase !== 'incoming') return;
    this.sayNo(s.callId);
    this.finish('Call declined');
  }

  private sayNo(callId: string): void {
    const key = this.notice?.callId === callId ? this.notice.key : '';
    void this.chats.invokeHub('CallDecline', callId, 'declined').catch(() => {
      // Not connected yet: the key from the notification does it without the live connection.
      if (key) this.http.post(`${environment.apiUrl}/api/v1/calls/${callId}/decline`, null, { params: { key } }).subscribe({ error: () => { /* it rings out */ } });
    });
  }

  private onTaken(t: { callId: string; onConnection: string }): void {
    const s = this.state();
    if (s.callId === t.callId && s.phase === 'incoming' && t.onConnection !== this.chats.connectionId) this.finish('Answered on another device or by a team member');
  }

  // ---------------- during the call ----------------
  toggleMute(): void {
    const muted = !this.state().muted;
    this.local?.getAudioTracks().forEach(t => (t.enabled = !muted));
    this.patch({ muted });
  }

  toggleSpeaker(): void { void this.sound(!this.state().speaker); }

  minimize(minimized: boolean): void { this.patch({ minimized }); }

  /** Chooses where the call is heard. If the phone can't do it, the call goes on as it is. */
  private async sound(speaker: boolean): Promise<void> {
    const callId = this.state().callId;
    try {
      const route = await native()?.callSound?.(true, speaker, this.state().peerName);
      if (this.state().callId !== callId || !this.busy()) { void native()?.callSound?.(false, false).catch(() => {}); return; }
      if (route) this.zone.run(() => this.patch({ speaker: route === 'speaker' }));
    } catch { /* stays as it is */ }
  }

  hangup(reason: 'hangup' | 'failed' | 'cancelled' = 'hangup'): void {
    const s = this.state();
    if (!s.callId || s.phase === 'idle' || s.phase === 'ended') return;
    if (this.wantAnswer && !this.answered) this.sayNo(s.callId);
    else void this.chats.invokeHub('CallEnd', s.callId, reason).catch(() => {});
    const secs = this.elapsed();
    this.finish(reason === 'failed' ? "Couldn't connect. One of you may be on a network that blocks calls."
      : s.phase === 'active' ? `Call ended, ${callDuration(secs)}` : 'Call cancelled');
  }

  private onEnded(e: { callId: string; status: string; reason: string; durationSecs?: number }): void {
    const s = this.state();
    if (s.callId !== e.callId || s.phase === 'ended' || s.phase === 'idle') return;
    const text = e.status === 'ended' ? `Call ended${e.durationSecs ? ', ' + callDuration(e.durationSecs) : ''}`
      : e.status === 'declined' ? 'Call declined'
      : e.status === 'busy' ? 'Busy on another call'
      : e.status === 'failed' ? "Call couldn't connect"
      : e.reason === 'no_answer' ? 'No answer'
      : s.phase === 'incoming' ? 'Missed call' : 'Call ended';
    this.finish(text);
  }

  // ---------------- plumbing ----------------
  private async prepare(): Promise<void> {
    const ice = await firstValueFrom(this.http.get<IceConfig>(`${environment.apiUrl}/api/v1/calls/ice`));
    const callId = this.state().callId;
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false });
    if (this.state().callId !== callId || !this.busy()) { mic.getTracks().forEach(t => t.stop()); throw new Error('Call ended'); }
    this.local = mic;
    await this.sound(false);
    if (this.state().callId !== callId || !this.busy()) throw new Error('Call ended');
    const pc = new RTCPeerConnection({ iceServers: ice.iceServers });
    this.pc = pc;
    mic.getTracks().forEach(t => pc.addTrack(t, mic));
    this.remoteAudio ??= Object.assign(new Audio(), { autoplay: true });
    pc.ontrack = ev => { this.remoteAudio!.srcObject = ev.streams[0] ?? new MediaStream([ev.track]); void this.remoteAudio!.play().catch(() => {}); };
    pc.onconnectionstatechange = () => this.zone.run(() => {
      if (pc !== this.pc) return;
      if (pc.connectionState === 'connected') {
        clearTimeout(this.dropTimer);
        if (this.state().phase !== 'active') this.startClock();
        else this.patch({ peerDetail: undefined });
      } else if (pc.connectionState === 'disconnected' && this.state().phase === 'active') {
        // Audio dropped (network switch, other side closed the tab): give it a few seconds to recover.
        this.patch({ peerDetail: 'Reconnecting…' });
        clearTimeout(this.dropTimer);
        this.dropTimer = setTimeout(() => this.zone.run(() => { if (pc === this.pc && pc.connectionState !== 'connected') this.hangup('failed'); }), 12000);
      } else if (pc.connectionState === 'failed') this.hangup('failed');
    });
  }

  private startClock(): void {
    this.tone.rest();
    void this.sound(this.state().speaker);
    this.watchQuality();
    this.elapsed.set(0);
    this.patch({ phase: 'active', startedAt: Date.now(), peerDetail: undefined });
    clearInterval(this.clock);
    this.clock = setInterval(() => this.zone.run(() => this.elapsed.set(Math.floor((Date.now() - (this.state().startedAt ?? Date.now())) / 1000))), 1000);
  }

  /** Every 3 seconds: how much of the sound arrived, both ways. Two bad readings in a row show "Weak network". */
  private watchQuality(): void {
    clearInterval(this.statsTimer);
    const pc = this.pc;
    let got = 0, lost = 0, bad = 0;
    this.statsTimer = setInterval(async () => {
      if (!pc || pc !== this.pc) return;
      try {
        let poor = false;
        (await pc.getStats()).forEach((r: any) => {
          if (r.type === 'inbound-rtp' && r.kind === 'audio') {
            const dGot = (r.packetsReceived ?? 0) - got, dLost = Math.max(0, (r.packetsLost ?? 0) - lost);
            got = r.packetsReceived ?? 0; lost = r.packetsLost ?? 0;
            if (dGot + dLost > 20 && dLost / (dGot + dLost) > .08) poor = true;
          } else if (r.type === 'remote-inbound-rtp' && r.kind === 'audio') {
            if ((r.fractionLost ?? 0) > .08 || (r.roundTripTime ?? 0) > .8) poor = true;
          }
        });
        bad = poor ? Math.min(bad + 1, 3) : Math.max(bad - 1, 0);
        const weak = bad >= 2;
        if (pc === this.pc && weak !== this.state().weak) this.zone.run(() => this.patch({ weak }));
      } catch { /* the call has just ended */ }
    }, 3000);
  }

  private finish(endText: string): void {
    if (this.state().phase === 'ended' || this.state().phase === 'idle') return;
    clearTimeout(this.dropTimer);
    clearInterval(this.statsTimer);
    void native()?.callSound?.(false, false).catch(() => {});
    this.tone.rest();
    this.stopTitle();
    clearInterval(this.clock);
    this.pc?.getSenders().forEach(s => s.track?.stop());
    this.pc?.close();
    this.pc = undefined;
    this.local?.getTracks().forEach(t => t.stop());
    this.local = undefined;
    if (this.remoteAudio) this.remoteAudio.srcObject = null;
    this.pendingOffer = undefined;
    this.notice = undefined;
    this.wantAnswer = this.answered = false;
    if (document.hidden) setTimeout(() => void this.chats.sleep(), 1500);
    const callId = this.state().callId;
    this.patch({ phase: 'ended', endText, muted: false, weak: false });
    setTimeout(() => { if (this.state().callId === callId && this.state().phase === 'ended') this.state.set(IDLE); }, 3000);
  }

  private explain(e: unknown): string {
    const name = (e as { name?: string })?.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return 'Allow microphone access in the browser to make calls.';
    if (name === 'NotFoundError') return 'No microphone found on this device.';
    const msg = (e as { message?: string })?.message ?? '';
    // Hub errors arrive as "... HubException: code: message"
    const m = /HubException: [a-z_]+: (.+)$/.exec(msg);
    return m ? m[1] : msg || "The call couldn't be started.";
  }

  private patch(p: Partial<CallState>): void { this.state.update(s => ({ ...s, ...p })); }

  private flashTitle(text: string): void {
    const original = document.title;
    let on = false;
    this.stopTitle();
    this.titleTimer = setInterval(() => { document.title = (on = !on) ? text : original; }, 1000);
    (this as { originalTitle?: string }).originalTitle = original;
  }
  private stopTitle(): void {
    clearInterval(this.titleTimer);
    const original = (this as { originalTitle?: string }).originalTitle;
    if (original) document.title = original;
  }
}

/** Resolves once ICE gathering has finished (or after a short cap), so the SDP carries every candidate. */
function gathered(pc: RTCPeerConnection, ms = 2500): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise(resolve => {
    const t = setTimeout(resolve, ms);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); resolve(); } });
  });
}

/**
 * Asks the other side to send a clearer voice: 40 kbit/s instead of about 32, lost pieces repaired from the next packet, and no pauses in
 * sending, which sound like clipped words and pumping noise on some phones. Changes only the text that is sent, so older apps still connect.
 */
function clearVoice(sdp: string): string {
  const opus = /a=rtpmap:(\d+) opus\/48000/i.exec(sdp)?.[1];
  if (!opus) return sdp;
  const want: Record<string, string> = { maxaveragebitrate: '40000', useinbandfec: '1', usedtx: '0', stereo: '0' };
  return sdp.replace(new RegExp(`^a=fmtp:${opus} (.*?)(\\r?)$`, 'm'), (_, params: string, end: string) => {
    const all = new Map(params.split(';').map(p => p.trim().split('=') as [string, string]));
    for (const [k, v] of Object.entries(want)) all.set(k, v);
    return `a=fmtp:${opus} ${[...all].map(([k, v]) => `${k}=${v}`).join(';')}${end}`;
  });
}

/** Ringtone and ringback drawn with Web Audio, so there are no sound files to host. */
class Tone {
  private ctx?: AudioContext;
  private timer?: ReturnType<typeof setInterval>;

  unlock(): void {
    try { this.ctx ??= new AudioContext(); void this.ctx.resume(); } catch { /* no audio */ }
  }

  /** Incoming: two short warbling bursts every 3 seconds. */
  ring(): void { this.loop(3000, () => { this.beep(880, 0, .35); this.beep(660, .4, .35); }); }
  /** Outgoing: the Indian ringback, two 400 ms tones every 2 seconds. */
  ringback(): void { this.loop(2000, () => { this.beep(425, 0, .4, .05); this.beep(425, .6, .4, .05); }); }

  stop(): void { clearInterval(this.timer); this.timer = undefined; }

  /** Also closes the sound output, which would otherwise stay open beside the call. */
  rest(): void { this.stop(); void this.ctx?.suspend().catch(() => {}); }

  private loop(every: number, play: () => void): void {
    this.stop();
    this.unlock();
    this.timer = setInterval(play, every);
    void (this.ctx?.resume() ?? Promise.resolve()).then(() => { if (this.timer) play(); }).catch(() => {});
  }

  private beep(freq: number, at: number, length: number, volume = .12): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + at);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + at + .02);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + at + length);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + at);
    osc.stop(ctx.currentTime + at + length + .05);
  }
}
