package app.silentpower.remote;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/** Pure JVM signing; no Android or JSON dependencies. */
public final class ControlSigning {
    public static final String UPDATE_MESSAGE = "Update SilentPower on this PC, then scan its new QR code. Reinstall over the current version—do not uninstall or reset pairing.";
    private ControlSigning() {}

    public static boolean validKey(String hex) {
        return hex != null && hex.matches("[0-9a-fA-F]{64}");
    }

    public static byte[] canonical(String deviceId, String action, long ts, String nonce) {
        if (deviceId == null || deviceId.isEmpty() || deviceId.contains("\n") || deviceId.contains("\r"))
            throw new IllegalArgumentException("Invalid device ID.");
        if (!ControlRules.validAction(action) || "wake".equals(action))
            throw new IllegalArgumentException("Invalid signed action.");
        if (ts < 0 || nonce == null || !nonce.matches("[A-Za-z0-9_-]{21}[AQgw]"))
            throw new IllegalArgumentException("Invalid command timestamp or nonce.");
        return ("SilentPower-command-v2\n" + deviceId + "\n" + action + "\n" + ts + "\n" + nonce)
            .getBytes(StandardCharsets.UTF_8);
    }

    public static String sign(String hex, String deviceId, String action, long ts, String nonce)
            throws GeneralSecurityException {
        if (!validKey(hex)) throw new IllegalArgumentException(UPDATE_MESSAGE);
        byte[] key = new byte[32];
        for (int i = 0; i < key.length; i++) key[i] = (byte) Integer.parseInt(hex.substring(i * 2, i * 2 + 2), 16);
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        return Base64.getUrlEncoder().withoutPadding().encodeToString(mac.doFinal(canonical(deviceId, action, ts, nonce)));
    }

    /** Verifies a PC-signed LAN address relayed by the cloud; returns false for anything untrusted. */
    public static boolean verifyAddress(String hex, String deviceId, String ip, int port, long ts, String sig, long nowSeconds) {
        return verifyAddressSignature(hex, deviceId, ip, port, ts, null, sig, nowSeconds);
    }

    /** A discovery response also authenticates the request's random nonce, preventing replayed old addresses. */
    public static boolean verifyDiscovery(String hex, String deviceId, String ip, int port, long ts, String nonce, String sig, long nowSeconds) {
        try {
            if (nonce == null || !nonce.matches("[A-Za-z0-9_-]{21}[AQgw]") || Base64.getUrlDecoder().decode(nonce).length != 16) return false;
        } catch (Exception error) { return false; }
        return verifyAddressSignature(hex, deviceId, ip, port, ts, nonce, sig, nowSeconds);
    }

    private static boolean verifyAddressSignature(String hex, String deviceId, String ip, int port, long ts, String nonce, String sig, long nowSeconds) {
        try {
            if (!validKey(hex) || sig == null || deviceId == null || deviceId.isEmpty() || deviceId.contains("\n") || deviceId.contains("\r")) return false;
            if (!ControlRules.validIp(ip) || port < 1 || port > 65535) return false;
            if (ts > nowSeconds + 120 || nowSeconds - ts > 600) return false;
            byte[] key = new byte[32];
            for (int i = 0; i < key.length; i++) key[i] = (byte) Integer.parseInt(hex.substring(i * 2, i * 2 + 2), 16);
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            String canonical = nonce == null
                ? "SilentPower-address-v1\n" + deviceId + "\n" + ip + "\n" + port + "\n" + ts
                : "SilentPower-discovery-v1\n" + deviceId + "\n" + ip + "\n" + port + "\n" + ts + "\n" + nonce;
            byte[] expected = mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8));
            return java.security.MessageDigest.isEqual(Base64.getUrlEncoder().withoutPadding().encodeToString(expected).getBytes(StandardCharsets.UTF_8), sig.getBytes(StandardCharsets.UTF_8));
        } catch (Exception error) { return false; }
    }
}
