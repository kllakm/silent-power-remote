package app.silentpower.remote;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.UUID;

/** App-private, backup-disabled event history. It contains no pairing credentials. */
public final class ActivityStore {
    private static final int LIMIT = 100;
    private ActivityStore() {}
    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("activity_v1", Context.MODE_PRIVATE);
    }
    public static synchronized JSONArray read(Context context) {
        try { return new JSONArray(prefs(context).getString("events", "[]")); }
        catch (Exception error) { return new JSONArray(); }
    }
    private static boolean valid(JSONObject event) {
        if (event == null) return false;
        String kind = event.optString("kind");
        String action = event.optString("action");
        return !event.optString("id").isEmpty() && !event.optString("pcId").isEmpty()
            && !event.optString("pcName").isEmpty() && event.optLong("at") > 0
            && ControlRules.validAction(action)
            && (kind.equals("request_accepted") || kind.equals("request_forwarded") || kind.equals("request_rejected")
                || kind.equals("request_unconfirmed") || kind.equals("wake_sent") || kind.equals("wake_failed")
                || kind.equals("reachable") || kind.equals("startup_unconfirmed"))
            && (event.optString("source").equals("app") || event.optString("source").equals("shortcut"));
    }
    public static synchronized void append(Context context, JSONObject event) {
        if (!valid(event)) throw new IllegalArgumentException("Invalid activity event.");
        JSONArray events = read(context);
        JSONArray next = new JSONArray();
        next.put(event);
        for (int i = 0; i < events.length() && next.length() < LIMIT; i++) {
            JSONObject previous = events.optJSONObject(i);
            if (valid(previous) && !previous.optString("id").equals(event.optString("id"))) next.put(previous);
        }
        if (!prefs(context).edit().putString("events", next.toString()).commit()) throw new IllegalStateException("Couldn't save activity.");
    }
    public static synchronized void record(Context context, JSONObject pc, String action, String kind, String via, String detail) {
        JSONObject event = new JSONObject();
        try {
            event.put("id", UUID.randomUUID().toString()).put("pcId", pc.optString("id"))
                .put("pcName", pc.optString("name")).put("action", action).put("kind", kind)
                .put("at", System.currentTimeMillis()).put("source", "shortcut");
            if (via != null && !via.isEmpty()) event.put("via", via);
            if (detail != null && !detail.isEmpty()) event.put("detail", detail.substring(0, Math.min(500, detail.length())));
            append(context, event);
        } catch (Exception ignored) { /* History must never change a command outcome. */ }
    }
    public static synchronized void clear(Context context, String pcId) {
        JSONArray events = read(context);
        JSONArray next = new JSONArray();
        for (int i = 0; i < events.length(); i++) {
            JSONObject event = events.optJSONObject(i);
            if (valid(event) && !event.optString("pcId").equals(pcId)) next.put(event);
        }
        if (!prefs(context).edit().putString("events", next.toString()).commit()) throw new IllegalStateException("Couldn't clear activity.");
    }
}
