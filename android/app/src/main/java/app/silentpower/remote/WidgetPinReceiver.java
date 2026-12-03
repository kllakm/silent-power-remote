package app.silentpower.remote;

import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONObject;

/** Receives only an explicit pin callback; it cannot run power actions. */
public class WidgetPinReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context context, Intent intent) {
        String draftId = intent.getStringExtra("draftId");
        int id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (draftId == null || !RemoteWidget.validId(context, id)) return;
        try {
            JSONObject snapshot = ControlStore.read(context);
            JSONObject draft = ControlStore.group(snapshot, "drafts").optJSONObject(draftId);
            if (draft == null || System.currentTimeMillis() - draft.optLong("created") > 3600000 || draft.optBoolean("full") != RemoteWidget.isFull(context, id)) return;
            if (ControlStore.pc(snapshot, draft.optString("deviceId")) == null) return;
            ControlStore.assign(context, "widgets", String.valueOf(id), draft);
            ControlStore.assign(context, "drafts", draftId, null);
            RemoteWidget.update(context, AppWidgetManager.getInstance(context), id);
        } catch (Exception ignored) { /* remain unconfigured, never run commands */ }
    }
}