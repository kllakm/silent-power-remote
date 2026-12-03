package app.silentpower.remote;

import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.service.quicksettings.Tile;
import android.service.quicksettings.TileService;
import org.json.JSONObject;

public class RemoteTileService extends TileService {
    protected int slot() { return 0; }
    public static ComponentName component(Context context, int slot) {
        Class<?>[] classes = {TileOne.class, TileTwo.class, TileThree.class, TileFour.class};
        if (!ControlRules.validSlot(slot)) throw new IllegalArgumentException("Invalid tile slot.");
        return new ComponentName(context, classes[slot]);
    }
    public static void refresh(Context context) {
        for (int slot = 0; slot < 4; slot++) TileService.requestListeningState(context, component(context, slot));
    }
    @Override public void onStartListening() {
        super.onStartListening();
        Tile tile = getQsTile();
        if (tile == null) return;
        try {
            JSONObject snapshot = ControlStore.read(this);
            JSONObject assignment = ControlStore.group(snapshot, "tiles").optJSONObject(String.valueOf(slot()));
            JSONObject pc = assignment == null ? null : ControlStore.pc(snapshot, assignment.optString("deviceId"));
            String action = assignment == null ? "" : assignment.optString("action");
            boolean configured = pc != null && ControlRules.validAction(action);
            tile.setLabel(configured ? ControlRules.label(action) + " · " + pc.optString("name") : "SilentPower " + (slot() + 1));
            tile.setIcon(Icon.createWithResource(this, configured ? ControlAppearance.icon(action) : R.drawable.ic_action_shutdown));
            tile.setState(Tile.STATE_INACTIVE);
            if (Build.VERSION.SDK_INT >= 29) tile.setSubtitle(configured ? "PC control" : "Not assigned");
            tile.updateTile();
        } catch (Exception error) { tile.setState(Tile.STATE_UNAVAILABLE); tile.updateTile(); }
    }
    @Override public void onClick() {
        super.onClick();
        unlockAndRun(() -> {
            try {
                JSONObject snapshot = ControlStore.read(this);
                JSONObject assignment = ControlStore.group(snapshot, "tiles").optJSONObject(String.valueOf(slot()));
                PendingIntent pending;
                if (assignment != null && ControlStore.pc(snapshot, assignment.optString("deviceId")) != null) {
                    pending = ControlActionActivity.pending(this, "tile", slot(), assignment.optString("action"));
                } else {
                    Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                    pending = PendingIntent.getActivity(this, 40 + slot(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                }
                if (Build.VERSION.SDK_INT >= 34) startActivityAndCollapse(pending);
                else {
                    Intent intent = assignment == null ? new Intent(this, MainActivity.class) : ControlActionActivity.intent(this, "tile", slot(), assignment.optString("action"));
                    startActivityAndCollapse(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                }
            } catch (Exception ignored) { /* remain inert if pairing storage is unavailable */ }
        });
    }
    public static class TileOne extends RemoteTileService { @Override protected int slot() { return 0; } }
    public static class TileTwo extends RemoteTileService { @Override protected int slot() { return 1; } }
    public static class TileThree extends RemoteTileService { @Override protected int slot() { return 2; } }
    public static class TileFour extends RemoteTileService { @Override protected int slot() { return 3; } }
}