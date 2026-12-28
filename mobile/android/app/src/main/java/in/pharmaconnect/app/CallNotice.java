package in.pharmaconnect.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import java.util.Map;

/** The notifications of calls: ringing, going on, missed. */
final class CallNotice {

    static final String RING = "in.pharmaconnect.app.RING";
    static final String ANSWER = "in.pharmaconnect.app.ANSWER";
    static final String MISSED = "in.pharmaconnect.app.MISSED";
    static final String DECLINE = "in.pharmaconnect.app.DECLINE";
    static final String HANG_UP = "in.pharmaconnect.app.HANG_UP";
    static final int ONGOING_ID = 7002;

    private static final int RINGING_ID = 7001;
    private static final long RING_MS = 45_000;
    private static final String[] FIELDS = { "callId", "chatId", "name", "person", "key" };

    /** The call that rings now, and the last one that ended, in case its messages arrive in the wrong order. */
    private static String ringing;
    private static String ended;

    private CallNotice() {}

    static synchronized void ring(Context c, Map<String, String> call) {
        String id = call.get("callId");
        if (id == null || id.equals(ended) || id.equals(ringing)) return;
        ringing = id;
        channels(c);
        PendingIntent open = activity(c, RING, call, 1);
        Person caller = new Person.Builder().setName(name(call)).setImportant(true).build();
        Notification n = new NotificationCompat.Builder(c, "calls")
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(name(call))
            .setContentText("Incoming voice call")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setTimeoutAfter(RING_MS)
            .setContentIntent(open)
            .setFullScreenIntent(open, true)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, broadcast(c, DECLINE, call, 2), activity(c, ANSWER, call, 3)))
            .build();
        n.flags |= Notification.FLAG_INSISTENT; // rings until answered
        show(c, RINGING_ID, n);
    }

    /** Stops the ringing. id: only if this call rings; null: whichever does. */
    static synchronized void quiet(Context c, String id) {
        if (id != null && !id.equals(ringing)) return;
        ringing = null;
        NotificationManagerCompat.from(c).cancel(RINGING_ID);
    }

    static synchronized void end(Context c, Map<String, String> call, boolean tellMissed) {
        String id = call.get("callId");
        if (id == null) return;
        ended = id;
        quiet(c, id);
        if (!tellMissed || !"missed".equals(call.get("status"))) return;
        channels(c);
        show(c, id.hashCode(), new NotificationCompat.Builder(c, "messages")
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(name(call))
            .setContentText("Missed voice call")
            .setCategory("missed_call")
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(activity(c, MISSED, call, id.hashCode()))
            .build());
    }

    static Notification ongoing(Context c, String name) {
        channels(c);
        Intent open = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Intent end = new Intent(c, CallActionReceiver.class).setAction(HANG_UP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        Person other = new Person.Builder().setName(name == null || name.isEmpty() ? "Voice call" : name).setImportant(true).build();
        return new NotificationCompat.Builder(c, "ongoing-call")
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(other.getName())
            .setContentText("Voice call")
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setOngoing(true)
            .setContentIntent(PendingIntent.getActivity(c, 4, open, flags))
            .setStyle(NotificationCompat.CallStyle.forOngoingCall(other, PendingIntent.getBroadcast(c, 5, end, flags)))
            .build();
    }

    private static String name(Map<String, String> call) {
        String name = call.get("name");
        return name == null || name.isEmpty() ? "Voice call" : name;
    }

    private static PendingIntent activity(Context c, String action, Map<String, String> call, int code) {
        Intent i = fill(new Intent(c, MainActivity.class).setAction(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP), call);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent broadcast(Context c, String action, Map<String, String> call, int code) {
        Intent i = fill(new Intent(c, CallActionReceiver.class).setAction(action), call);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static Intent fill(Intent i, Map<String, String> call) {
        for (String f : FIELDS) i.putExtra(f, call.get(f));
        return i;
    }

    @SuppressLint("MissingPermission")
    private static void show(Context c, int id, Notification n) {
        try {
            NotificationManagerCompat.from(c).notify(id, n);
        } catch (SecurityException ignored) {
            // Notifications are not allowed on this phone.
        }
    }

    private static void channels(Context c) {
        NotificationManager m = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel calls = new NotificationChannel("calls", "Incoming calls", NotificationManager.IMPORTANCE_HIGH);
        calls.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        calls.enableVibration(true);
        calls.setVibrationPattern(new long[] { 0, 1000, 1000 });
        calls.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        m.createNotificationChannel(calls);
        m.createNotificationChannel(new NotificationChannel("ongoing-call", "Call in progress", NotificationManager.IMPORTANCE_LOW));
        // Same as in native-app.ts, which may not have run yet.
        m.createNotificationChannel(new NotificationChannel("messages", "Messages, orders and bills", NotificationManager.IMPORTANCE_HIGH));
    }
}
