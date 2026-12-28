package in.pharmaconnect.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import java.net.HttpURLConnection;
import java.net.URL;

/** The buttons on call notifications that don't open the app: Decline and Hang up. */
public class CallActionReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (CallNotice.HANG_UP.equals(intent.getAction())) {
            PharmaPlugin.hangUp(context);
            return;
        }
        if (!CallNotice.DECLINE.equals(intent.getAction())) return;
        String id = intent.getStringExtra("callId");
        String key = intent.getStringExtra("key");
        CallNotice.quiet(context, id);
        String api = context.getSharedPreferences("pharma", Context.MODE_PRIVATE).getString("api", "");
        if (id == null || key == null || !api.startsWith("https://")) return; // the caller hears it ring out
        PendingResult work = goAsync();
        new Thread(() -> {
            try {
                HttpURLConnection c = (HttpURLConnection) new URL(api + "/api/v1/calls/" + Uri.encode(id) + "/decline?key=" + Uri.encode(key)).openConnection();
                c.setRequestMethod("POST");
                c.setConnectTimeout(4000);
                c.setReadTimeout(4000);
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(0);
                c.getResponseCode();
                c.disconnect();
            } catch (Exception ignored) {
                // No internet: the caller hears it ring out.
            } finally {
                work.finish();
            }
        }).start();
    }
}
