package in.pharmaconnect.app;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.WindowManager;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;

public class MainActivity extends BridgeActivity {

    /** The app is on the screen. */
    static volatile boolean visible;

    private static final long COVER_MS = 15_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final Runnable giveUp = this::leaveLockScreen;
    private JSObject notice;
    private boolean overLock;
    private boolean created;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PharmaPlugin.class);
        // Opened again from the list of recent apps, Android repeats the old notification.
        boolean fresh = savedInstanceState == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0;
        if (fresh) read(getIntent());
        super.onCreate(savedInstanceState);
        created = true;
        cover();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (!created || !read(intent)) return; // Capacitor also calls this while it starts
        cover();
        PharmaPlugin.tell("callIntent");
    }

    @Override
    public void onStart() {
        super.onStart();
        visible = true;
    }

    @Override
    public void onStop() {
        super.onStop();
        visible = false;
    }

    /** The notification that opened the app, once. */
    JSObject takeNotice() {
        JSObject n = notice == null ? new JSObject() : notice;
        notice = null;
        return n;
    }

    /** The page shows the call now. */
    void callShown() {
        main.removeCallbacks(giveUp);
        if (getBridge() != null && getBridge().getWebView() != null) getBridge().getWebView().setAlpha(1f);
    }

    /** After the call the phone is locked again, and the chats stay behind the lock. */
    void leaveLockScreen() {
        if (overLock) {
            overLock = false;
            aboveLock(false);
        }
        callShown();
    }

    private boolean read(Intent intent) {
        String action = intent == null ? null : intent.getAction();
        boolean missed = CallNotice.MISSED.equals(action);
        boolean answer = CallNotice.ANSWER.equals(action);
        if (!missed && !answer && !CallNotice.RING.equals(action)) return false;
        boolean locked = !missed && ((KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardLocked();
        notice = new JSObject();
        for (String f : new String[] { "callId", "chatId", "name", "person", "key" }) {
            String value = intent.getStringExtra(f);
            notice.put(f, value == null ? "" : value);
        }
        notice.put("answer", answer);
        notice.put("missed", missed);
        notice.put("locked", locked);
        if (locked) {
            overLock = true;
            aboveLock(true);
        }
        return true;
    }

    /** Over the lock screen nobody may see the chats before the call's page is up. */
    private void cover() {
        if (!overLock || !((KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE)).isKeyguardLocked()) return;
        if (getBridge() == null || getBridge().getWebView() == null) return;
        getBridge().getWebView().setAlpha(0f);
        main.removeCallbacks(giveUp);
        main.postDelayed(giveUp, COVER_MS);
    }

    @SuppressWarnings("deprecation")
    private void aboveLock(boolean on) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(on);
            setTurnScreenOn(on);
            return;
        }
        int flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON;
        if (on) getWindow().addFlags(flags);
        else getWindow().clearFlags(flags);
    }
}
