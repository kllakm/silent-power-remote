package app.silentpower.remote;

import org.junit.Test;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import static org.junit.Assert.*;

public class ControlSigningTest {
    private static final String KEY = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f";
    private static final String NONCE = "AAECAwQFBgcICQoLDA0ODw";
    private static final String SIG = "zKHxT9Ubzeyotjn7FDudsK_StijSxPgQxxXuSe23530";

    @Test public void exactVectorAndCanonicalBytes() throws Exception {
        assertEquals(SIG, ControlSigning.sign(KEY, "sp2_test", "lock", 1770000000L, NONCE));
        assertEquals("SilentPower-command-v2\nsp2_test\nlock\n1770000000\n" + NONCE,
            new String(ControlSigning.canonical("sp2_test", "lock", 1770000000L, NONCE), StandardCharsets.UTF_8));
        assertEquals(SIG, ControlSigning.sign(KEY.toUpperCase(Locale.ROOT), "sp2_test", "lock", 1770000000L, NONCE));
    }
    @Test public void allReplayRelevantFieldsAreAuthenticated() throws Exception {
        assertNotEquals(SIG, ControlSigning.sign(KEY, "other", "lock", 1770000000L, NONCE));
        assertNotEquals(SIG, ControlSigning.sign(KEY, "sp2_test", "sleep", 1770000000L, NONCE));
        assertNotEquals(SIG, ControlSigning.sign(KEY, "sp2_test", "lock", 1770000001L, NONCE));
        assertNotEquals(SIG, ControlSigning.sign(KEY, "sp2_test", "lock", 1770000000L, "BAECAwQFBgcICQoLDA0ODw"));
        assertNotEquals(SIG, ControlSigning.sign("ff" + KEY.substring(2), "sp2_test", "lock", 1770000000L, NONCE));
    }
    @Test public void keysRequireExactly32HexBytes() {
        assertTrue(ControlSigning.validKey(KEY));
        for (String invalid : new String[] {null, "", KEY.substring(2), KEY + "00", " " + KEY, "gg" + KEY.substring(2)})
            assertFalse(ControlSigning.validKey(invalid));
    }
    @Test(expected = IllegalArgumentException.class) public void missingKeyCannotSign() throws Exception {
        ControlSigning.sign(null, "sp2_test", "lock", 1770000000L, NONCE);
    }
    @Test(expected = IllegalArgumentException.class) public void canonicalRejectsLineInjection() {
        ControlSigning.canonical("sp2_test\nlock", "lock", 1770000000L, NONCE);
    }
    @Test(expected = IllegalArgumentException.class) public void nonceMustBeUnpadded16Bytes() {
        ControlSigning.canonical("sp2_test", "lock", 1770000000L, NONCE + "==");
    }
    @Test public void localDiscoveryMatchesThePcVectorAndRejectsReplays() {
        String key = "abababababababababababababababababababababababababababababababab";
        String sig = "2DC7gzy6PgGb_CruTc72zKcXvbLFWPPo1Thqtkl1vxs";
        String nonce = "AAECAwQFBgcICQoLDA0ODw";
        assertTrue(ControlSigning.verifyDiscovery(key, "sp2_abc", "192.168.86.42", 8765, 1700000000L, nonce, sig, 1700000000L));
        assertFalse(ControlSigning.verifyDiscovery(key, "sp2_abc", "192.168.86.66", 8765, 1700000000L, nonce, sig, 1700000000L));
        assertFalse(ControlSigning.verifyDiscovery(key, "sp2_abc", "192.168.86.42", 8765, 1700000000L, "BAECAwQFBgcICQoLDA0ODw", sig, 1700000000L));
        assertFalse(ControlSigning.verifyDiscovery(key, "sp2_abc", "192.168.86.42", 8765, 1700000000L, "bad", sig, 1700000000L));
    }
    @Test public void addressReportsMatchThePcVector() {
        String key = "abababababababababababababababababababababababababababababababab";
        String sig = "2d6SRrmSQuqxz6NzwBs0lmCoHId__4tv9yFeN8ALUSU";
        assertTrue(ControlSigning.verifyAddress(key, "sp2_abc", "192.168.86.42", 8765, 1700000000L, sig, 1700000000L));
        assertFalse(ControlSigning.verifyAddress(key, "sp2_abc", "192.168.86.66", 8765, 1700000000L, sig, 1700000000L));
        assertFalse(ControlSigning.verifyAddress(key, "sp2_abc", "192.168.86.42", 8765, 1700000000L, sig, 1700000601L));
        assertFalse(ControlSigning.verifyAddress(null, "sp2_abc", "192.168.86.42", 8765, 1700000000L, sig, 1700000000L));
    }
}
