package com.capacitorjs.plugins.udp;

import org.junit.Test;

import java.net.Inet4Address;
import java.net.StandardProtocolFamily;
import java.nio.channels.DatagramChannel;

import static org.junit.Assert.assertTrue;

public class UDPPluginTest {
    @Test
    public void bindHonoursTheRequestedIpv4WildcardAddress() throws Exception {
        try (DatagramChannel channel = DatagramChannel.open(StandardProtocolFamily.INET)) {
            UDPPlugin.bindSocket(channel, "0.0.0.0", 0);

            assertTrue(channel.socket().getReuseAddress());
            assertTrue(channel.socket().getLocalAddress() instanceof Inet4Address);
            assertTrue(channel.socket().getLocalPort() > 0);
        }
    }
}
