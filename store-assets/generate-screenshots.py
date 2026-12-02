import asyncio, base64, json
from playwright.async_api import async_playwright, expect
PCS=[{"id":"sp2_a","name":"Studio PC","token":"t","ip":"192.168.1.24","port":8765,"mac":"AA:BB:CC:DD:EE:01"},
     {"id":"sp2_b","name":"Living Room","token":"t","ip":"192.168.1.31","port":8765,"mac":"AA:BB:CC:DD:EE:02"},
     {"id":"sp2_c","name":"Office","token":"t","ip":"10.0.0.9","port":8765,"mac":"AA:BB:CC:DD:EE:03"}]
SHOTS=[("01-all-your-pcs","All your PCs.\nOne remote."),("02-swipe","Swipe for\nquick actions."),("03-controls","Shut down, sleep,\nrestart or wake."),("04-details","Every detail\nin one place."),("05-settings","Make it yours.")]
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(headless=True)
    pg=await b.new_page(viewport={"width":360,"height":740},device_scale_factor=3)
    async def fake(route):
      u=route.request.url
      if "192.168.1.24" in u or "192.168.1.31" in u: await route.fulfill(status=200,body='{}',headers={"Access-Control-Allow-Origin":"*"})
      elif "/status" in u: await route.fulfill(status=200,body='{"online":false}',headers={"Access-Control-Allow-Origin":"*","Content-Type":"application/json"})
      else: await route.abort()
    import re
    await pg.route(re.compile(r"^https?://(192\.168|10\.0|relay)"), fake)
    await pg.add_init_script("window.androidBridge={postMessage:function(){}};")
    await pg.goto("http://localhost:8080/app")
    await pg.evaluate("(p)=>{localStorage.setItem('paired_pcs',JSON.stringify(p));localStorage.setItem('pc_last_seen',JSON.stringify({sp2_c:Date.now()-7200000}))}", PCS)
    await pg.reload(); await expect(pg.get_by_text("LAN").first).to_be_visible(timeout=10000)
    raw={}
    raw["01-all-your-pcs"]=await pg.screenshot()
    card=pg.get_by_role("link").filter(has_text="Living Room"); bx=await card.bounding_box()
    await pg.mouse.move(bx["x"]+40,bx["y"]+35); await pg.mouse.down(); await pg.mouse.move(bx["x"]+230,bx["y"]+35,steps=10)
    raw["02-swipe"]=await pg.screenshot(); await pg.mouse.move(bx["x"]+40,bx["y"]+35); await pg.mouse.up()
    await pg.get_by_role("link").filter(has_text="Studio PC").click()
    await expect(pg.get_by_text("Local Wi-Fi").first).to_be_visible(timeout=10000)
    raw["03-controls"]=await pg.screenshot()
    await pg.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    await expect(pg.get_by_text("PC ID")).to_be_in_viewport()
    raw["04-details"]=await pg.screenshot()
    await pg.goto("http://localhost:8080/app/settings"); await expect(pg.get_by_text("Haptic feedback")).to_be_visible()
    raw["05-settings"]=await pg.screenshot()
    fr=await b.new_page(viewport={"width":360,"height":640},device_scale_factor=3)
    for name,cap in SHOTS:
      img=base64.b64encode(raw[name]).decode()
      h=cap.replace("\n","<br>")
      await fr.set_content(f"""<html><body style="margin:0;width:360px;height:640px;background:#0a0a0a;font-family:Geist,Inter,system-ui,sans-serif;color:#f5f5f5;overflow:hidden">
<div style="padding:44px 28px 0;text-align:center"><div style="font-size:28px;font-weight:600;letter-spacing:-0.035em;line-height:1.1">{h}</div>
<div style="margin-top:10px;font-size:12px;color:#8a8a8a;letter-spacing:0.02em">SilentPower by Kumalabs</div></div>
<div style="margin:30px auto 0;width:262px;border:7px solid #1f1f1f;border-radius:36px;overflow:hidden;box-shadow:0 30px 80px -30px #000">
<img src="data:image/png;base64,{img}" style="display:block;width:262px"></div></body></html>""")
      await fr.screenshot(path=f"/dev-server/store-assets/play-store/{name}.png")
      open(f"/dev-server/store-assets/play-store/raw-{name}.png","wb").write(raw[name])
asyncio.run(main())
