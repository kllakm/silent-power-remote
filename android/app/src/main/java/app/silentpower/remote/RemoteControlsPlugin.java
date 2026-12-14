package app.silentpower.remote;

import android.app.StatusBarManager;
import android.appwidget.AppWidgetManager;
import android.graphics.drawable.Icon;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "RemoteControls")
public class RemoteControlsPlugin extends Plugin {
    private final ExecutorService storage = Executors.newSingleThreadExecutor();
    private JSObject appearance() {
        boolean dark = (getContext().getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK) == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        boolean reduced = android.provider.Settings.Global.getFloat(getContext().getContentResolver(), android.provider.Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f;
        return new JSObject().put("dark", dark).put("reducedMotion", reduced);
    }
    @PluginMethod public void getAppearance(PluginCall call) { call.resolve(appearance()); }
    @Override protected void handleOnConfigurationChanged(android.content.res.Configuration configuration) {
        notifyListeners("appearanceChanged", appearance());
    }
    @Override protected void handleOnResume() { notifyListeners("appearanceChanged", appearance()); }
    @PluginMethod public void sync(PluginCall call) {
        storage.execute(() -> {
            try {
                JSArray devices = call.getArray("pcs", new JSArray());
                String relay = call.getString("relayUrl", "");
                URL url = new URL(relay);
                if (!"https".equals(url.getProtocol()) || url.getUserInfo() != null) throw new IllegalArgumentException("Invalid relay address.");
                String theme = call.getString("theme", "dark");
                if (!"light".equals(theme) && !"system".equals(theme)) theme = "dark";
                ControlStore.sync(getContext(), devices, call.getBoolean("confirmPower", true), theme, relay, call.getBoolean("relayEnabled", true));
                String selectedTheme = theme;
                getActivity().runOnUiThread(() -> {
                    boolean dark = "dark".equals(selectedTheme) || ("system".equals(selectedTheme) && appearance().optBoolean("dark"));
                    androidx.core.view.WindowInsetsControllerCompat bars = new androidx.core.view.WindowInsetsControllerCompat(getActivity().getWindow(), getActivity().getWindow().getDecorView());
                    bars.setAppearanceLightStatusBars(!dark);
                    bars.setAppearanceLightNavigationBars(!dark);
                });
                RemoteWidget.refreshAll(getContext());
                RemoteTileService.refresh(getContext());
                call.resolve();
            } catch (Exception error) { call.reject("Couldn't sync Android shortcuts."); }
        });
    }
    @PluginMethod public void getTiles(PluginCall call) {
        storage.execute(() -> {
            try {
                JSONObject tiles = ControlStore.group(ControlStore.read(getContext()), "tiles");
                JSArray result = new JSArray();
                for (int slot = 0; slot < 4; slot++) {
                    JSONObject tile = tiles.optJSONObject(String.valueOf(slot));
                    if (tile != null) result.put(new JSONObject(tile.toString()).put("slot", slot));
                }
                call.resolve(new JSObject().put("tiles", result));
            } catch (Exception error) { call.reject("Couldn't read tiles."); }
        });
    }
    @PluginMethod public void setTile(PluginCall call) {
        storage.execute(() -> {
            try {
                int slot = call.getInt("slot", -1);
                String action = call.getString("action", "");
                String id = call.getString("deviceId", "");
                if (!ControlRules.validSlot(slot) || !ControlRules.validAction(action) || ControlStore.pc(ControlStore.read(getContext()), id) == null) throw new IllegalArgumentException("Choose a paired PC and action.");
                ControlStore.assign(getContext(), "tiles", String.valueOf(slot), new JSONObject().put("deviceId", id).put("action", action));
                RemoteTileService.refresh(getContext());
                call.resolve();
            } catch (Exception error) { call.reject("Couldn't save this tile. Choose a paired PC and action."); }
        });
    }
    @PluginMethod public void clearTile(PluginCall call) {
        storage.execute(() -> {
            try {
                int slot = call.getInt("slot", -1);
                if (!ControlRules.validSlot(slot)) throw new IllegalArgumentException("Invalid slot.");
                ControlStore.assign(getContext(), "tiles", String.valueOf(slot), null);
                RemoteTileService.refresh(getContext());
                call.resolve();
            } catch (Exception error) { call.reject("Couldn't clear this tile."); }
        });
    }
    @PluginMethod public void requestTile(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                int slot = call.getInt("slot", -1);
                if (!ControlRules.validSlot(slot)) throw new IllegalArgumentException("Invalid slot.");
                if (Build.VERSION.SDK_INT < 33) { call.resolve(new JSObject().put("result", "manual")); return; }
                JSONObject snapshot = ControlStore.read(getContext());
                JSONObject tile = ControlStore.group(snapshot, "tiles").optJSONObject(String.valueOf(slot));
                JSONObject pc = tile == null ? null : ControlStore.pc(snapshot, tile.optString("deviceId"));
                if (pc == null) throw new IllegalArgumentException("Configure this tile first.");
                String action = tile.optString("action");
                StatusBarManager manager = getActivity().getSystemService(StatusBarManager.class);
                manager.requestAddTileService(RemoteTileService.component(getContext(), slot), ControlRules.label(action), Icon.createWithResource(getContext(), ControlAppearance.icon(action)), getActivity().getMainExecutor(), (result) -> {
                    String status = result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ADDED ? "added" : result == StatusBarManager.TILE_ADD_REQUEST_RESULT_TILE_ALREADY_ADDED ? "already" : "declined";
                    call.resolve(new JSObject().put("result", status));
                });
            } catch (Exception error) { call.reject("Couldn't open Quick Settings. Add the saved tile from the panel's Edit menu."); }
        });
    }
    @PluginMethod public void requestWidget(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
            boolean supported = manager.isRequestPinAppWidgetSupported();
            if (supported) getActivity().startActivity(new android.content.Intent(getActivity(), WidgetPinActivity.class).putExtra("full", call.getBoolean("full", false)));
            call.resolve(new JSObject().put("supported", supported));
        });
    }
    @PluginMethod public void discover(PluginCall call) {
        storage.execute(() -> {
            try {
                JSONObject report = LocalDiscovery.discover(call.getObject("pc"));
                call.resolve(report == null ? new JSObject() : new JSObject().put("address", report));
            } catch (Exception error) { call.reject("Couldn't search the local network."); }
        });
    }
    @PluginMethod public void recordActivity(PluginCall call) {
        storage.execute(() -> {
            try {
                ActivityStore.append(getContext(), call.getObject("event"));
                call.resolve();
            } catch (Exception error) { call.reject("Couldn't save this activity event."); }
        });
    }
    @PluginMethod public void getActivity(PluginCall call) {
        storage.execute(() -> {
            try { call.resolve(new JSObject().put("events", new JSArray(ActivityStore.read(getContext()).toString()))); }
            catch (Exception error) { call.reject("Couldn't read activity history."); }
        });
    }
    @PluginMethod public void clearActivity(PluginCall call) {
        storage.execute(() -> {
            try {
                String pcId = call.getString("pcId", "");
                if (pcId.isEmpty()) throw new IllegalArgumentException("Choose a PC.");
                ActivityStore.clear(getContext(), pcId);
                call.resolve();
            } catch (Exception error) { call.reject("Couldn't clear activity history."); }
        });
    }
}
