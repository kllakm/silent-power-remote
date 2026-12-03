package app.silentpower.remote;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.appwidget.AppWidgetProviderInfo;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import android.widget.RemoteViews;
import org.json.JSONObject;

public class RemoteWidget extends AppWidgetProvider {
    public static ComponentName component(Context context, boolean full) { return new ComponentName(context, full ? Full.class : Single.class); }
    public static boolean validId(Context context, int id) {
        AppWidgetProviderInfo info = AppWidgetManager.getInstance(context).getAppWidgetInfo(id);
        return info != null && (component(context, false).equals(info.provider) || component(context, true).equals(info.provider));
    }
    public static boolean isFull(Context context, int id) {
        AppWidgetProviderInfo info = AppWidgetManager.getInstance(context).getAppWidgetInfo(id);
        return info != null && component(context, true).equals(info.provider);
    }
    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (boolean full : new boolean[] {false, true}) for (int id : manager.getAppWidgetIds(component(context, full))) update(context, manager, id);
    }
    private static Bitmap icon(Context context, String action, int color) {
        Drawable drawable = context.getDrawable(ControlAppearance.icon(action));
        int size = Math.round(24 * context.getResources().getDisplayMetrics().density);
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        if (drawable != null) { drawable.setTint(color); drawable.setBounds(0, 0, size, size); drawable.draw(new Canvas(bitmap)); }
        return bitmap;
    }
    public static void update(Context context, AppWidgetManager manager, int id) {
        if (!validId(context, id)) return;
        boolean full = isFull(context, id);
        RemoteViews views = new RemoteViews(context.getPackageName(), full ? R.layout.widget_all : R.layout.widget_single);
        try {
            JSONObject snapshot = ControlStore.read(context);
            JSONObject assignment = ControlStore.group(snapshot, "widgets").optJSONObject(String.valueOf(id));
            JSONObject pc = assignment == null ? null : ControlStore.pc(snapshot, assignment.optString("deviceId"));
            boolean dark = ControlAppearance.dark(context, snapshot);
            int foreground = context.getColor(dark ? R.color.remote_dark_foreground : R.color.remote_light_foreground);
            int muted = context.getColor(dark ? R.color.remote_dark_muted : R.color.remote_light_muted);
            views.setInt(R.id.widget_root, "setBackgroundColor", context.getColor(dark ? R.color.remote_dark_surface : R.color.remote_light_surface));
            views.setTextColor(R.id.widget_title, foreground);
            views.setTextColor(R.id.widget_brand, muted);
            views.setTextViewText(R.id.widget_title, pc == null ? (assignment == null ? "Choose a PC" : "PC removed") : pc.optString("name"));
            Intent configure = new Intent(context, WidgetConfigActivity.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).setData(android.net.Uri.parse("silentpower://widget/config/" + id));
            views.setOnClickPendingIntent(R.id.widget_title, PendingIntent.getActivity(context, 0, configure, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
            if (full) {
                int[] buttons = {R.id.widget_wake, R.id.widget_sleep, R.id.widget_shutdown, R.id.widget_restart, R.id.widget_lock};
                int[] icons = {R.id.icon_wake, R.id.icon_sleep, R.id.icon_shutdown, R.id.icon_restart, R.id.icon_lock};
                int[] labels = {R.id.label_wake, R.id.label_sleep, R.id.label_shutdown, R.id.label_restart, R.id.label_lock};
                for (int i = 0; i < ControlRules.ACTIONS.length; i++) {
                    String action = ControlRules.ACTIONS[i];
                    int tint = "shutdown".equals(action) || "restart".equals(action) ? context.getColor(dark ? R.color.remote_dark_danger : R.color.remote_light_danger) : foreground;
                    views.setImageViewBitmap(icons[i], icon(context, action, pc == null ? muted : tint));
                    views.setTextColor(labels[i], pc == null ? muted : tint);
                    views.setOnClickPendingIntent(buttons[i], pc == null ? PendingIntent.getActivity(context, 0, configure, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE) : ControlActionActivity.pending(context, "widget", id, action));
                    views.setContentDescription(buttons[i], ControlRules.label(action) + " " + (pc == null ? "PC" : pc.optString("name")));
                }
            } else {
                String action = assignment == null ? "wake" : assignment.optString("action", "wake");
                views.setTextViewText(R.id.widget_action_label, ControlRules.label(action));
                views.setTextColor(R.id.widget_action_label, foreground);
                views.setImageViewBitmap(R.id.widget_action_icon, icon(context, action, pc == null ? muted : foreground));
                views.setOnClickPendingIntent(R.id.widget_action, pc == null ? PendingIntent.getActivity(context, 0, configure, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE) : ControlActionActivity.pending(context, "widget", id, action));
                views.setContentDescription(R.id.widget_action, ControlRules.label(action) + " " + (pc == null ? "PC" : pc.optString("name")));
            }
            manager.updateAppWidget(id, views);
        } catch (Exception ignored) {
            views.setTextViewText(R.id.widget_title, "Open SilentPower");
            manager.updateAppWidget(id, views);
        }
    }
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) { for (int id : ids) update(context, manager, id); }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) { update(context, manager, id); }
    @Override public void onDeleted(Context context, int[] ids) {
        for (int id : ids) try { ControlStore.assign(context, "widgets", String.valueOf(id), null); } catch (Exception ignored) {}
    }
    @Override public void onRestored(Context context, int[] oldIds, int[] newIds) {
        for (int i = 0; i < Math.min(oldIds.length, newIds.length); i++) {
            try {
                JSONObject assignment = ControlStore.group(ControlStore.read(context), "widgets").optJSONObject(String.valueOf(oldIds[i]));
                if (assignment != null) { ControlStore.assign(context, "widgets", String.valueOf(newIds[i]), assignment); ControlStore.assign(context, "widgets", String.valueOf(oldIds[i]), null); }
            } catch (Exception ignored) {}
        }
        refreshAll(context);
    }
    @Override public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (Intent.ACTION_CONFIGURATION_CHANGED.equals(intent.getAction())) refreshAll(context);
    }
    public static class Single extends RemoteWidget {}
    public static class Full extends RemoteWidget {}
}