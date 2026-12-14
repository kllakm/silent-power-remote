package app.silentpower.remote;

/** Shared command rules, independent of Android so they can be tested on any JVM. */
public final class ControlRules {
    public static final String[] ACTIONS = {"wake", "sleep", "shutdown", "restart", "lock"};
    public static final int LAN_TIMEOUT_MS = 1500;
    public static final int DISCOVERY_TIMEOUT_MS = 1200;
    public static final int RELAY_TIMEOUT_MS = 6000;
    private ControlRules() {}
    public static void requireRelayEnabled(boolean enabled) throws java.io.IOException {
        if (!enabled) throw new java.io.IOException("Couldn't reach the PC on your local network. Relay fallback is turned off.");
    }
    public static boolean validAction(String action) {
        for (String candidate : ACTIONS) if (candidate.equals(action)) return true;
        return false;
    }
    public static boolean needsConfirm(String action, boolean enabled) {
        return enabled && ("shutdown".equals(action) || "restart".equals(action));
    }
    public static boolean validSlot(int slot) { return slot >= 0 && slot < 4; }
    public static boolean validIp(String ip) {
        if (ip == null) return false;
        String[] parts = ip.split("\\.", -1);
        if (parts.length != 4) return false;
        for (String part : parts) {
            if (!part.matches("[0-9]{1,3}")) return false;
            if (Integer.parseInt(part) > 255) return false;
        }
        return true;
    }
    public static byte[] magicPacket(String mac) {
        String hex = mac == null ? "" : mac.replaceAll("[^0-9a-fA-F]", "");
        if (hex.length() != 12) throw new IllegalArgumentException("This PC has no valid MAC address saved.");
        byte[] packet = new byte[102];
        for (int i = 0; i < 6; i++) packet[i] = (byte) 255;
        for (int i = 0; i < 96; i++) packet[6 + i] = (byte) Integer.parseInt(hex.substring((i % 6) * 2, (i % 6) * 2 + 2), 16);
        return packet;
    }
    public static String label(String action) {
        if ("shutdown".equals(action)) return "Shut Down";
        if (action == null || action.isEmpty()) return "SilentPower";
        return Character.toUpperCase(action.charAt(0)) + action.substring(1);
    }
}