package app.silentpower.remote;

import android.app.Activity;
import android.content.Context;
import android.content.res.Configuration;
import org.json.JSONObject;

public final class ControlAppearance {
    private ControlAppearance() {}
    public static boolean dark(Context context, JSONObject snapshot) {
        String theme = snapshot.optString("theme", "dark");
        return "dark".equals(theme) || ("system".equals(theme) && (context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES);
    }
    /** Tile/widget screens run outside the app, so they follow the phone's own light/dark setting. */
    public static boolean systemDark(Context context) {
        return (context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
    }
    public static void theme(Activity activity, boolean dialog) {
        boolean dark = systemDark(activity);
        // DeviceDefault picks up the phone maker's design (One UI on Samsung, Material elsewhere).
        activity.setTheme(dialog ? R.style.SilentPowerTransparent
            : (dark ? android.R.style.Theme_DeviceDefault_NoActionBar : android.R.style.Theme_DeviceDefault_Light_NoActionBar));
    }
    public static int dialogTheme(Activity activity) {
        return systemDark(activity) ? android.R.style.Theme_DeviceDefault_Dialog_Alert : android.R.style.Theme_DeviceDefault_Light_Dialog_Alert;
    }
    public static int icon(String action) {
        if ("wake".equals(action)) return R.drawable.ic_action_wake;
        if ("sleep".equals(action)) return R.drawable.ic_action_sleep;
        if ("restart".equals(action)) return R.drawable.ic_action_restart;
        if ("lock".equals(action)) return R.drawable.ic_action_lock;
        return R.drawable.ic_action_shutdown;
    }
}