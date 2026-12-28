package in.pharmaconnect.app;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.ServiceCompat;

/** Runs during a call, so that Android keeps the call and its microphone alive when the phone is locked or another app is opened. */
public class CallForegroundService extends Service {

    /** Called while the app is on the screen, where a normal start is allowed. */
    static void start(Context context, String name) {
        try {
            context.startService(new Intent(context, CallForegroundService.class).putExtra("name", name));
        } catch (IllegalStateException ignored) {
            // The app went into the background at this moment. The call works while the app is open.
        }
    }

    static void stop(Context context) {
        context.stopService(new Intent(context, CallForegroundService.class));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            ServiceCompat.startForeground(this, CallNotice.ONGOING_ID, CallNotice.ongoing(this, intent == null ? null : intent.getStringExtra("name")),
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.R ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE : 0);
        } catch (RuntimeException e) {
            stopSelf(); // refused by this phone: the call works while the app is open
        }
        return START_NOT_STICKY;
    }

    /** The app was swiped away. Its page, and so the call, is gone. */
    @Override
    public void onTaskRemoved(Intent rootIntent) { stopSelf(); }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
