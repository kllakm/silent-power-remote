package app.silentpower.remote;

import org.junit.Test;
import static org.junit.Assert.*;

public class ControlRulesTest {
    @Test public void enabledRelayAllowsFallback() throws Exception { ControlRules.requireRelayEnabled(true); }
    @Test(expected = java.io.IOException.class) public void disabledRelayBlocksFallback() throws Exception { ControlRules.requireRelayEnabled(false); }
    @Test public void destructiveActionsRespectConfirmationSetting() {
        assertTrue(ControlRules.needsConfirm("shutdown", true));
        assertTrue(ControlRules.needsConfirm("restart", true));
        assertFalse(ControlRules.needsConfirm("wake", true));
        assertFalse(ControlRules.needsConfirm("sleep", true));
        assertFalse(ControlRules.needsConfirm("lock", true));
        assertFalse(ControlRules.needsConfirm("shutdown", false));
        assertFalse(ControlRules.needsConfirm("restart", false));
    }
    @Test public void fourIndependentTileSlotsAreAvailable() {
        for (int slot = 0; slot < 4; slot++) assertTrue(ControlRules.validSlot(slot));
        assertFalse(ControlRules.validSlot(-1));
        assertFalse(ControlRules.validSlot(4));
    }
    @Test public void onlySupportedActionsAreAccepted() {
        for (String action : new String[] {"wake", "sleep", "shutdown", "restart", "lock"}) assertTrue(ControlRules.validAction(action));
        assertFalse(ControlRules.validAction("none"));
        assertFalse(ControlRules.validAction("exec"));
        assertFalse(ControlRules.validAction(null));
    }
    @Test public void wakeUsesTheStandard102ByteMagicPacket() {
        byte[] bytes = ControlRules.magicPacket("AA:BB:CC:DD:EE:FF");
        assertEquals(102, bytes.length);
        for (int i = 0; i < 6; i++) assertEquals((byte) 255, bytes[i]);
        byte[] mac = {(byte) 0xAA, (byte) 0xBB, (byte) 0xCC, (byte) 0xDD, (byte) 0xEE, (byte) 0xFF};
        for (int i = 0; i < 96; i++) assertEquals(mac[i % 6], bytes[i + 6]);
    }
    @Test(expected = IllegalArgumentException.class) public void wakeRejectsMissingMac() { ControlRules.magicPacket(""); }
    @Test public void localAddressesCannotSmuggleUrlsOrHeaders() {
        assertTrue(ControlRules.validIp("192.168.1.20"));
        assertFalse(ControlRules.validIp("192.168.1.999"));
        assertFalse(ControlRules.validIp("192.168.1.20/secret"));
        assertFalse(ControlRules.validIp("attacker.example"));
    }
    @Test public void nativeLanUsesTheSame1500msDeadlineAsTheRemote() { assertEquals(1500, ControlRules.LAN_TIMEOUT_MS); }
    @Test public void discoveryIsBoundedBeforeRelayFallback() { assertEquals(1200, ControlRules.DISCOVERY_TIMEOUT_MS); }
}