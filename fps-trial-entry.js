(() => {
  "use strict";

  const STYLE_ID = "fps-trial-entry-style";
  const CARD_ID = "fps-trial-entry";

  function ensureStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .login-intro.has-fps-trial-entry{grid-template-rows:auto minmax(0,1fr) auto auto auto;overflow:auto;align-content:start}
      .fps-trial-entry{position:relative;display:block;isolation:isolate;overflow:hidden;width:100%;max-width:780px;margin:4px 0 12px;min-height:190px;border:3px solid #dba741;border-radius:18px;background:linear-gradient(135deg,#07172d 0%,#0b2948 52%,#5f3f8d 100%);box-shadow:0 15px 38px #02081699,0 0 22px #dba74122;color:#fff5dd;text-decoration:none;transform:rotate(-.35deg);transition:transform .16s ease,box-shadow .16s ease}
      .fps-trial-entry:hover,.fps-trial-entry:focus-visible{transform:translate(2px,2px) rotate(0);box-shadow:0 10px 28px #02081699,0 0 28px #dba74133;outline:none}
      .fps-trial-entry::before{content:"";position:absolute;inset:0;background:radial-gradient(circle at 70% 18%,#ffe6912b,transparent 26%),repeating-linear-gradient(115deg,transparent 0 28px,#ffffff08 29px 31px);z-index:-1}
      .fps-trial-entry-copy{position:relative;z-index:5;width:56%;padding:18px 14px 18px 20px;text-shadow:0 2px 0 #101317}
      .fps-trial-entry-kicker{display:inline-block;margin-bottom:4px;padding:4px 7px;border:2px solid #f5d989;border-radius:6px;background:#08172ddd;color:#ffd46f;font:900 10px/1 system-ui,sans-serif;letter-spacing:.14em}
      .fps-trial-entry h3{margin:3px 0 5px;font:900 clamp(32px,4.4vw,48px)/.9 system-ui,sans-serif;letter-spacing:-.05em;text-transform:uppercase}
      .fps-trial-entry p{margin:0;max-width:290px;color:#fff5dd;font:800 12px/1.35 system-ui,sans-serif}
      .fps-trial-entry-cta{display:inline-block;margin-top:12px;padding:8px 11px;border:2px solid #171c22;border-radius:8px;background:linear-gradient(135deg,#ffd36b,#e99c2e);color:#111a27;box-shadow:3px 3px 0 #171c22;font:900 12px/1 system-ui,sans-serif;text-shadow:none}
      .fps-trial-entry-scene{position:absolute;z-index:2;right:0;top:0;width:54%;height:100%}
      .fps-trial-entry-scene img{position:absolute;bottom:-9px;object-fit:contain;filter:drop-shadow(0 6px 2px #0007);user-select:none;pointer-events:none}
      .fps-trial-entry-erling{z-index:3;right:24%;height:122%;transform:rotate(2deg)}
      .fps-trial-entry-gunnar{z-index:2;left:-7%;height:78%;transform:rotate(-7deg)}
      .fps-trial-entry-else{z-index:1;right:-12%;height:88%;transform:rotate(7deg)}
      @media(max-width:700px){.fps-trial-entry{min-height:164px}.fps-trial-entry-copy{width:64%;padding:15px 10px 15px 15px}.fps-trial-entry h3{font-size:29px}.fps-trial-entry-scene{width:48%}.fps-trial-entry-erling{right:14%;height:110%}.fps-trial-entry-gunnar{display:none}.fps-trial-entry-else{right:-22%;height:80%}.fps-trial-entry p{font-size:11px}}
    `;
    document.head.appendChild(style);
  }

  function addCard() {
    const loginForm = document.getElementById("login-form");
    const intro = document.querySelector(".login-intro");
    if (!loginForm || !intro || document.getElementById(CARD_ID)) return;
    ensureStyle();
    intro.classList.add("has-fps-trial-entry");
    const card = document.createElement("a");
    card.id = CARD_ID;
    card.className = "fps-trial-entry";
    card.href = "fps.html?trial=1";
    card.setAttribute("aria-label", "Prøv Erling FPS uden login");
    card.innerHTML = `
      <div class="fps-trial-entry-copy">
        <span class="fps-trial-entry-kicker">PRØV UDEN LOGIN</span>
        <h3>ERLING FPS</h3>
        <p>Regn. Tjen blyanter. Overlev skolen.</p>
        <span class="fps-trial-entry-cta">SPIL NU ✎</span>
      </div>
      <div class="fps-trial-entry-scene" aria-hidden="true">
        <img class="fps-trial-entry-gunnar" src="assets/figurer/gunnar-gider-ik.webp" alt="">
        <img class="fps-trial-entry-erling" src="assets/figurer/erling-aergerlig.webp" alt="">
        <img class="fps-trial-entry-else" src="assets/figurer/eksamens-else.webp" alt="">
        <span class="fps-trial-entry-remoulade"><svg viewBox="0 0 64 40" focusable="false"><rect x="4" y="22" width="56" height="12" rx="3" fill="#6b3a1f"/><rect x="6" y="24" width="52" height="7" rx="2" fill="#8a4a24"/><path d="M8 22c6-8 14-8 22-4 8-6 18-7 26 2-8 3-18 2-26 4-8-1-16 0-22-2z" fill="#6fbf4a"/><ellipse cx="32" cy="18" rx="22" ry="7" fill="#f0d34a"/><circle cx="20" cy="17" r="2.2" fill="#f7e48a"/><circle cx="30" cy="15" r="1.8" fill="#f7e48a"/><circle cx="42" cy="18" r="2" fill="#e8c33a"/><path d="M38 14c6 0 10 4 8 7-4 1-8-1-10-4 0-2 1-3 2-3z" fill="#ef8a7a"/></svg></span>
      </div>`;
    intro.appendChild(card);
  }

  const app = document.getElementById("app");
  if (!app) return;
  ensureStyle();
  const observer = new MutationObserver(addCard);
  observer.observe(app, { childList:true, subtree:true });
  addCard();
})();
