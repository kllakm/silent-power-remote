package app.silentpower.remote;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONArray;
import org.json.JSONObject;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Device-private encrypted snapshot. Browser localStorage remains authoritative for pairings. */
public final class ControlStore {
    private static final String ALIAS = "silentpower-native-controls-v1";
    private ControlStore() {}
    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("native_controls_v1", Context.MODE_PRIVATE);
    }
    private static SecretKey key() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }
    public static synchronized JSONObject read(Context context) {
        String encrypted = prefs(context).getString("snapshot", null);
        if (encrypted == null) return new JSONObject();
        try {
            String[] parts = encrypted.split(":", 2);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
            return new JSONObject(new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), java.nio.charset.StandardCharsets.UTF_8));
        } catch (Exception error) { throw new IllegalStateException("Couldn't read shortcuts. Open SilentPower and try again.", error); }
    }
    public static synchronized void write(Context context, JSONObject snapshot) {
        try {
            snapshot.put("version", 1);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key());
            byte[] bytes = cipher.doFinal(snapshot.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            String encrypted = Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":" + Base64.encodeToString(bytes, Base64.NO_WRAP);
            if (!prefs(context).edit().putString("snapshot", encrypted).commit()) throw new IllegalStateException("Couldn't save shortcuts.");
        } catch (Exception error) { throw new IllegalStateException("Couldn't save shortcuts.", error); }
    }
    public static JSONArray pcs(JSONObject snapshot) { return snapshot.optJSONArray("pcs") == null ? new JSONArray() : snapshot.optJSONArray("pcs"); }
    public static JSONObject pc(JSONObject snapshot, String id) {
        JSONArray devices = pcs(snapshot);
        for (int i = 0; i < devices.length(); i++) {
            JSONObject pc = devices.optJSONObject(i);
            if (pc != null && pc.optString("id").equals(id)) return pc;
        }
        return null;
    }
    public static JSONObject group(JSONObject snapshot, String name) {
        JSONObject group = snapshot.optJSONObject(name);
        return group == null ? new JSONObject() : group;
    }
    public static synchronized void sync(Context context, JSONArray devices, boolean confirm, String theme, String relay, boolean relayEnabled) throws Exception {
        JSONObject snapshot = read(context);
        JSONArray validated = new JSONArray();
        for (int i = 0; i < devices.length(); i++) {
            JSONObject pc = devices.getJSONObject(i);
            if (pc.optString("id").isEmpty() || pc.optString("token").isEmpty() || pc.optString("token").contains("\n") || pc.optString("token").contains("\r")) continue;
            if (!ControlRules.validIp(pc.optString("ip")) || pc.optInt("port") < 1 || pc.optInt("port") > 65535) continue;
            // Keep legacy pairings for Wake, but never retain malformed signing keys.
            JSONObject stored = new JSONObject(pc.toString());
            if (!ControlSigning.validKey(stored.optString("commandKey", null))) stored.remove("commandKey");
            validated.put(stored);
        }
        snapshot.put("pcs", validated).put("confirmPower", confirm).put("theme", theme).put("relayUrl", relay).put("relayEnabled", relayEnabled);
        JSONObject tiles = group(snapshot, "tiles");
        for (int slot = 0; slot < 4; slot++) {
            JSONObject tile = tiles.optJSONObject(String.valueOf(slot));
            if (tile != null && pc(snapshot, tile.optString("deviceId")) == null) tiles.remove(String.valueOf(slot));
        }
        snapshot.put("tiles", tiles);
        JSONObject drafts = group(snapshot, "drafts");
        java.util.ArrayList<String> expired = new java.util.ArrayList<>();
        java.util.Iterator<String> keys = drafts.keys();
        while (keys.hasNext()) {
            String id = keys.next();
            JSONObject draft = drafts.optJSONObject(id);
            if (draft == null || System.currentTimeMillis() - draft.optLong("created") > 3600000 || pc(snapshot, draft.optString("deviceId")) == null) expired.add(id);
        }
        for (String id : expired) drafts.remove(id);
        snapshot.put("drafts", drafts);
        write(context, snapshot);
    }
    public static synchronized void assign(Context context, String groupName, String key, JSONObject assignment) throws Exception {
        JSONObject snapshot = read(context);
        JSONObject group = group(snapshot, groupName);
        if (assignment == null) group.remove(key); else group.put(key, assignment);
        snapshot.put(groupName, group);
        write(context, snapshot);
    }
}