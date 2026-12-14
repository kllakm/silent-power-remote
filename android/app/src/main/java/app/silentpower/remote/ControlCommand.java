package app.silentpower.remote;

import org.json.JSONObject;
import java.io.IOException;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.URL;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

public final class ControlCommand {
    public enum Outcome { REJECTED, UNCONFIRMED }
    public static final class CommandError extends IOException {
        public final Outcome outcome;
        public final String via;
        CommandError(String message, Outcome outcome, String via) {
            super(message);
            this.outcome = outcome;
            this.via = via;
        }
    }
    private static final ScheduledExecutorService TIMEOUTS = Executors.newSingleThreadScheduledExecutor();
    private ControlCommand() {}
    public static String run(JSONObject snapshot, JSONObject pc, String action) throws Exception {
        if (!ControlRules.validAction(action)) throw new IllegalArgumentException("Unknown action.");
        if ("wake".equals(action)) {
            wake(pc);
            return "Wake signal sent to " + pc.optString("name") + ". Startup isn't confirmed. Open SilentPower to check the connection.";
        }
        String commandKey = pc.optString("commandKey", null);
        if (!ControlSigning.validKey(commandKey)) throw new IOException(ControlSigning.UPDATE_MESSAGE);
        byte[] nonceBytes = new byte[16];
        new java.security.SecureRandom().nextBytes(nonceBytes);
        String nonce = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(nonceBytes);
        long ts = System.currentTimeMillis() / 1000L;
        String deviceId = pc.optString("id");
        JSONObject envelope = new JSONObject().put("v", 2).put("deviceId", deviceId)
            .put("action", action).put("ts", ts).put("nonce", nonce)
            .put("sig", ControlSigning.sign(commandKey, deviceId, action, ts, nonce));
        String ip = pc.optString("ip");
        int port = pc.optInt("port");
        if (!ControlRules.validIp(ip) || port < 1 || port > 65535) throw new IllegalArgumentException("Pair this PC again to update its address.");
        Integer response = null;
        try { response = post(new URL("http://" + ip + ":" + port + "/v2/power"), envelope.toString(), ControlRules.LAN_TIMEOUT_MS); }
        catch (IOException ignored) { /* transport failure only: try every local path first */ }
        if (response == null) {
            JSONObject discovered = LocalDiscovery.discover(pc);
            if (discovered != null && applyAddressReport(pc, discovered)) {
                // Reuse the exact signed envelope. Durable replay protection turns a
                // repeated delivery into an acknowledgement without executing twice.
                try { response = post(new URL("http://" + pc.optString("ip") + ":" + pc.optInt("port") + "/v2/power"), envelope.toString(), ControlRules.LAN_TIMEOUT_MS); }
                catch (IOException ignored) { /* relay is the last resort */ }
            }
        }
        if (response != null) {
            check(response, false);
            return ControlRules.label(action) + " sent to " + pc.optString("name");
        }
        try { ControlRules.requireRelayEnabled(snapshot.optBoolean("relayEnabled", true)); }
        catch (IOException error) { throw new CommandError(error.getMessage(), Outcome.UNCONFIRMED, null); }
        URL relay = new URL(snapshot.optString("relayUrl").replaceAll("/+$", "") + "/v2/power");
        if (!"https".equals(relay.getProtocol()) || relay.getUserInfo() != null) throw new IllegalArgumentException("Open SilentPower to update the relay address.");
        JSONObject body = new JSONObject().put("deviceId", pc.optString("id")).put("token", pc.optString("token")).put("command", envelope);
        int relayStatus;
        StringBuilder reply = new StringBuilder();
        try { relayStatus = post(relay, body.toString(), ControlRules.RELAY_TIMEOUT_MS, reply); }
        catch (IOException error) { throw new CommandError("Couldn't confirm delivery to " + pc.optString("name") + ".", Outcome.UNCONFIRMED, "cloud"); }
        check(relayStatus, true);
        applyAddress(pc, reply.toString());
        return ControlRules.label(action) + " sent to " + pc.optString("name") + " via Cloud";
    }
    /** The local attempt already failed; adopt the PC's signed new address so the next tap goes local. */
    static boolean applyAddress(JSONObject pc, String reply) {
        try { return applyAddressReport(pc, new JSONObject(reply).optJSONObject("address")); }
        catch (Exception error) { return false; }
    }
    static boolean applyAddressReport(JSONObject pc, JSONObject address) {
        return applyAddressReport(pc, address, System.currentTimeMillis() / 1000L);
    }
    static boolean applyAddressReport(JSONObject pc, JSONObject address, long now) {
        try {
            if (address == null || address.optInt("v") != 1) return false;
            String ip = address.optString("ip");
            int port = address.optInt("port");
            long ts = address.optLong("ts", -1);
            String sig = address.optString("sig", null);
            String nonce = address.optString("nonce", null);
            boolean verified = nonce == null
                ? ControlSigning.verifyAddress(pc.optString("commandKey", null), pc.optString("id"), ip, port, ts, sig, now)
                : ControlSigning.verifyDiscovery(pc.optString("commandKey", null), pc.optString("id"), ip, port, ts, nonce, sig, now);
            if (!verified || (ip.equals(pc.optString("ip")) && port == pc.optInt("port"))) return false;
            pc.put("ip", ip).put("port", port);
            return true;
        } catch (Exception error) { return false; }
    }
    private static int post(URL url, String body, int timeout) throws IOException { return post(url, body, timeout, null); }
    private static int post(URL url, String body, int timeout, StringBuilder reply) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) url.openConnection();
        connection.setInstanceFollowRedirects(false);
        connection.setConnectTimeout(timeout);
        connection.setReadTimeout(timeout);
        connection.setRequestMethod("POST");
        connection.setUseCaches(false);
        ScheduledFuture<?> deadline = TIMEOUTS.schedule(connection::disconnect, timeout, TimeUnit.MILLISECONDS);
        try {
            if (body != null) {
                byte[] bytes = body.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                connection.setRequestProperty("Content-Type", "application/json");
                connection.setDoOutput(true);
                connection.setFixedLengthStreamingMode(bytes.length);
                try (java.io.OutputStream output = connection.getOutputStream()) { output.write(bytes); }
            }
            int status = connection.getResponseCode();
            if (reply != null && status >= 200 && status < 300) {
                try (java.io.InputStream input = connection.getInputStream()) {
                    byte[] buffer = new byte[2048];
                    int total = 0, read;
                    java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
                    while (total < 8192 && (read = input.read(buffer)) != -1) { out.write(buffer, 0, read); total += read; }
                    reply.append(out.toString("UTF-8"));
                } catch (IOException ignored) { /* the command was still forwarded */ }
            }
            return status;
        } finally { deadline.cancel(false); connection.disconnect(); }
    }
    private static void check(int status, boolean cloud) throws IOException {
        if (status >= 200 && status < 300) return;
        // Once the LAN response is missing, even a relay rejection cannot prove the PC did nothing.
        Outcome outcome = cloud || status >= 500 ? Outcome.UNCONFIRMED : Outcome.REJECTED;
        String via = cloud ? "cloud" : "lan";
        if (status == 409) throw new CommandError(ControlSigning.UPDATE_MESSAGE, outcome, via);
        if ((status == 404 || status == 410) && !cloud) throw new CommandError(ControlSigning.UPDATE_MESSAGE, outcome, via);
        if (status == 401) throw new CommandError("Pairing was rejected. Pair the PC again.", outcome, via);
        if (status == 404 && cloud) throw new CommandError("The PC is offline.", outcome, via);
        if (status == 429) throw new CommandError("Too many commands. Wait a moment and try again.", outcome, via);
        String message = status >= 500
            ? "The " + (cloud ? "relay" : "PC") + " could not confirm delivery (" + status + ")."
            : "The " + (cloud ? "relay" : "PC") + " returned an error (" + status + ").";
        throw new CommandError(message, outcome, via);
    }
    private static void wake(JSONObject pc) throws Exception {
        byte[] packet = ControlRules.magicPacket(pc.optString("mac"));
        String ip = pc.optString("ip");
        String subnet = ControlRules.validIp(ip) ? ip.substring(0, ip.lastIndexOf('.') + 1) + "255" : "255.255.255.255";
        int sent = 0;
        try (DatagramSocket socket = new DatagramSocket(null)) {
            socket.bind(new InetSocketAddress("0.0.0.0", 0));
            socket.setBroadcast(true);
            for (String address : new String[] {"255.255.255.255", subnet}) {
                for (int port : new int[] {9, 7}) {
                    try { socket.send(new DatagramPacket(packet, packet.length, InetAddress.getByName(address), port)); sent++; }
                    catch (IOException ignored) { /* any successful send is enough */ }
                }
            }
        }
        if (sent == 0) throw new IOException("Couldn't send the wake signal. Connect to the PC's local network.");
    }
}