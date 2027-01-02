"""Local desktop smoke test. Set CHROMIUM_PATH to use an installed build."""
import os
import subprocess
import sys
import time
from pathlib import Path
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
server=subprocess.Popen([sys.executable,'-m','http.server','8768','--bind','127.0.0.1'],
                        cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
key='visual4-unwritten-roads-honey-pot-v1'
try:
    time.sleep(.3)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,
            args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        context=browser.new_context(viewport={'width':844,'height':390},reduced_motion='reduce')
        page=context.new_page()
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.add_init_script("""
        const key='visual4-unwritten-roads-honey-pot-v1';
        if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({
          position:{x:20,y:8}, mapLayout:2, stage:'trail', player:{name:'Rowan',avatar:'male'},
          companion:'rook', deck:['focus','focus','brace','moss','shield','armor','dim'],
          wins:['kiln','ford','keep'], coins:110, companionHealth:21, playerHealth:26
        }));
        """)
        page.goto('http://127.0.0.1:8768/',wait_until='load')
        page.get_by_role('button',name='Evolve Rookback').wait_for(timeout=25000)
        page.get_by_role('button',name='Evolve Rookback').click()
        page.get_by_role('button',name='Interrupt evolution').click()
        page.get_by_text('The evolution choice returns at the next level.',exact=False).wait_for(state='attached')
        recovery=page.evaluate(f"JSON.parse(localStorage.getItem('{key}'))")
        assert recovery['companionProgress']['rook']['stage']=='cub'
        assert recovery['companionProgress']['rook']['resolvedLevel']==16
        assert recovery['coins']==110 and recovery['companionHealth']==21
        # Exercise the new-level hook through a legitimate rematch.
        page.locator('#action-a').click()
        page.get_by_role('button',name='Continue',exact=True).click()
        page.get_by_role('button',name='Offer rematch').click()
        page.get_by_role('button',name='Accept duel').click()
        page.get_by_role('button',name='Companion skills').click()
        page.get_by_role('button',name='Boulder Guard · 1 energy').wait_for()
        assert page.get_by_role('button',name='Guardian’s Roar').count()==0
        # Save a valid next level as if earned through other progression.
        # The deterministic unit suite covers victory awards separately.
        page.evaluate(f"""() => {{ const k='{key}'; const s=JSON.parse(localStorage.getItem(k));
          s.companionProgress.rook.level=17; localStorage.setItem(k,JSON.stringify(s)); }}""")
        page.reload()
        page.get_by_role('button',name='Evolve Rookback').click()
        page.get_by_text('Rookback evolved into his adult form.',exact=True).wait_for(state='attached',timeout=55000)
        promoted=page.evaluate(f"JSON.parse(localStorage.getItem('{key}'))")
        assert promoted['companionProgress']['rook']['stage']=='adult'
        assert promoted['playerHealth']==26 and promoted['coins']==110 and len(promoted['deck'])==7
        page.reload()
        page.get_by_text('Rookback Adult · Lv. 17',exact=False).wait_for(state='attached')
        page.wait_for_function("Boolean(navigator.serviceWorker.controller)",timeout=20000)
        context.set_offline(True)
        page.reload(wait_until='load')
        page.get_by_text('Rookback Adult · Lv. 17',exact=False).wait_for(state='attached')
        assert not errors,errors
        context.set_offline(False)
        page.evaluate("""k => {const s=JSON.parse(localStorage.getItem(k));
          s.companion="emberfin";s.companionProgress.emberfin={stage:"pup",level:10,xp:90,resolvedLevel:0};
          localStorage.setItem(k,JSON.stringify(s));}""", key)
        page.reload(wait_until="load")
        page.get_by_role("button",name="Evolve Emberfin").click()
        page.get_by_role("button",name="Interrupt evolution").click()
        pup=page.evaluate(f"JSON.parse(localStorage.getItem('{key}'))")
        assert pup["companionProgress"]["emberfin"]["stage"]=="pup"
        assert pup["companionProgress"]["emberfin"]["resolvedLevel"]==10
        print("Emberfin level 10 offer and cancellation passed.")
        print('Chromium 844×390. Legacy save, interrupted evolution, Rookback cub skills, rematch UI, adult persistence and offline reload passed.')
        browser.close()
finally:
    server.terminate()
    server.wait()
