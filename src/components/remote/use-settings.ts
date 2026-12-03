import { useCallback, useEffect, useState } from "react";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, SETTINGS_EVENT, type RemoteSettings } from "@/lib/settings";
import { isNative } from "@/lib/wol";

export function useRemoteSettings() {
  const [settings, setSettings] = useState<RemoteSettings>(DEFAULT_SETTINGS);
  const [native, setNative] = useState(false);
  useEffect(() => {
    setSettings(loadSettings());
    isNative().then(setNative);
    const reload = () => setSettings(loadSettings());
    window.addEventListener(SETTINGS_EVENT, reload);
    return () => window.removeEventListener(SETTINGS_EVENT, reload);
  }, []);
  const update = useCallback((patch: Partial<RemoteSettings>) => {
    const next = { ...loadSettings(), ...patch };
    saveSettings(next);
    setSettings(next);
  }, []);
  return { settings, update, native };
}
