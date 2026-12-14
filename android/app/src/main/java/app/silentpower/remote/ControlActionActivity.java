package app.silentpower.remote;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;
import org.json.JSONObject;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;

/** Lightweight native confirmation/status window; no WebView or account required. */
public class ControlActionActivity extends Activity {
    private static final ExecutorService COMMANDS = Executors.newFixedThreadPool(2);
    private static final Set<String> BUSY = ConcurrentHashMap.newKeySet();
    private boolean sending;
    private AlertDialog dialog;
    public static Intent intent(Context context, String kind, int id, String action) {
        return new Intent(context, ControlActionActivity.class)
            .setData(Uri.parse("silentpower://control/" + kind + "/" + id + "/" + action))
            .putExtra("kind", kind).putExtra("controlId", id).putExtra("action", action);
    }
    public static PendingIntent pending(Context context, String kind, int id, String action) {
        return PendingIntent.getActivity(context, 0, intent(context, kind, id, action), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
    private JSONObject assignment(JSONObject snapshot) {
        String kind = getIntent().getStringExtra("kind");
        int id = getIntent().getIntExtra("controlId", -1);
        if ("tile".equals(kind) && ControlRules.validSlot(id)) return ControlStore.group(snapshot, "tiles").optJSONObject(String.valueOf(id));
        if ("widget".equals(kind) && RemoteWidget.validId(this, id)) return ControlStore.group(snapshot, "widgets").optJSONObject(String.valueOf(id));
        return null;
    }
    private JSONObject resolve(JSONObject snapshot, String action) {
        JSONObject assignment = assignment(snapshot);
        if (assignment == null || !ControlRules.validAction(action)) return null;
        if (!assignment.optBoolean("full") && !action.equals(assignment.optString("action"))) return null;
        return ControlStore.pc(snapshot, assignment.optString("deviceId"));
    }
    @Override public void onCreate(Bundle savedInstanceState) {
        ControlAppearance.theme(this, true);
        super.onCreate(savedInstanceState);
        setFinishOnTouchOutside(false);
        if (savedInstanceState != null && savedInstanceState.getBoolean("sending")) { finish(); return; }
        try {
            JSONObject snapshot = ControlStore.read(this);
            String action = getIntent().getStringExtra("action");
            JSONObject pc = resolve(snapshot, action);
            if (pc == null) { Toast.makeText(this, "This shortcut isn't paired. Open SilentPower to update it.", Toast.LENGTH_LONG).show(); finish(); return; }
            String title = ControlRules.label(action) + " " + pc.optString("name");
            boolean confirm = ControlRules.needsConfirm(action, snapshot.optBoolean("confirmPower", true));
            dialog = new AlertDialog.Builder(this, ControlAppearance.dialogTheme(this)).setTitle(confirm ? title + "?" : title)
                .setMessage(confirm ? "Unsaved work on the PC may be lost." : "Sending…")
                .setNegativeButton("Cancel", (d, which) -> finish()).create();
            dialog.setOnCancelListener((d) -> finish());
            if (confirm) dialog.setButton(AlertDialog.BUTTON_POSITIVE, ControlRules.label(action), (android.content.DialogInterface.OnClickListener) null);
            dialog.show();
            if (confirm) dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener((v) -> execute(action));
            if (!confirm) execute(action);
        } catch (Exception error) { Toast.makeText(this, "Couldn't open this shortcut. Open SilentPower and try again.", Toast.LENGTH_LONG).show(); finish(); }
    }
    private void execute(String action) {
        if (sending) return;
        JSONObject snapshot = ControlStore.read(this);
        JSONObject pc = resolve(snapshot, action);
        if (pc == null) { finish(); return; }
        String id = pc.optString("id");
        if (!BUSY.add(id)) { Toast.makeText(this, "A command is already being sent to this PC.", Toast.LENGTH_SHORT).show(); finish(); return; }
        sending = true;
        dialog.setCancelable(false);
        dialog.setMessage("Sending…");
        dialog.getButton(AlertDialog.BUTTON_NEGATIVE).setEnabled(false);
        if (dialog.getButton(AlertDialog.BUTTON_POSITIVE) != null) dialog.getButton(AlertDialog.BUTTON_POSITIVE).setEnabled(false);
        COMMANDS.execute(() -> {
            String message;
            try {
                JSONObject latest = ControlStore.read(this);
                JSONObject current = resolve(latest, action);
                if (current == null) throw new IllegalStateException("The PC was removed. Update this shortcut.");
                String oldAddress = current.optString("ip") + ":" + current.optInt("port");
                message = ControlCommand.run(latest, current, action);
                if (!oldAddress.equals(current.optString("ip") + ":" + current.optInt("port"))) {
                    try { ControlStore.write(this, latest); } catch (Exception ignored) { /* retried after the next address reply */ }
                }
                String via = message.endsWith("via Cloud") ? "cloud" : action.equals("wake") ? null : "lan";
                String kind = action.equals("wake") ? "wake_sent" : "cloud".equals(via) ? "request_forwarded" : "request_accepted";
                ActivityStore.record(this, current, action, kind, via, null);
            } catch (Exception error) {
                message = error.getMessage() == null ? "Couldn't send this command." : error.getMessage();
                boolean unconfirmed = error instanceof ControlCommand.CommandError
                    && ((ControlCommand.CommandError) error).outcome == ControlCommand.Outcome.UNCONFIRMED;
                String via = error instanceof ControlCommand.CommandError ? ((ControlCommand.CommandError) error).via : null;
                String kind = action.equals("wake") ? "wake_failed" : unconfirmed ? "request_unconfirmed" : "request_rejected";
                ActivityStore.record(this, pc, action, kind, via, message);
                if (unconfirmed) message += " The command may have been delivered. Check the PC before trying again.";
            }
            finally { BUSY.remove(id); }
            String outcome = message;
            new Handler(Looper.getMainLooper()).post(() -> {
                if (!isFinishing() && !isDestroyed()) {
                    Toast.makeText(this, outcome, Toast.LENGTH_LONG).show();
                    finish();
                }
            });
        });
    }
    @Override public void onSaveInstanceState(Bundle state) { state.putBoolean("sending", sending); super.onSaveInstanceState(state); }
    @Override public void onDestroy() { if (dialog != null) dialog.dismiss(); super.onDestroy(); }
}