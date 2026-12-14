/* Harmony: test-mode gate (switch is in mode.js) for the new "pink" site.
   TEST_MODE = true  -> the page asks for a password and tells search engines not to index it.
   TEST_MODE = false -> the site is public (do this when the pink site goes live; the site then lives at / and /pink/ both work). */
(function () {
  var TEST_MODE = window.HARMONY_TEST !== false; /* set in mode.js */
  var PASSWORD = '1234';

  /* links "back to the site" point to the right page for the current mode */
  document.addEventListener('DOMContentLoaded', function () {
    var a = document.querySelectorAll('a[data-home]');
    for (var i = 0; i < a.length; i++) a[i].setAttribute('href', TEST_MODE ? '/pink/' : '/');
  });

  if (!TEST_MODE) return;

  var m = document.createElement('meta');
  m.name = 'robots'; m.content = 'noindex, nofollow';
  document.head.appendChild(m);

  try { if (sessionStorage.getItem('harmonyPink') === '1') return; } catch (e) {}

  var st = document.createElement('style');
  st.textContent = 'html{visibility:hidden!important;overflow:hidden!important}' +
    '#hg{visibility:visible!important;position:fixed;inset:0;z-index:2147483647;background:#fbeff1;display:flex;align-items:center;justify-content:center;padding:24px;font-family:"Schibsted Grotesk",system-ui,sans-serif;color:#0D3D31}' +
    '#hg form{background:#fff;border-radius:24px;padding:32px 26px;max-width:340px;width:100%;text-align:center;box-shadow:0 20px 60px rgba(233,79,115,.18)}' +
    '#hg b{display:block;font-size:13px;letter-spacing:.2em;margin-bottom:6px}' +
    '#hg p{margin:0 0 18px;font-size:15px;color:#555}' +
    '#hg input{width:100%;box-sizing:border-box;font-size:18px;text-align:center;letter-spacing:.3em;padding:13px;border:1.5px solid #e6c9d0;border-radius:14px;margin-bottom:12px}' +
    '#hg button{width:100%;font-size:16px;font-weight:600;padding:14px;border:0;border-radius:999px;background:#E94F73;color:#fff;cursor:pointer}' +
    '#hg i{display:block;min-height:18px;margin-top:10px;font-style:normal;font-size:13px;color:#c0392b}';
  document.head.appendChild(st);

  function build() {
    var d = document.createElement('div');
    d.id = 'hg';
    d.innerHTML = '<form><b>HARMONY CLEANING</b><p>Test version. Enter the password to continue.</p>' +
      '<input type="password" inputmode="numeric" autocomplete="off" placeholder="Password" aria-label="Password" autofocus>' +
      '<button type="submit">Open</button><i></i></form>';
    document.body.appendChild(d);
    var f = d.querySelector('form'), inp = d.querySelector('input'), msg = d.querySelector('i');
    inp.focus();
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      if (inp.value === PASSWORD) {
        try { sessionStorage.setItem('harmonyPink', '1'); } catch (x) {}
        inp.blur(); st.remove(); d.remove();
        /* phones: the keyboard can leave the page scrolled; always start at the top */
        var top = function () { window.scrollTo(0, 0); }; top(); setTimeout(top, 80); setTimeout(top, 350);
      } else { msg.textContent = 'Wrong password'; inp.value = ''; inp.focus(); }
    });
  }
  if (document.body) build(); else document.addEventListener('DOMContentLoaded', build);
})();
