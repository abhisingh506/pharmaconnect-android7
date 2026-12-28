import { FirebaseMessaging, Importance } from '@capacitor-firebase/messaging';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';
import { CapacitorBarcodeScanner, CapacitorBarcodeScannerTypeHint } from '@capacitor/barcode-scanner';
import { Capacitor, PluginListenerHandle, SystemBarType, SystemBars, SystemBarsStyle, registerPlugin } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { CallNotice, NativeApp } from '../web/src/app/core/native';
import { environment } from './environment';

/** android/app/src/main/java/in/pharmaconnect/app/PharmaPlugin.java */
export interface PharmaPlugin {
  print(options: { title: string; html: string }): Promise<void>;
  /** The Play Store referrer, once: later calls give an empty string. */
  installReferrer(): Promise<{ referrer: string }>;
  /** route: earpiece, speaker, wired or bluetooth. */
  callAudio(options: { on: boolean; speaker?: boolean; name?: string; starting?: boolean }): Promise<{ route?: string }>;
  /** The call or missed call whose notification opened the app, once. */
  callIntent(): Promise<Partial<CallNotice> & { missed?: boolean }>;
  callShown(options: { ringing: boolean }): Promise<void>;
  addListener(event: 'callIntent' | 'callHangup', fn: () => void): Promise<PluginListenerHandle>;
  /** api: where the Decline button on the lock screen sends its answer. */
  info(options: { api: string }): Promise<{ device: string; version: string; pushReady: boolean }>;
}
export const Pharma = registerPlugin<PharmaPlugin>('Pharma');

const TOKEN = 'refresh-token';

let calls: ((c: CallNotice) => void) | null = null;
let waiting: CallNotice | null = null;

/** Reads which notification opened the app. A call goes to the call screen; for a missed call, openChat gets the chat. */
export async function readCallIntent(openChat: (chatId: string) => void): Promise<void> {
  const c = await Pharma.callIntent().catch(() => null);
  if (!c?.chatId || !/^[0-9a-f-]{36}$/i.test(c.chatId)) return;
  if (c.missed) { openChat(c.chatId); return; }
  if (calls) calls(c as CallNotice); else waiting = c as CallNotice;
}

export async function createNativeApp(): Promise<NativeApp> {
  const info = await Pharma.info({ api: environment.apiUrl });
  // The top of every screen is green, so the clock and battery are white, in light and dark mode. The navigation buttons follow the phone.
  const whiteIcons = () => { SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar }).catch(() => {}); };
  whiteIcons();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => setTimeout(whiteIcons, 300));
  void Pharma.callAudio({ on: false, starting: true }).catch(() => {}); // a call that was cut off by a restart of the page
  let pushStarted = false;
  return {
    platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
    deviceName: info.device,
    version: info.version,

    async readToken() {
      // After a phone transfer the stored value can no longer be decrypted: sign in again rather than fail to open.
      try { const t = await SecureStorage.get(TOKEN); return typeof t === 'string' ? t : null; } catch { return null; }
    },
    async saveToken(token) {
      if (token) await SecureStorage.set(TOKEN, token);
      else await SecureStorage.remove(TOKEN).catch(() => false);
    },

    callSound: async (on, speaker, name) => (await Pharma.callAudio({ on, speaker, name })).route ?? null,

    callNotices(onCall, onHangup) {
      calls = onCall;
      if (waiting) { onCall(waiting); waiting = null; }
      void Pharma.addListener('callHangup', onHangup);
    },
    callShown: ringing => Pharma.callShown({ ringing }),

    print: (title, html) => Pharma.print({ title, html }),

    async shareFile(name, text) {
      const safe = name.replace(/[^\p{L}\p{N}._ -]/gu, '');
      const { uri } = await Filesystem.writeFile({ path: safe, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 });
      await Share.share({ title: safe, files: [uri] });
    },

    async shareImage(name, png) {
      const { uri } = await Filesystem.writeFile({ path: name, data: png.slice(png.indexOf(',') + 1), directory: Directory.Cache });
      await Share.share({ title: name, files: [uri] });
    },

    async scanQr() {
      try {
        const r = await CapacitorBarcodeScanner.scanBarcode({ hint: CapacitorBarcodeScannerTypeHint.QR_CODE, scanInstructions: "Point at the MargWhatsapp B2B QR on the bill" });
        return r.ScanResult || null;
      } catch (e) {
        if ((e as { code?: string }).code === 'OS-PLUG-BARC-0006') return null; // closed by the person
        throw e;
      }
    },

    async startPush(onToken) {
      if (!info.pushReady || pushStarted) return; // google-services.json isn't in this build
      pushStarted = true;
      try {
        await FirebaseMessaging.addListener('tokenReceived', e => onToken(e.token));
        // Same name as the channel the API sends to.
        await FirebaseMessaging.createChannel({ id: 'messages', name: 'Messages, orders and bills', importance: Importance.High });
        if ((await FirebaseMessaging.requestPermissions()).receive !== 'granted') return;
        onToken((await FirebaseMessaging.getToken()).token);
      } catch { pushStarted = false; /* no Play services: chats still update while the app is open */ }
    },
  };
}
