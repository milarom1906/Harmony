/* Harmony: colour theme for the rewards / gift pages.
   "beige" = current site, "pink" = new pink-and-green site.
   The pink site links here with ?s=pink (remembered for the visit).
   When the pink site goes live, set  window.HARMONY_THEME='pink'  in config.js. */
(function () {
  var theme = window.HARMONY_THEME || 'beige';
  try {
    var q = new URLSearchParams(location.search).get('s');
    if (q === 'pink' || q === 'beige') sessionStorage.setItem('harmonyTheme', q);
    theme = sessionStorage.getItem('harmonyTheme') || theme;
  } catch (e) {}
  if (theme !== 'pink') return;
  var LIVE = window.HARMONY_THEME === 'pink';
  var HOME = LIVE ? '/' : '/pink.html';

  /* 1. fonts */
  var l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Kalnia:wght@300;400;500;600&family=Schibsted+Grotesk:wght@400;500;600;700&display=swap';
  document.head.appendChild(l);

  /* 2. recolour the page's own styles: beige -> pink / green */
  var MAP = [
    [/#C4A35A/gi, '#E94F73'], [/#E8D5A3/gi, '#F3D4DB'], [/#FAFAF7/gi, '#F5EFF0'], [/#F4F0E8/gi, '#FBEBEF'],
    [/#2A2826/gi, '#0D3D31'], [/#6B6762/gi, '#4B5F58'], [/#6b6b66/gi, '#4B5F58'], [/#D8D4CC/gi, '#E6D6DB'],
    [/#9A7B2E/gi, '#C93A62'], [/#1E1C1A/gi, '#0D3D31'], [/#4f7f3f/gi, '#2f7d5a'],
    [/rgba\(250,\s*250,\s*247,\s*\.96\)/gi, 'rgba(255,255,255,.66)'], [/rgba\(196,\s*163,\s*90,\s*\.35\)/gi, 'rgba(233,79,115,.35)'],
    [/rgba\(42,\s*40,\s*38,\s*\.12\)/gi, 'rgba(13,61,49,.18)'],
    [/'Cormorant Garamond',\s*serif/g, 'Kalnia,Georgia,serif'], [/'Inter',\s*sans-serif/g, '"Schibsted Grotesk",system-ui,sans-serif']
  ];
  var st = document.getElementsByTagName('style');
  for (var i = 0; i < st.length; i++) {
    var t = st[i].textContent;
    MAP.forEach(function (m) { t = t.replace(m[0], m[1]); });
    st[i].textContent = t;
  }

  /* 3. shape and typography of the pink site */
  var x = document.createElement('style');
  x.textContent =
    'body{background:#F5EFF0!important;font-family:"Schibsted Grotesk",system-ui,sans-serif!important;font-weight:400}' +
    'body{background-image:radial-gradient(900px 500px at 85% -5%,rgba(243,212,219,.9),transparent 70%),radial-gradient(700px 500px at -10% 40%,rgba(243,212,219,.55),transparent 70%)!important;background-attachment:fixed}' +
    'h1,h2,.ti,.of h2,.card h2,.bal,.res h2,.res h3,.fl-logo{font-family:Kalnia,Georgia,serif!important;font-weight:400!important;font-style:normal!important}' +
    '.ti em,h2 em{font-style:normal!important;color:#185746!important}' +
    '.ey{letter-spacing:.2em!important;color:#C93A62!important;font-weight:600}' +
    '.li{width:44px!important;height:3px!important;border-radius:2px;background:#E94F73!important}' +
    '.of p,.of li,.sub,.hint{font-weight:400!important;color:#4B5F58}' +
    '.card,.res,.gf,.msg,.bx,.tr div,.gen,.panel,table,.of{border-radius:22px}' +
    '.card,.res,.bx{background:rgba(255,255,255,.72)!important;border:1px solid rgba(255,255,255,.9)!important;box-shadow:0 20px 50px -30px rgba(13,61,49,.35)}' +
    '.gf{background:#fff!important;border:1.5px solid #E94F73!important}' +
    '.gf a,.btn.gold{background:#E94F73!important;color:#fff!important;border-color:#E94F73!important}' +
    '.msg{border-left:0!important;background:#fff!important;box-shadow:inset 0 0 0 1.5px #F3D4DB}' +
    '.msg.bad{box-shadow:inset 0 0 0 1.5px #E9A0B0}' +
    '.of{border-top:0!important;background:rgba(255,255,255,.66);padding:22px 24px!important;margin-bottom:14px;box-shadow:0 20px 50px -34px rgba(13,61,49,.35)}' +
    '.btn,.rc button:not(.bx),.cta2,button[type=submit]:not(.bx),.gf a,.btn.sec,.btn.gold{border-radius:999px!important;text-transform:none!important;letter-spacing:.01em!important;font:600 16px "Schibsted Grotesk",sans-serif!important;padding:14px 28px!important;border:0!important;text-decoration:none}' +
    '.btn,.rc button:not(.bx),.cta2,button[type=submit]:not(.bx){background:#E94F73!important;color:#fff!important;box-shadow:0 10px 24px -12px rgba(233,79,115,.7)}' +
    '.btn.sec{background:#fff!important;color:#0D3D31!important;box-shadow:inset 0 0 0 1.5px #0D3D31!important}' +
    '.btn:hover,.rc button:hover,.cta2:hover{background:#DA3F64!important}' +
    'input,select,textarea{border-radius:14px!important;border:1.5px solid #E6D6DB!important;font-family:"Schibsted Grotesk",sans-serif!important}' +
    'input:focus,select:focus,textarea:focus{border-color:#E94F73!important;outline:none}' +
    '.dots i{border-color:#E94F73!important}.dots i.on{background:#E94F73!important}' +
    '.bx{border-radius:22px!important;color:#0D3D31!important;padding:22px 6px 16px!important;font-family:"Schibsted Grotesk",sans-serif!important;font-weight:400!important;text-transform:none!important;letter-spacing:0!important}' +
    '.bx .lid{background:#E94F73!important;border-radius:6px 6px 2px 2px}.bx .body{background:#F3D4DB!important}.bx .rib{background:#0D3D31!important}' +
    '.bx:hover:not(:disabled){box-shadow:0 18px 34px -16px rgba(233,79,115,.45)!important}' +
    '.tr div{background:#fff!important}.tr b{font-family:Kalnia,serif!important}' +
    'a{color:#C93A62}' +
    /* pink header + footer, same look as the pink site */
    'nav{display:none!important}' +
    '#hp{position:fixed;top:0;left:0;right:0;z-index:100;padding:10px 0}' +
    '#hp .bar{width:min(100% - 28px,1120px);margin:0 auto;display:flex;align-items:center;gap:12px;padding:8px 8px 8px 18px;border-radius:999px;background:rgba(255,255,255,.66);backdrop-filter:blur(22px) saturate(1.2);-webkit-backdrop-filter:blur(22px) saturate(1.2);border:1px solid rgba(255,255,255,.8);box-shadow:0 20px 50px -30px rgba(13,61,49,.35)}' +
    '#hp .logo{text-decoration:none;display:flex;align-items:center;gap:10px;line-height:1}' +
    '#hp .ring{width:52px;height:52px;border-radius:50%;display:grid;place-items:center;flex:none;background:#fff;box-shadow:inset 0 0 0 1.5px #E94F73,0 0 0 4px rgba(233,79,115,.12)}' +
    '#hp .ring img{width:36px;height:auto;display:block}' +
    '#hp .wm{display:grid;gap:3px}#hp .wm b{font:600 26px/.9 Kalnia,serif;letter-spacing:.1em;color:#C93A62}' +
    '#hp .wm small{font:500 10.5px/1 "Schibsted Grotesk",sans-serif;letter-spacing:.42em;color:#4B5F58;text-align:center}' +
    '#hp .sp{flex:1}' +
    '#hp .nv{display:none;gap:22px;margin-left:28px}' +
    '#hp .nv a{font:600 12px/1 "Schibsted Grotesk",sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#0D3D31;text-decoration:none;padding:10px 0}' +
    '#hp .nv a:hover{color:#C93A62}' +
    '#hp .tel{font-weight:600;font-size:15px;text-decoration:none;color:#0D3D31;display:none}' +
    '#hp .go{display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border-radius:999px;background:#E94F73;color:#fff;font:700 16px "Schibsted Grotesk",sans-serif;text-decoration:none;white-space:nowrap;box-shadow:0 10px 24px -12px rgba(233,79,115,.7)}' +
    '@media(min-width:700px){#hp .tel{display:block}}@media(min-width:900px){#hp .nv{display:flex}}' +
    '@media(max-width:420px){#hp .ring{width:44px;height:44px}#hp .ring img{width:30px}#hp .wm b{font-size:22px}#hp .go{padding:0 16px}}' +
    'footer{background:transparent!important;padding:40px 20px 44px!important;color:#4B5F58;text-align:center}' +
    '.fl-logo{font-size:22px!important;font-weight:600!important;color:#0D3D31!important;letter-spacing:0!important}.fl-logo span{color:#C93A62!important}' +
    '.fl-sub{color:#4B5F58!important;letter-spacing:.02em!important;font-size:13px!important}' +
    '.fl-lnks a{color:#0D3D31!important;font-size:13px!important;font-weight:600}';
  document.head.appendChild(x);

  /* 4. swap header and links */
  document.addEventListener('DOMContentLoaded', function () {
    var nav = document.querySelector('nav');
    var h = document.createElement('header');
    h.id = 'hp';
    h.innerHTML = '<div class="bar"><a class="logo" href="' + HOME + '" aria-label="Harmony Cleaning"><span class="ring"><img src="/pink-assets/img/logo-mark-ring2.png" alt="" width="36" height="36"></span><span class="wm"><b>HARMONY</b><small>CLEANING</small></span></a>' +
      '<nav class="nv" style="display:none"></nav><span class="sp"></span><a class="tel" href="tel:+14242357405">(424) 235-7405</a><a class="go" href="' + HOME + '#quote">Get My Quote</a></div>';
    if (nav) nav.parentNode.insertBefore(h, nav); else document.body.insertBefore(h, document.body.firstChild);
    var links = document.querySelectorAll('a[href="/"],a[href="/#quote"],a[href="/#services"],a[href="/#gifts"],a[href="/#offers"]');
    for (var i = 0; i < links.length; i++) {
      if (h.contains(links[i])) continue;
      links[i].setAttribute('href', links[i].getAttribute('href').replace(/^\//, HOME));
    }
    var ofs = document.querySelectorAll('.of');
    for (var j = 0; j < ofs.length; j++) { var hh = ofs[j].querySelector('h2'); if (hh && /gift cards/i.test(hh.textContent)) ofs[j].remove(); }
    var fl = document.querySelector('.fl-lnks');
    if (fl) {
      fl.innerHTML = '<a href="' + HOME + '">Home</a><a href="/rewards.html">Offers &amp; Terms</a><a href="/my-rewards.html">My Rewards</a><a href="tel:+14242357405">(424) 235-7405</a>';
    }
  });
})();
