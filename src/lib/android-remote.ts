import { redirect } from "@tanstack/react-router";
import { isNative } from "@/lib/platform";

/** Keep the APK's shared screens, but retire every public browser entry point. */
export async function requireAndroidRemote() {
  if (!(await isNative())) {
    throw redirect({ to: "/", replace: true, search: {}, hash: "" });
  }
}