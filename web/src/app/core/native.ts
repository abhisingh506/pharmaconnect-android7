/**
 * What the phone app can do that a browser can't. The web build never sets this; the mobile project (../mobile) sets it before the app
 * starts, so the web project needs no mobile packages.
 */
/** The person tapped a ringing call's notification, or the phone opened the app for it. */
export interface CallNotice { callId: string; chatId: string; name: string; person: string; key: string; answer: boolean; locked: boolean; }

export interface NativeApp {
  platform: 'android' | 'ios';
  deviceName: string;
  version: string;
  /** The refresh token, kept in the phone's secure storage. */
  readToken(): Promise<string | null>;
  saveToken(token: string | null): Promise<void>;
  /** Opens the phone's print screen, which also saves as PDF. */
  print(title: string, html: string): Promise<void>;
  /** During a call: headset or ear speaker, or the loudspeaker if asked. Returns where it is heard: earpiece, speaker, wired, bluetooth. */
  callSound?(on: boolean, speaker: boolean, name?: string): Promise<string | null>;
  /** onCall: a call notification opened the app, now or earlier. onHangup: "Hang up" on the notification during a call. */
  callNotices?(onCall: (c: CallNotice) => void, onHangup: () => void): void;
  /** The call is on the screen. Until then the phone keeps the page covered on the lock screen. ringing false also stops the phone's own ringing. */
  callShown?(ringing: boolean): Promise<void>;
  shareFile(name: string, text: string): Promise<void>;
  /** png is a data URL. */
  shareImage?(name: string, png: string): Promise<void>;
  /** Returns the text of the QR, or null if the person closed the scanner. */
  scanQr(): Promise<string | null>;
  /** Asks for notification permission and reports the push token now and whenever it changes. */
  startPush(onToken: (token: string) => void): Promise<void>;
}

let app: NativeApp | null = null;
export function setNative(n: NativeApp): void { app = n; }
export function native(): NativeApp | null { return app; }
