import { useEffect, useState } from "react";
import { ChevronDown, LayoutGrid, Plus, Settings2, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { ACTION_META } from "@/components/remote/actions";
import { androidControls, syncAndroidControls, type TileAssignment } from "@/lib/android-controls";
import { loadPCs, type PairedPC } from "@/lib/pcs";

const ACTIONS = ["wake", "sleep", "shutdown", "restart", "lock"] as const;

export function AndroidShortcuts() {
  const [pcs, setPcs] = useState<PairedPC[]>([]);
  const [tiles, setTiles] = useState<TileAssignment[]>([]);
  const [editing, setEditing] = useState<number | null>(null);
  const [deviceId, setDeviceId] = useState("");
  const [action, setAction] = useState<TileAssignment["action"]>("wake");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setPcs(loadPCs());
    void syncAndroidControls()
      .then(androidControls)
      .then((plugin) => plugin?.getTiles())
      .then((result) => setTiles(result?.tiles ?? []))
      .catch(() => toast.error("Couldn't load Android shortcuts."));
  }, []);

  const edit = (slot: number) => {
    const tile = tiles.find((t) => t.slot === slot);
    setDeviceId(tile?.deviceId ?? pcs[0]?.id ?? "");
    setAction(tile?.action ?? "wake");
    setEditing(slot);
  };
  const save = async () => {
    if (editing === null || !deviceId || busy) return;
    setBusy(true);
    try {
      await syncAndroidControls();
      const plugin = await androidControls();
      if (!plugin) throw new Error("Android shortcuts aren't available.");
      const assignment = { slot: editing, deviceId, action };
      await plugin.setTile(assignment);
      setTiles((old) => [...old.filter((t) => t.slot !== editing), assignment]);
      setEditing(null);
      const result = await plugin.requestTile({ slot: editing });
      if (result.result === "manual")
        toast("Tile saved", {
          description: "Open Quick Settings → Edit and add your SilentPower tile.",
        });
      else if (result.result === "added" || result.result === "already")
        toast.success("Quick Settings tile ready");
      else toast("Tile saved", { description: "You can add it later from Quick Settings → Edit." });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't save this tile.");
    } finally {
      setBusy(false);
    }
  };
  const remove = async (slot: number) => {
    try {
      const plugin = await androidControls();
      if (!plugin) return;
      await plugin.clearTile({ slot });
      setTiles((old) => old.filter((t) => t.slot !== slot));
      toast("Tile assignment cleared", {
        description: "Remove the tile from Quick Settings → Edit if it's still there.",
      });
    } catch {
      toast.error("Couldn't clear this tile.");
    }
  };
  const widget = async (full: boolean) => {
    try {
      await syncAndroidControls();
      const plugin = await androidControls();
      const result = await plugin?.requestWidget({ full });
      if (!result?.supported)
        toast("Add from your home screen", {
          description: "Touch and hold your home screen, choose Widgets, then SilentPower.",
        });
    } catch {
      toast.error("Couldn't open the widget chooser.");
    }
  };
  return (
    <>
      <details className="group mt-5 overflow-hidden rounded-2xl border border-border bg-card">
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 text-[13px] font-medium">
          <Settings2 className="size-5 text-muted-foreground" />
          Quick Settings tiles
          <ChevronDown aria-hidden="true" className="ml-auto size-4 shrink-0 text-muted-foreground group-open:rotate-180 motion-safe:transition-transform" />
        </summary>
        {[0, 1, 2, 3].map((slot) => {
          const tile = tiles.find((t) => t.slot === slot);
          const pc = pcs.find((p) => p.id === tile?.deviceId);
          const meta = tile ? ACTION_META[tile.action] : null;
          const Icon = meta?.icon ?? Settings2;
          return (
            <div key={slot} className="flex items-center border-b border-border last:border-0">
              <Button
                variant="ghost"
                className="h-auto min-w-0 flex-1 justify-start gap-3 rounded-none px-4 py-4 text-left"
                onClick={() => edit(slot)}
                disabled={pcs.length === 0}
              >
                <Icon className="size-5 shrink-0 text-muted-foreground" />
                <span className="min-w-0">
                  <span className="block truncate text-sm">
                    {pc && meta ? `${meta.label} · ${pc.name}` : `Tile ${slot + 1}`}
                  </span>
                  <span className="block text-xs font-normal text-muted-foreground">
                    {pc ? "Edit or add to panel" : "Not assigned"}
                  </span>
                </span>
              </Button>
              {tile && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="mr-2 shrink-0"
                  aria-label={`Clear tile ${slot + 1}`}
                  onClick={() => void remove(slot)}
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>
          );
        })}
        {pcs.length === 0 && (
          <p className="px-4 py-3 text-sm text-muted-foreground">Pair a PC first.</p>
        )}
      </details>
      <details className="group mt-3 overflow-hidden rounded-2xl border border-border bg-card">
        <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 text-[13px] font-medium">
          <LayoutGrid className="size-5 text-muted-foreground" />
          Home-screen widgets
          <ChevronDown aria-hidden="true" className="ml-auto size-4 shrink-0 text-muted-foreground group-open:rotate-180 motion-safe:transition-transform" />
        </summary>
        <Button
          variant="ghost"
          disabled={pcs.length === 0}
          onClick={() => void widget(false)}
          className="h-auto w-full justify-start gap-3 rounded-none border-b border-border px-4 py-4"
        >
          <Smartphone className="size-5 text-muted-foreground" />
          <span className="flex-1 text-left">Single action</span>
          <Plus className="size-4" />
        </Button>
        <Button
          variant="ghost"
          disabled={pcs.length === 0}
          onClick={() => void widget(true)}
          className="h-auto w-full justify-start gap-3 rounded-none px-4 py-4"
        >
          <LayoutGrid className="size-5 text-muted-foreground" />
          <span className="flex-1 text-left">All controls</span>
          <Plus className="size-4" />
        </Button>
      </details>
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="remote-dialog">
          <DialogHeader>
            <DialogTitle>Quick Settings tile {(editing ?? 0) + 1}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="tile-pc">PC</Label>
              <Select value={deviceId} onValueChange={setDeviceId}>
                <SelectTrigger id="tile-pc" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="remote-menu">
                  {pcs.map((pc) => (
                    <SelectItem key={pc.id} value={pc.id}>
                      {pc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="tile-action">Action</Label>
              <Select
                value={action}
                onValueChange={(value) => {
                  const selected = ACTIONS.find((a) => a === value);
                  if (selected) setAction(selected);
                }}
              >
                <SelectTrigger id="tile-action" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="remote-menu">
                  {ACTIONS.map((a) => (
                    <SelectItem key={a} value={a}>
                      <span className="flex items-center gap-2">
                        {(() => {
                          const Icon = ACTION_META[a].icon;
                          return <Icon className="size-4" />;
                        })()}
                        {ACTION_META[a].label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button disabled={!deviceId || busy} onClick={() => void save()}>
              <Plus className="size-4" />
              {busy ? "Saving…" : "Save & add tile"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
