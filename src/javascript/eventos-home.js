/* =====================================================================
   Máximo Crepes — Destaque dos Eventos no Goiás na página inicial
   ---------------------------------------------------------------------
   • A seção #eventos-goias-cta fica no FINAL do site por padrão (logo antes
     de "Sua opinião" #opiniao, que é sempre a última).
   • Quando há um evento acontecendo HOJE no Goiás, a seção sobe para
     CIMA do cardápio de Brasília (#menu) e ganha o estado "ao vivo".
   • Assim que o evento acaba (dia seguinte), ela volta para o final.
   • Lê os eventos do Supabase (se configurado em eventos-config.js) ou,
     em modo demonstração, do mesmo localStorage usado na área de eventos.
   ===================================================================== */
(function () {
  "use strict";

  const promo = document.getElementById("eventos-goias-cta");
  if (!promo) return;

  const main = promo.closest("main") || document.querySelector("main");
  const menu = document.getElementById("menu");

  const MESES = [
    "jan", "fev", "mar", "abr", "mai", "jun",
    "jul", "ago", "set", "out", "nov", "dez",
  ];
  const pad = (n) => String(n).padStart(2, "0");

  const todayISO = (function () {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  })();

  function fmtData(isoStr) {
    if (!isoStr) return "";
    const [y, m, d] = isoStr.split("-").map(Number);
    return `${d} ${MESES[(m || 1) - 1]}`;
  }

  /* ---- Fonte de dados: Supabase (REST) ou localStorage (demo) ------- */
  async function fetchEventos() {
    const cfg = window.MAXIMO_SUPABASE || {};
    const configured =
      cfg.SUPABASE_URL &&
      cfg.SUPABASE_ANON_KEY &&
      !String(cfg.SUPABASE_URL).startsWith("COLE_AQUI") &&
      !String(cfg.SUPABASE_ANON_KEY).startsWith("COLE_AQUI");

    if (configured) {
      try {
        const res = await fetch(
          `${cfg.SUPABASE_URL}/rest/v1/eventos?select=*&order=data.asc`,
          {
            headers: {
              apikey: cfg.SUPABASE_ANON_KEY,
              Authorization: "Bearer " + cfg.SUPABASE_ANON_KEY,
            },
          }
        );
        if (res.ok) return await res.json();
      } catch (_) {
        /* silencioso: sem eventos em caso de falha de rede */
      }
      return [];
    }

    // Modo demonstração — mesma chave usada por eventos.js
    try {
      const all = JSON.parse(localStorage.getItem("maximo_eventos_demo"));
      if (all && Array.isArray(all.eventos)) return all.eventos;
    } catch (_) {}
    return [];
  }

  function classify(eventos) {
    const comData = (eventos || []).filter((e) => e && e.data);
    const ativos = comData
      .filter((e) => e.data === todayISO)
      .sort((a, b) => (a.hora || "").localeCompare(b.hora || ""));
    const futuros = comData
      .filter((e) => e.data > todayISO)
      .sort((a, b) => a.data.localeCompare(b.data));
    return { ativo: ativos[0] || null, proximo: futuros[0] || null };
  }

  /* ---- Posiciona a seção conforme houver evento ao vivo ------------- */
  function place(isLive) {
    if (!main) return;
    // Sem evento, volta para o fim do site, mas sempre antes de "Sua opinião",
    // que é a última seção da home.
    const opiniao = document.getElementById("opiniao");
    if (isLive && menu) {
      if (promo.nextElementSibling !== menu) main.insertBefore(promo, menu);
    } else if (opiniao && opiniao.parentElement === main) {
      if (promo.nextElementSibling !== opiniao) main.insertBefore(promo, opiniao);
    } else if (main.lastElementChild !== promo) {
      main.appendChild(promo);
    }
    promo.classList.toggle("is-live", !!isLive);
  }

  function renderHighlight(ativo, proximo) {
    const box = document.getElementById("eventos-cta-highlight");
    const title = document.getElementById("eventos-cta-highlight-title");
    const meta = document.getElementById("eventos-cta-highlight-meta");
    if (!box || !title || !meta) return;

    const ev = ativo || proximo;
    if (!ev) {
      box.hidden = true;
      return;
    }
    const lugar = [ev.local, ev.cidade].filter(Boolean).join(" · ");
    box.hidden = false;

    if (ativo) {
      title.textContent = "Acontecendo hoje: " + (ev.titulo || "Evento no Goiás");
      const hora = ev.hora ? "a partir das " + String(ev.hora).slice(0, 5) : "";
      meta.textContent = [lugar, hora].filter(Boolean).join(" — ");
    } else {
      title.textContent = "Próximo evento: " + (ev.titulo || "Evento no Goiás");
      meta.textContent = [fmtData(ev.data), lugar].filter(Boolean).join(" — ");
    }
  }

  async function run() {
    let eventos = [];
    try {
      eventos = await fetchEventos();
    } catch (_) {
      eventos = [];
    }
    const { ativo, proximo } = classify(eventos);
    place(!!ativo);
    renderHighlight(ativo, proximo);
  }

  run();
})();
