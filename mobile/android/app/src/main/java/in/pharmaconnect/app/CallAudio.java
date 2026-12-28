package in.pharmaconnect.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.WindowManager;
import java.util.Arrays;
import java.util.List;

/**
 * Where a voice call is heard. Left alone, the WebView plays calls on the loudspeaker, and the microphone sends that sound back as an echo.
 * Here a call goes to the headset if there is one, otherwise to the ear speaker, and to the loudspeaker only when the person asks.
 * Everything runs on the main thread.
 */
final class CallAudio {

    private static final long MAX_CALL_MS = 4 * 60 * 60 * 1000L;

    private final Activity activity;
    private final AudioManager audio;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final PowerManager.WakeLock nearEar;
    private AudioFocusRequest focus;
    private boolean on;
    private boolean speaker;

    /** A headset was connected or removed during the call. */
    private final AudioDeviceCallback devices = new AudioDeviceCallback() {
        @Override
        public void onAudioDevicesAdded(AudioDeviceInfo[] added) { applySoon(); }

        @Override
        public void onAudioDevicesRemoved(AudioDeviceInfo[] removed) { applySoon(); }
    };

    CallAudio(Activity activity) {
        this.activity = activity;
        audio = (AudioManager) activity.getSystemService(Context.AUDIO_SERVICE);
        PowerManager power = (PowerManager) activity.getSystemService(Context.POWER_SERVICE);
        nearEar = power.isWakeLockLevelSupported(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK)
            ? power.newWakeLock(PowerManager.PROXIMITY_SCREEN_OFF_WAKE_LOCK, "MargB2B:call") : null;
        if (nearEar != null) nearEar.setReferenceCounted(false);
    }

    /** Returns where the call is heard now: earpiece, speaker, wired or bluetooth. */
    String start(boolean useSpeaker) {
        speaker = useSpeaker;
        if (!on) {
            on = true;
            focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT) // pauses music
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .build();
            audio.requestAudioFocus(focus);
            audio.registerAudioDeviceCallback(devices, main);
            activity.setVolumeControlStream(AudioManager.STREAM_VOICE_CALL);
            activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
        applySoon();
        return apply();
    }

    void stop() {
        if (!on) return;
        on = false;
        main.removeCallbacksAndMessages(null);
        audio.unregisterAudioDeviceCallback(devices);
        release(nearEar);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) audio.clearCommunicationDevice();
        else {
            bluetoothBefore12(false);
            audio.setSpeakerphoneOn(false);
        }
        audio.setMode(AudioManager.MODE_NORMAL);
        audio.abandonAudioFocusRequest(focus);
        activity.setVolumeControlStream(AudioManager.USE_DEFAULT_STREAM_TYPE);
        activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    /** The WebView picks the loudspeaker by itself a moment after the sound starts or a headset changes, so the choice is made again after it. */
    private void applySoon() {
        main.removeCallbacksAndMessages(null);
        for (long wait : new long[] { 300, 1000, 2500 }) main.postDelayed(this::apply, wait);
    }

    @SuppressLint("WakelockTimeout")
    private String apply() {
        if (!on) return "";
        if (audio.getMode() != AudioManager.MODE_IN_COMMUNICATION) audio.setMode(AudioManager.MODE_IN_COMMUNICATION);
        String route = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? route() : routeBefore12();
        // The screen goes dark at the ear, so a cheek can't press End call.
        if (nearEar != null) {
            if (route.equals("earpiece")) nearEar.acquire(MAX_CALL_MS);
            else release(nearEar);
        }
        return route;
    }

    private String route() {
        List<AudioDeviceInfo> all = audio.getAvailableCommunicationDevices();
        AudioDeviceInfo best = null;
        for (AudioDeviceInfo d : all) if (best == null || rank(d) > rank(best)) best = d;
        if (best == null) return "speaker";
        AudioDeviceInfo now = audio.getCommunicationDevice();
        if (now == null || now.getId() != best.getId()) audio.setCommunicationDevice(best);
        return name(best);
    }

    private int rank(AudioDeviceInfo d) {
        switch (name(d)) {
            case "speaker": return speaker ? 9 : 1;
            case "bluetooth": return 4;
            case "wired": return 3;
            case "earpiece": return 2;
            default: return 0;
        }
    }

    private static String name(AudioDeviceInfo d) {
        switch (d.getType()) {
            case AudioDeviceInfo.TYPE_BUILTIN_SPEAKER: return "speaker";
            case AudioDeviceInfo.TYPE_BUILTIN_EARPIECE: return "earpiece";
            case AudioDeviceInfo.TYPE_WIRED_HEADSET:
            case AudioDeviceInfo.TYPE_WIRED_HEADPHONES:
            case AudioDeviceInfo.TYPE_USB_HEADSET: return "wired";
            case AudioDeviceInfo.TYPE_BLUETOOTH_SCO:
            case AudioDeviceInfo.TYPE_BLE_HEADSET:
            case AudioDeviceInfo.TYPE_HEARING_AID: return "bluetooth";
            default: return "other";
        }
    }

    @SuppressWarnings("deprecation")
    private String routeBefore12() {
        List<AudioDeviceInfo> all = Arrays.asList(audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS));
        boolean bluetooth = !speaker && has(all, "bluetooth") && audio.isBluetoothScoAvailableOffCall();
        bluetoothBefore12(bluetooth);
        boolean loud = speaker || !(bluetooth || has(all, "wired") || has(all, "earpiece"));
        if (audio.isSpeakerphoneOn() != loud) audio.setSpeakerphoneOn(loud);
        return loud ? "speaker" : bluetooth ? "bluetooth" : has(all, "wired") ? "wired" : "earpiece";
    }

    private static boolean has(List<AudioDeviceInfo> all, String name) {
        for (AudioDeviceInfo d : all) if (name(d).equals(name)) return true;
        return false;
    }

    @SuppressWarnings("deprecation")
    private void bluetoothBefore12(boolean use) {
        if (audio.isBluetoothScoOn() == use) return;
        if (use) audio.startBluetoothSco();
        else audio.stopBluetoothSco();
        audio.setBluetoothScoOn(use);
    }

    private static void release(PowerManager.WakeLock lock) {
        if (lock != null && lock.isHeld()) lock.release();
    }
}
