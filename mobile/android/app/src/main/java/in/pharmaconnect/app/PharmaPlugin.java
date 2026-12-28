package in.pharmaconnect.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import com.android.installreferrer.api.InstallReferrerClient;
import com.android.installreferrer.api.InstallReferrerStateListener;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.atomic.AtomicBoolean;

/** The few things the app needs that no Capacitor plugin covers. */
@CapacitorPlugin(name = "Pharma")
public class PharmaPlugin extends Plugin {

    private static final String REFERRER_READ = "referrer_read";

    /** Kept until the next print, because Android reads the pages from it while the print screen is open. */
    private WebView printView;

    @PluginMethod
    public void info(PluginCall call) {
        Context context = getContext();
        context.getSharedPreferences("pharma", Context.MODE_PRIVATE).edit().putString("api", call.getString("api", "")).apply();
        String version = "";
        try {
            version = context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
        } catch (Exception ignored) {
            // Shown in Linked devices only.
        }
        JSObject result = new JSObject();
        result.put("device", Build.MANUFACTURER + " " + Build.MODEL);
        result.put("version", version);
        // google-services.json adds this value at build time. Without it, asking Firebase for a token fails.
        result.put("pushReady", context.getResources().getIdentifier("google_app_id", "string", context.getPackageName()) != 0);
        call.resolve(result);
    }

    private static PharmaPlugin current;

    @Override
    public void load() { current = this; }

    static void tell(String event) {
        PharmaPlugin p = current;
        if (p != null) p.notifyListeners(event, new JSObject());
    }

    /** "Hang up" on the notification. If the page is gone there is no call left, only the notification. */
    static void hangUp(Context context) {
        if (current == null) CallForegroundService.stop(context);
        else tell("callHangup");
    }

    @PluginMethod
    public void callIntent(PluginCall call) {
        getActivity().runOnUiThread(() -> call.resolve(((MainActivity) getActivity()).takeNotice()));
    }

    /** The page shows the call. ringing false: it was answered, or the page rings itself. */
    @PluginMethod
    public void callShown(PluginCall call) {
        boolean ringing = Boolean.TRUE.equals(call.getBoolean("ringing", false));
        getActivity().runOnUiThread(() -> {
            if (!ringing) CallNotice.quiet(getContext(), null);
            ((MainActivity) getActivity()).callShown();
            call.resolve();
        });
    }

    private CallAudio callAudio;

    /** on: the call's sound goes to the headset or ear speaker, or to the loudspeaker if asked. Off: the phone is as it was before the call. */
    @PluginMethod
    public void callAudio(PluginCall call) {
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", false));
        boolean speaker = Boolean.TRUE.equals(call.getBoolean("speaker", false));
        getActivity().runOnUiThread(() -> {
            JSObject result = new JSObject();
            if (on) CallForegroundService.start(getContext(), call.getString("name", ""));
            else {
                CallForegroundService.stop(getContext());
                if (!Boolean.TRUE.equals(call.getBoolean("starting", false))) {
                    CallNotice.quiet(getContext(), null);
                    ((MainActivity) getActivity()).leaveLockScreen();
                }
            }
            try {
                if (on && callAudio == null) callAudio = new CallAudio(getActivity());
                if (on) result.put("route", callAudio.start(speaker));
                else if (callAudio != null) callAudio.stop();
                call.resolve(result);
            } catch (Exception e) {
                call.reject("The call sound can't be changed on this phone.", e); // the call itself goes on
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        if (callAudio != null) callAudio.stop();
        CallForegroundService.stop(getContext());
        if (current == this) current = null;
    }

    @PluginMethod
    public void print(PluginCall call) {
        String html = call.getString("html", "");
        String title = call.getString("title", "PharmaConnect");
        getActivity().runOnUiThread(() -> {
            WebView view = new WebView(getActivity()); // JavaScript is off by default and stays off
            view.setWebViewClient(
                new WebViewClient() {
                    private boolean started;

                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                        return true;
                    }

                    @Override
                    public void onPageFinished(WebView v, String url) {
                        if (started) return;
                        started = true;
                        try {
                            PrintManager printer = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                            PrintAttributes a4 = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
                            printer.print(title, v.createPrintDocumentAdapter(title), a4);
                            call.resolve();
                        } catch (Exception e) {
                            call.reject("Printing isn't available on this phone.", e);
                        }
                    }
                }
            );
            printView = view;
            view.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
        });
    }

    /** Which bill QR led to this install. The Play Store keeps it for 90 days, so it is read only once. */
    @PluginMethod
    public void installReferrer(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences("pharma", Context.MODE_PRIVATE);
        if (prefs.getBoolean(REFERRER_READ, false)) {
            answer(call, "");
            return;
        }
        InstallReferrerClient client = InstallReferrerClient.newBuilder(getContext()).build();
        AtomicBoolean done = new AtomicBoolean();
        // The app waits for this answer before it opens, so never wait long for the Play Store.
        getBridge().getWebView().postDelayed(() -> { if (done.compareAndSet(false, true)) answer(call, ""); }, 2000);
        try {
            client.startConnection(
                new InstallReferrerStateListener() {
                    @Override
                    public void onInstallReferrerSetupFinished(int code) {
                        String referrer = "";
                        try {
                            if (code == InstallReferrerClient.InstallReferrerResponse.OK) referrer = client.getInstallReferrer().getInstallReferrer();
                        } catch (Exception ignored) {
                            // Treated as an install without a QR.
                        }
                        if (done.compareAndSet(false, true)) {
                            if (code != InstallReferrerClient.InstallReferrerResponse.SERVICE_UNAVAILABLE) prefs.edit().putBoolean(REFERRER_READ, true).apply();
                            answer(call, referrer == null ? "" : referrer);
                        }
                        client.endConnection();
                    }

                    @Override
                    public void onInstallReferrerServiceDisconnected() {
                        if (done.compareAndSet(false, true)) answer(call, "");
                    }
                }
            );
        } catch (Exception e) {
            if (done.compareAndSet(false, true)) answer(call, "");
        }
    }

    private static void answer(PluginCall call, String referrer) {
        JSObject result = new JSObject();
        result.put("referrer", referrer);
        call.resolve(result);
    }
}
