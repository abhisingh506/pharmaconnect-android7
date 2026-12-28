package in.pharmaconnect.app;

import androidx.annotation.NonNull;
import com.google.firebase.messaging.RemoteMessage;
import io.capawesome.capacitorjs.plugins.firebase.messaging.MessagingService;

/** Takes the call messages out of the stream; everything else goes to the plugin as before. Runs also when the app is closed. */
public class CallMessagingService extends MessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        String type = message.getData().get("type");
        // While the app is open its own page rings and shows the missed call.
        if ("call".equals(type)) {
            if (!MainActivity.visible) CallNotice.ring(this, message.getData());
        } else if ("callEnd".equals(type)) {
            CallNotice.end(this, message.getData(), !MainActivity.visible);
        } else super.onMessageReceived(message);
    }
}
