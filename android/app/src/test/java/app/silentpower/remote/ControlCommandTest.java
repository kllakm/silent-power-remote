package app.silentpower.remote;

import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;
import static org.junit.Assert.*;

public class ControlCommandTest {
    private static JSONObject pc() throws JSONException {
        return new JSONObject().put("id", "sp2_abc").put("commandKey", "abababababababababababababababababababababababababababababababab")
            .put("ip", "192.168.86.20").put("port", 8765);
    }
    private static JSONObject discovery() throws JSONException {
        return new JSONObject().put("v", 1).put("ip", "192.168.86.42").put("port", 8765)
            .put("ts", 1700000000L).put("nonce", "AAECAwQFBgcICQoLDA0ODw")
            .put("sig", "2DC7gzy6PgGb_CruTc72zKcXvbLFWPPo1Thqtkl1vxs");
    }
    @Test public void nativeControlsAdoptVerifiedDiscoveryAddress() throws JSONException {
        JSONObject pc = pc();
        assertTrue(ControlCommand.applyAddressReport(pc, discovery(), 1700000000L));
        assertEquals("192.168.86.42", pc.optString("ip"));
        assertEquals(8765, pc.optInt("port"));
    }
    @Test public void nativeControlsRejectTamperedOrStaleDiscoveryAddress() throws JSONException {
        JSONObject tamperedPc = pc();
        JSONObject tampered = discovery().put("ip", "192.168.86.66");
        assertFalse(ControlCommand.applyAddressReport(tamperedPc, tampered, 1700000000L));
        assertEquals("192.168.86.20", tamperedPc.optString("ip"));
        assertFalse(ControlCommand.applyAddressReport(pc(), discovery(), 1700000601L));
    }
    @Test public void relayAddressCompatibilityRemainsAvailable() throws JSONException {
        JSONObject pc = pc();
        JSONObject relay = new JSONObject().put("v", 1).put("ip", "192.168.86.42").put("port", 8765)
            .put("ts", 1700000000L).put("sig", "2d6SRrmSQuqxz6NzwBs0lmCoHId__4tv9yFeN8ALUSU");
        assertTrue(ControlCommand.applyAddressReport(pc, relay, 1700000000L));
    }
}
