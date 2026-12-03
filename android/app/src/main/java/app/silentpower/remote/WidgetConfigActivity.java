package app.silentpower.remote;

import android.app.Activity;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.ArrayList;
import java.util.UUID;

/** Launcher configuration is exported; it only configures owned widgets and never executes commands. */
public class WidgetConfigActivity extends Activity {
    protected boolean pinMode() { return false; }
    private int widgetId;
    private boolean full;
    @Override public void onCreate(Bundle state) {
        ControlAppearance.theme(this, false);
        super.onCreate(state);
        setResult(RESULT_CANCELED);
        widgetId = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (!pinMode() && !RemoteWidget.validId(this, widgetId)) { finish(); return; }
        full = pinMode() ? getIntent().getBooleanExtra("full", false) : RemoteWidget.isFull(this, widgetId);
        try { build(); }
        catch (Exception error) { Toast.makeText(this, "Couldn't load PCs. Open SilentPower first.", Toast.LENGTH_LONG).show(); finish(); }
    }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private TextView label(String text) {
        TextView label = new TextView(this);
        label.setText(text);
        label.setTextSize(16);
        label.setPadding(0, dp(20), 0, dp(8));
        return label;
    }
    private void build() {
        JSONObject snapshot = ControlStore.read(this);
        JSONArray devices = ControlStore.pcs(snapshot);
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(24), dp(48), dp(24), dp(24));
        TextView heading = label(full ? "All controls widget" : "Single action widget");
        heading.setTextSize(24);
        form.addView(heading);
        if (devices.length() == 0) {
            form.addView(label("Pair a PC in SilentPower first."));
            Button open = new Button(this); open.setText("Open SilentPower"); open.setMinHeight(dp(48));
            open.setOnClickListener((v) -> { startActivity(new Intent(this, MainActivity.class)); finish(); });
            form.addView(open); setContentView(form); return;
        }
        JSONObject current = ControlStore.group(snapshot, "widgets").optJSONObject(String.valueOf(widgetId));
        ArrayList<String> names = new ArrayList<>();
        ArrayList<String> ids = new ArrayList<>();
        for (int i = 0; i < devices.length(); i++) {
            JSONObject pc = devices.optJSONObject(i);
            if (pc != null) { names.add(pc.optString("name") + " · " + pc.optString("ip")); ids.add(pc.optString("id")); }
        }
        form.addView(label("PC"));
        Spinner pcPicker = new Spinner(this);
        ArrayAdapter<String> pcAdapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, names);
        pcPicker.setAdapter(pcAdapter); pcPicker.setMinimumHeight(dp(56)); pcPicker.setContentDescription("PC");
        if (current != null) { int index = ids.indexOf(current.optString("deviceId")); if (index >= 0) pcPicker.setSelection(index); }
        form.addView(pcPicker);
        Spinner actionPicker = new Spinner(this);
        ArrayList<String> actions = new ArrayList<>();
        for (String action : ControlRules.ACTIONS) actions.add(ControlRules.label(action));
        actionPicker.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, actions));
        actionPicker.setMinimumHeight(dp(56)); actionPicker.setContentDescription("Action");
        if (current != null) { for (int i = 0; i < ControlRules.ACTIONS.length; i++) if (ControlRules.ACTIONS[i].equals(current.optString("action"))) actionPicker.setSelection(i); }
        if (!full) { form.addView(label("Action")); form.addView(actionPicker); }
        Button save = new Button(this); save.setText(pinMode() ? "Add widget" : "Save widget"); save.setMinHeight(dp(56));
        form.addView(save);
        Button cancel = new Button(this); cancel.setText("Cancel"); cancel.setMinHeight(dp(48)); cancel.setOnClickListener((v) -> finish()); form.addView(cancel);
        save.setOnClickListener((v) -> {
            try {
                String id = ids.get(pcPicker.getSelectedItemPosition());
                if (ControlStore.pc(ControlStore.read(this), id) == null) throw new IllegalStateException("This PC was removed.");
                JSONObject assignment = new JSONObject().put("deviceId", id).put("full", full).put("action", ControlRules.ACTIONS[actionPicker.getSelectedItemPosition()]);
                if (pinMode()) {
                    AppWidgetManager manager = AppWidgetManager.getInstance(this);
                    String draftId = UUID.randomUUID().toString();
                    assignment.put("created", System.currentTimeMillis());
                    // Pinning does not run a launcher's configuration activity; persist a draft first.
                    ControlStore.assign(this, "drafts", draftId, assignment);
                    Intent callback = new Intent(this, WidgetPinReceiver.class).setData(android.net.Uri.parse("silentpower://widget/pin/" + draftId)).putExtra("draftId", draftId);
                    // Launcher must fill EXTRA_APPWIDGET_ID; the explicit receiver only accepts a saved nonce + owned widget.
                    PendingIntent pending = PendingIntent.getBroadcast(this, 0, callback, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
                    boolean accepted = manager.requestPinAppWidget(RemoteWidget.component(this, full), null, pending);
                    if (!accepted) { ControlStore.assign(this, "drafts", draftId, null); Toast.makeText(this, "Add SilentPower from your home screen's Widgets menu.", Toast.LENGTH_LONG).show(); }
                } else {
                    ControlStore.assign(this, "widgets", String.valueOf(widgetId), assignment);
                    RemoteWidget.update(this, AppWidgetManager.getInstance(this), widgetId);
                    setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId));
                }
                finish();
            } catch (Exception error) { Toast.makeText(this, "Couldn't save this widget. Open SilentPower and try again.", Toast.LENGTH_LONG).show(); }
        });
        android.widget.ScrollView scroll = new android.widget.ScrollView(this); scroll.addView(form); setContentView(scroll);
    }
}