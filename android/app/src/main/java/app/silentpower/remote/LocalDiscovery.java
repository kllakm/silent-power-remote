package app.silentpower.remote;

import org.json.JSONObject;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Enumeration;
import java.util.LinkedHashSet;
import java.util.Set;

/** Signed, read-only UDP discovery. No pairing token or signing key is broadcast. */
public final class LocalDiscovery {
    private LocalDiscovery() {}

    /** Returns a verified fresh address report, or null when local discovery cannot find this PC. */
    public static JSONObject discover(JSONObject pc) {
        String key = pc.optString("commandKey", null);
        String id = pc.optString("id");
        int port = pc.optInt("port");
        if (!ControlSigning.validKey(key) || id.isEmpty() || port < 1 || port > 65535) return null;
        byte[] nonceBytes = new byte[16];
        new SecureRandom().nextBytes(nonceBytes);
        String nonce = Base64.getUrlEncoder().withoutPadding().encodeToString(nonceBytes);
        long now = System.currentTimeMillis() / 1000L;
        try (DatagramSocket socket = new DatagramSocket(null)) {
            socket.bind(new InetSocketAddress("0.0.0.0", 0));
            socket.setBroadcast(true);
            socket.setSoTimeout(250);
            byte[] request = new JSONObject().put("v", 1).put("id", id).put("nonce", nonce).toString().getBytes(StandardCharsets.UTF_8);
            for (String target : targets(pc.optString("ip"))) {
                try { socket.send(new DatagramPacket(request, request.length, InetAddress.getByName(target), port)); }
                catch (IOException ignored) { /* another local broadcast target may work */ }
            }
            long deadline = System.nanoTime() + ControlRules.DISCOVERY_TIMEOUT_MS * 1_000_000L;
            byte[] buffer = new byte[512];
            while (System.nanoTime() < deadline) {
                DatagramPacket packet = new DatagramPacket(buffer, buffer.length);
                try { socket.receive(packet); }
                catch (SocketTimeoutException ignored) { continue; }
                try {
                    JSONObject report = new JSONObject(new String(packet.getData(), packet.getOffset(), packet.getLength(), StandardCharsets.UTF_8));
                    if (report.optInt("v") != 1 || !nonce.equals(report.optString("nonce"))) continue;
                    if (ControlSigning.verifyDiscovery(key, id, report.optString("ip"), report.optInt("port"),
                            report.optLong("ts", -1), nonce, report.optString("sig", null), now)) return report;
                } catch (Exception ignored) { /* unrelated local UDP traffic */ }
            }
        } catch (Exception ignored) { /* local-only mode continues without a relay request */ }
        return null;
    }

    private static Set<String> targets(String savedIp) {
        Set<String> targets = new LinkedHashSet<>();
        targets.add("255.255.255.255");
        if (ControlRules.validIp(savedIp)) targets.add(savedIp.substring(0, savedIp.lastIndexOf('.') + 1) + "255");
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            while (interfaces != null && interfaces.hasMoreElements()) {
                NetworkInterface network = interfaces.nextElement();
                if (!network.isUp() || network.isLoopback()) continue;
                for (InterfaceAddress address : network.getInterfaceAddresses()) {
                    if (!(address.getAddress() instanceof Inet4Address)) continue;
                    InetAddress broadcast = address.getBroadcast();
                    if (broadcast != null) targets.add(broadcast.getHostAddress());
                }
            }
        } catch (Exception ignored) { /* global and saved-subnet broadcasts remain available */ }
        return targets;
    }
}
