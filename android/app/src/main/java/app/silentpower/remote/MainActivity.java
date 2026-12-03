package app.silentpower.remote;

import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.ImageView;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;

public class MainActivity extends BridgeActivity {

    /** How long the branded splash stays up so the power mark is actually visible. */
    private static final long SPLASH_MIN_MS = 1000;
    /** Never hold the splash longer than this, even if the remote is still loading. */
    private static final long SPLASH_MAX_MS = 3000;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private View splashOverlay;
    private long splashStart;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Must run before super.onCreate. System splash (Android 12+). Some OEM skins show only its background colour, so an
        // identical in-app overlay below guarantees the power mark is always visible.
        SplashScreen.installSplashScreen(this);
        splashStart = SystemClock.uptimeMillis();

        registerPlugin(RemoteControlsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (savedInstanceState == null) showSplashOverlay();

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

    private int dp(float value) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    /** Draws the same layout as the Android 12+ system splash: 160dp tile, 240dp icon canvas. */
    private void showSplashOverlay() {
        FrameLayout overlay = new FrameLayout(this);
        overlay.setBackgroundColor(Color.parseColor("#0A0A0A"));
        overlay.setClickable(true);

        View tile = new View(this);
        GradientDrawable circle = new GradientDrawable();
        circle.setShape(GradientDrawable.OVAL);
        circle.setColor(Color.parseColor("#1C1C1C"));
        tile.setBackground(circle);
        overlay.addView(tile, new FrameLayout.LayoutParams(dp(160), dp(160), Gravity.CENTER));

        ImageView icon = new ImageView(this);
        icon.setImageResource(R.drawable.splash_icon);
        icon.setScaleType(ImageView.ScaleType.FIT_CENTER);
        overlay.addView(icon, new FrameLayout.LayoutParams(dp(240), dp(240), Gravity.CENTER));

        ((ViewGroup) getWindow().getDecorView()).addView(overlay,
            new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        splashOverlay = overlay;
        handler.postDelayed(this::maybeHideSplash, SPLASH_MIN_MS);
    }

    private void maybeHideSplash() {
        if (splashOverlay == null) return;
        long elapsed = SystemClock.uptimeMillis() - splashStart;
        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
        boolean loaded = webView == null || webView.getProgress() >= 100;
        if (!loaded && elapsed < SPLASH_MAX_MS) {
            handler.postDelayed(this::maybeHideSplash, 100);
            return;
        }
        final View overlay = splashOverlay;
        splashOverlay = null;
        overlay.animate().alpha(0f).setDuration(250).withEndAction(() -> {
            ViewGroup parent = (ViewGroup) overlay.getParent();
            if (parent != null) parent.removeView(overlay);
        }).start();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration configuration) {
        super.onConfigurationChanged(configuration);
        RemoteWidget.refreshAll(this);
    }
}
