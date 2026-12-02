/** New rooms are self-authenticating; existing rooms retain their original key. */
export async function canRegister(id: string, token: string, storedToken: string | undefined): Promise<boolean> {
  if (storedToken !== undefined) return storedToken.length > 0 && storedToken === token;
  if (!/^sp2_[0-9a-f]{64}$/.test(id) || !/^[0-9a-f]{64}$/.test(token)) return false;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  const fingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return id === `sp2_${fingerprint}`;
}