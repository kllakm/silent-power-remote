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
    public static void theme(Activity activity, boolean dialog) {
        boolean dark = true;
        try { dark = dark(activity, ControlStore.read(activity)); } catch (Exception ignored) { /* safe default while pairing storage is unavailable */ }
        activity.setTheme(dialog ? (dark ? android.R.style.Theme_Material_Dialog_Alert : android.R.style.Theme_Material_Light_Dialog_Alert)
            : (dark ? android.R.style.Theme_Material_NoActionBar : android.R.style.Theme_Material_Light_NoActionBar));
    }
    public static int icon(String action) {
        if ("wake".equals(action)) return R.drawable.ic_action_wake;
        if ("sleep".equals(action)) return R.drawable.ic_action_sleep;
        if ("restart".equals(action)) return R.drawable.ic_action_restart;
        if ("lock".equals(action)) return R.drawable.ic_action_lock;
        return R.drawable.ic_action_shutdown;
    }
}