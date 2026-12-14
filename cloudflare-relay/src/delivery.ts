export type DeliveryResult = "sent" | "unconfirmed";

/** A closing socket must not turn a successful delivery to another socket into a 500. */
export function forwardToSockets(
  sockets: Array<Pick<WebSocket, "send">>,
  message: string,
): DeliveryResult {
  let delivered = false;
  for (const socket of sockets) {
    try {
      socket.send(message);
      delivered = true;
    } catch {
      // The connection closed while forwarding. Other current sockets may still succeed.
    }
  }
  return delivered ? "sent" : "unconfirmed";
}
