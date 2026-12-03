"""Refresh eight Google Play images using live UI and labelled native mock-ups."""
import asyncio
import base64
import html
import json
import re
from pathlib import Path
from playwright.async_api import async_playwright, expect

OUT = Path(__file__).resolve().parent / "play-store"
PCS = [
    {"id": "sp2_a", "name": "Studio PC", "token": "demo", "ip": "192.168.1.24", "port": 8765, "mac": "AA:BB:CC:DD:EE:01"},
    {"id": "sp2_b", "name": "Living Room", "token": "demo", "ip": "192.168.1.31", "port": 8765, "mac": "AA:BB:CC:DD:EE:02"},
    {"id": "sp2_c", "name": "Office", "token": "demo", "ip": "10.0.0.9", "port": 8765, "mac": "AA:BB:CC:DD:EE:03"},
]
SHOTS = [
    ("01-all-your-pcs", "All your PCs.\nOne remote.", ""),
    ("02-swipe", "Swipe for\nquick actions.", ""),
    ("03-controls", "Shut down, sleep,\nrestart or wake.", "Wake requires the PC’s local network."),
    ("04-details", "Every detail\nin one place.", ""),
    ("05-settings", "Your settings.\nYour connection.", "Optional relay. Local-only when you prefer."),
    ("06-light-theme", "Dark. Light.\nOr your system.", "Choose your appearance in Settings."),
    ("07-widgets", "Your home screen.\nYour PC controls.", "Illustrative widget preview · launcher appearance varies."),
    ("08-quick-settings", "Pull down.\nTake control.", "Illustrative Quick Settings preview · phone appearance varies."),
]

# No native commands or network power actions are sent. Mock only the Android bridge.
BRIDGE = """
window.Capacitor = {PluginHeaders:[{name:'RemoteControls',methods:
  ['getAppearance','sync','getTiles','setTile','clearTile','requestTile','requestWidget']
  .map(name => ({name,rtype:'promise'}))
  .concat([{name:'addListener',rtype:'callback'},{name:'removeListener',rtype:'promise'}])},
  {name:'App',methods:[{name:'addListener',rtype:'callback'},{name:'removeListener',rtype:'promise'}]}],
  nativePromise: async (plugin, method) => {
    if (method === 'getAppearance') return {dark:true,reducedMotion:true};
    if (method === 'getTiles') return {tiles:[
      {slot:0,deviceId:'sp2_a',action:'sleep'},
      {slot:1,deviceId:'sp2_a',action:'wake'}]};
    return {};
  },
  nativeCallback: () => 'demo-listener'
};
window.androidBridge = {postMessage(message) {
  const call = JSON.parse(message);
  let data = {};
  if (call.methodName === 'getAppearance') data = {dark:true,reducedMotion:true};
  if (call.methodName === 'getTiles') data = {tiles:[
    {slot:0,deviceId:'sp2_a',action:'sleep'},
    {slot:1,deviceId:'sp2_a',action:'wake'}]};
  if (call.methodName === 'addListener') return;
  setTimeout(() => window.Capacitor.fromNative({callbackId:call.callbackId,
    pluginId:call.pluginId,methodName:call.methodName,success:true,data}), 0);
}};
"""

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width":360,"height":740}, device_scale_factor=3, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        async def fake(route):
            url = route.request.url
            if "192.168.1.24" in url or "192.168.1.31" in url:
                await route.fulfill(status=200, body='{}', headers={"Access-Control-Allow-Origin":"*","Content-Type":"application/json"})
            elif "/status" in url:
                await route.fulfill(status=200, body='{"online":false}', headers={"Access-Control-Allow-Origin":"*","Content-Type":"application/json"})
            else:
                await route.abort()
        await page.route(re.compile(r"^https?://(192\.168|10\.0|relay)"), fake)
        await page.add_init_script(BRIDGE)
        await page.goto("http://localhost:8080/app")
        await page.evaluate("""pcs => {
          localStorage.setItem('paired_pcs', JSON.stringify(pcs));
          localStorage.setItem('pc_last_seen', JSON.stringify({sp2_c:Date.now()-7200000}));
          localStorage.removeItem('remote_settings');
        }""", PCS)
        await page.reload()
        await expect(page.get_by_text("LAN", exact=True).first).to_be_visible()
        await page.evaluate("document.fonts.ready")
        raw = {"01-all-your-pcs": await page.screenshot()}
        card = page.get_by_role("link").filter(has_text="Living Room")
        box = await card.bounding_box()
        if not box:
            raise RuntimeError("PC card was not visible")
        await page.mouse.move(box["x"]+30, box["y"]+35)
        await page.mouse.down()
        await page.mouse.move(box["x"]+185, box["y"]+35, steps=10)
        raw["02-swipe"] = await page.screenshot()
        # Cancel the gesture by returning below the action threshold.
        await page.mouse.move(box["x"]+30, box["y"]+35, steps=10)
        await page.mouse.up()
        await page.get_by_role("link").filter(has_text="Studio PC").click()
        await expect(page.get_by_text("Local network", exact=True).first).to_be_visible()
        raw["03-controls"] = await page.screenshot()
        await page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        await expect(page.get_by_text("PC ID", exact=True)).to_be_in_viewport()
        raw["04-details"] = await page.screenshot()
        await page.goto("http://localhost:8080/app/settings")
        await expect(page.get_by_text("Haptic feedback", exact=True)).to_be_visible()
        await expect(page.get_by_text("Sleep · Studio PC", exact=True)).to_be_visible()
        await page.get_by_role("switch", name="Relay fallback", exact=True).click()
        await expect(page.get_by_role("switch", name="Relay fallback", exact=True)).not_to_be_checked()
        raw["05-settings"] = await page.screenshot()
        await page.get_by_role("radio", name="Light", exact=True).click()
        await expect(page.locator("html")).to_have_attribute("data-remote-theme", "light")
        await page.goto("http://localhost:8080/app/pc/sp2_a")
        await expect(page.get_by_text("Local network", exact=True).first).to_be_visible()
        raw["06-light-theme"] = await page.screenshot()

        # Reuse the landing page's native-layout previews; label them as illustrations.
        await page.goto("http://localhost:8080/")
        await page.wait_for_url("**/app")  # Native landing redirects to the remote.
        mock = await browser.new_page(viewport={"width":1068,"height":930}, device_scale_factor=3)
        await mock.goto("http://localhost:8080/", wait_until="networkidle")
        await mock.evaluate("document.fonts.ready")
        await mock.add_style_tag(content=".android-phone {border:0!important;border-radius:0!important;}")
        phones = mock.locator(".android-phone")
        raw["07-widgets"] = await phones.nth(0).screenshot()
        raw["08-quick-settings"] = await phones.nth(1).screenshot()

        # Preserve the project's restrained phone framing, not a desktop window frame.
        frame = await browser.new_page(viewport={"width":360,"height":640}, device_scale_factor=3)
        for name, caption, note in SHOTS:
            image = base64.b64encode(raw[name]).decode()
            heading = html.escape(caption).replace("\n", "<br>")
            await frame.set_content(f"""<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap"></head>
<body style="margin:0;background:#0a0a0a;color:#f5f5f5;font-family:Geist,system-ui,sans-serif;letter-spacing:0;text-align:center">
<div style="height:640px;box-sizing:border-box;padding-top:25px;overflow:hidden">
<h1 style="margin:0;font-size:27px;line-height:1.15;font-weight:600">{heading}</h1>
<p style="margin:9px 0 0;font-size:11px;color:#8a8a8a">SilentPower by Kumalabs</p>
<div style="margin:18px auto 0;width:max-content;border:6px solid #282828;border-radius:27px;overflow:hidden">
<img src="data:image/png;base64,{image}" style="display:block;height:454px;width:auto;max-width:270px"></div>
<p style="margin:12px auto 0;max-width:310px;font-size:9px;line-height:1.4;color:#8a8a8a">{html.escape(note)}</p>
</div></body></html>""")
            await frame.evaluate("document.fonts.ready")
            await frame.screenshot(path=str(OUT / f"{name}.png"))
            (OUT / f"raw-{name}.png").write_bytes(raw[name])
            print("Saved", name)
        await browser.close()
        if errors:
            raise RuntimeError("Page errors: " + json.dumps(errors))

if __name__ == "__main__":
    asyncio.run(main())