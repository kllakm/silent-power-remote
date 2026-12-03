package app.silentpower.remote;

import android.graphics.Bitmap;
import android.os.Bundle;
import android.os.SystemClock;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

public class MainActivity extends BridgeActivity {

    /** How long the branded splash stays up so the power mark is actually visible. */
    private static final long SPLASH_MIN_MS = 900;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Must run before super.onCreate: BridgeActivity swaps to the post-splash theme, after which
        // installing the splash (as the Capacitor plugin did) no longer shows the power mark.
        SplashScreen splash = SplashScreen.installSplashScreen(this);
        final long start = SystemClock.uptimeMillis();
        splash.setKeepOnScreenCondition(() -> SystemClock.uptimeMillis() - start < SPLASH_MIN_MS);
        splash.setOnExitAnimationListener(view ->
            view.getView().animate().alpha(0f).setDuration(250).withEndAction(view::remove).start()
        );

        registerPlugin(RemoteControlsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // WebView draws a grey "play" poster for <video> until frames arrive; use a transparent one
        // so the QR scanner's camera area stays clean while the camera starts.
        if (getBridge() != null) {
            getBridge().getWebView().setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
                @Override
                public Bitmap getDefaultVideoPoster() {
                    return Bitmap.createBitmap(1, 1, Bitmap.Config.ARGB_8888);
                }
            });
        }
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration configuration) {
        super.onConfigurationChanged(configuration);
        RemoteWidget.refreshAll(this);
    }
}
