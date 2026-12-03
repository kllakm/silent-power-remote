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
        dark = ControlAppearance.dark(this, ControlStore.read(this));
        setTheme(dark ? android.R.style.Theme_Material_NoActionBar : android.R.style.Theme_Material_Light_NoActionBar);
        super.onCreate(state);
        getWindow().setStatusBarColor(bg()); getWindow().setNavigationBarColor(bg());
        if (!dark && android.os.Build.VERSION.SDK_INT >= 23) getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (android.os.Build.VERSION.SDK_INT >= 26 ? android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0));
        setResult(RESULT_CANCELED);
        widgetId = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        if (!pinMode() && !RemoteWidget.validId(this, widgetId)) { finish(); return; }
        full = pinMode() ? getIntent().getBooleanExtra("full", false) : RemoteWidget.isFull(this, widgetId);
        try { build(); }
        catch (Exception error) { Toast.makeText(this, "Couldn't load PCs. Open SilentPower first.", Toast.LENGTH_LONG).show(); finish(); }
    }
    // Widget setup mirrors the in-app dialogs (SilentPower palette, follows the in-app theme).
    private boolean dark = true;
    private int bg() { return dark ? 0xFF161616 : 0xFFF4F4F4; }
    private int card() { return dark ? 0xFF262626 : 0xFFFFFFFF; }
    private int fg() { return dark ? 0xFFF2F2F2 : 0xFF1F1F1F; }
    private int muted() { return dark ? 0xFFA3A3A3 : 0xFF6B6B6B; }
    private int line() { return dark ? 0x2EFFFFFF : 0x2E1F1F1F; }
    private android.graphics.drawable.GradientDrawable shape(int fill, int stroke, int radius) {
        android.graphics.drawable.GradientDrawable d = new android.graphics.drawable.GradientDrawable();
        d.setColor(fill); d.setCornerRadius(dp(radius)); if (stroke != 0) d.setStroke(dp(1), stroke); return d;
    }
    private Button button(String text, boolean primary) {
        Button b = new Button(this);
        b.setText(text); b.setAllCaps(false); b.setTextSize(16); b.setStateListAnimator(null);
        b.setTextColor(primary ? (dark ? 0xFF1F1F1F : 0xFFFAFAFA) : fg());
        b.setBackground(primary ? shape(dark ? 0xFFF2F2F2 : 0xFF1F1F1F, 0, 14) : shape(0x00000000, line(), 14));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(52)); lp.topMargin = dp(12); b.setLayoutParams(lp);
        return b;
    }
    private Spinner picker(ArrayList<String> items, String description) {
        Spinner s = new Spinner(this, Spinner.MODE_DROPDOWN);
        ArrayAdapter<String> a = new ArrayAdapter<String>(this, android.R.layout.simple_spinner_item, items) {
            private android.view.View style(android.view.View v, boolean drop) {
                TextView t = (TextView) v; t.setTextColor(fg()); t.setTextSize(16);
                t.setPadding(dp(16), drop ? dp(14) : 0, dp(16), drop ? dp(14) : 0);
                t.setSingleLine(true); t.setEllipsize(android.text.TextUtils.TruncateAt.END);
                return t;
            }
            @Override public android.view.View getView(int i, android.view.View c, android.view.ViewGroup p) { return style(super.getView(i, c, p), false); }
            @Override public android.view.View getDropDownView(int i, android.view.View c, android.view.ViewGroup p) { return style(super.getDropDownView(i, c, p), true); }
        };
        s.setAdapter(a); s.setContentDescription(description);
        s.setBackground(shape(card(), line(), 14));
        s.setPopupBackgroundDrawable(shape(card(), line(), 14));
        s.setLayoutParams(new LinearLayout.LayoutParams(-1, dp(56)));
        return s;
    }
    private int dp(int value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private TextView label(String text) {
        TextView label = new TextView(this);
        label.setText(text);
        label.setTextSize(15);
        label.setTextColor(fg());
        label.setPadding(0, dp(20), 0, dp(8));
        return label;
    }
    private void build() {
        JSONObject snapshot = ControlStore.read(this);
        JSONArray devices = ControlStore.pcs(snapshot);
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setPadding(dp(20), dp(24), dp(20), dp(24));
        form.setBackground(shape(card(), line(), 20));
        TextView heading = label(full ? "All controls widget" : "Single action widget");
        heading.setTextSize(20); heading.setGravity(android.view.Gravity.CENTER);
        heading.setTypeface(android.graphics.Typeface.DEFAULT_BOLD); heading.setPadding(0, 0, 0, dp(4));
        form.addView(heading);
        if (devices.length() == 0) {
            form.addView(label("Pair a PC in SilentPower first."));
            Button open = button("Open SilentPower", true);
            open.setOnClickListener((v) -> { startActivity(new Intent(this, MainActivity.class)); finish(); });
            form.addView(open); show(form); return;
        }
        JSONObject current = ControlStore.group(snapshot, "widgets").optJSONObject(String.valueOf(widgetId));
        ArrayList<String> names = new ArrayList<>();
        ArrayList<String> ids = new ArrayList<>();
        for (int i = 0; i < devices.length(); i++) {
            JSONObject pc = devices.optJSONObject(i);
            if (pc != null) { names.add(pc.optString("name") + " · " + pc.optString("ip")); ids.add(pc.optString("id")); }
        }
        form.addView(label("PC"));
        Spinner pcPicker = picker(names, "PC");
        if (current != null) { int index = ids.indexOf(current.optString("deviceId")); if (index >= 0) pcPicker.setSelection(index); }
        form.addView(pcPicker);
        ArrayList<String> actions = new ArrayList<>();
        for (String action : ControlRules.ACTIONS) actions.add(ControlRules.label(action));
        Spinner actionPicker = picker(actions, "Action");
        if (current != null) { for (int i = 0; i < ControlRules.ACTIONS.length; i++) if (ControlRules.ACTIONS[i].equals(current.optString("action"))) actionPicker.setSelection(i); }
        if (!full) { form.addView(label("Action")); form.addView(actionPicker); }
        Button save = button(pinMode() ? "Add widget" : "Save widget", true);
        ((LinearLayout.LayoutParams) save.getLayoutParams()).topMargin = dp(24);
        form.addView(save);
        Button cancel = button("Cancel", false); cancel.setOnClickListener((v) -> finish()); form.addView(cancel);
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
        show(form);
    }
    /** App-style header: the SilentPower power mark tile beside the app name, as on the PC list. */
    private LinearLayout brand() {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL); row.setGravity(android.view.Gravity.CENTER_VERTICAL);
        android.widget.ImageView mark = new android.widget.ImageView(this);
        mark.setImageResource(R.drawable.ic_launcher_foreground);
        mark.setScaleType(android.widget.ImageView.ScaleType.FIT_CENTER);
        mark.setBackground(shape(0xFF0A0A0A, dark ? line() : 0, 12));
        mark.setImportantForAccessibility(android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        row.addView(mark, new LinearLayout.LayoutParams(dp(44), dp(44)));
        LinearLayout text = new LinearLayout(this); text.setOrientation(LinearLayout.VERTICAL);
        text.setPadding(dp(12), 0, 0, 0);
        TextView name = new TextView(this); name.setText("SilentPower"); name.setTextSize(20);
        name.setTextColor(fg()); name.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
        TextView sub = new TextView(this); sub.setText("Add a widget"); sub.setTextSize(13); sub.setTextColor(muted());
        text.addView(name); text.addView(sub); row.addView(text);
        return row;
    }
    private void show(LinearLayout form) {
        android.widget.FrameLayout page = new android.widget.FrameLayout(this);
        page.setPadding(dp(16), dp(48), dp(16), dp(24)); page.setBackgroundColor(bg());
        LinearLayout column = new LinearLayout(this); column.setOrientation(LinearLayout.VERTICAL);
        column.addView(brand());
        TextView intro = new TextView(this);
        intro.setText(full ? "Pick a PC for a widget with Wake, Sleep, Shut Down, Restart and Lock." : "Pick a PC and the action this widget runs with one tap.");
        intro.setTextSize(15); intro.setTextColor(muted()); intro.setPadding(dp(4), dp(20), dp(4), dp(16));
        column.addView(intro);
        column.addView(form, new LinearLayout.LayoutParams(-1, -2));
        TextView foot = new TextView(this);
        foot.setText("SilentPower by Kumalabs"); foot.setTextSize(12); foot.setTextColor(muted());
        foot.setGravity(android.view.Gravity.CENTER); foot.setPadding(0, dp(24), 0, 0);
        column.addView(foot);
        page.addView(column, new android.widget.FrameLayout.LayoutParams(-1, -2));
        android.widget.ScrollView scroll = new android.widget.ScrollView(this);
        scroll.setFillViewport(true); scroll.setBackgroundColor(bg()); scroll.addView(page); setContentView(scroll);
    }
}