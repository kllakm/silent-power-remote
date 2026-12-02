import { useCallback, useEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type RemoteSettings } from "@/lib/settings";
import { isNative } from "@/lib/wol";

export function useRemoteSettings() {
  const [settings, setSettings] = useState<RemoteSettings>(DEFAULT_SETTINGS);
  const [native, setNative] = useState(false);
  useEffect(() => {
    setSettings(loadSettings());
    isNative().then(setNative);
  }, []);
  const update = useCallback((patch: Partial<RemoteSettings>) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);
  return { settings, update, native };
}
