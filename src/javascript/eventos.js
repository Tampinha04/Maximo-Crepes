/* =====================================================================
   Máximo Crepes — Área de Eventos no Goiás
   Calendário de festas, cardápio e vídeos integrados ao Supabase.
   Funciona em MODO DEMO (localStorage) enquanto o Supabase não estiver
   configurado em eventos-config.js.
   ===================================================================== */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /*  1. Conexão (Supabase real OU modo demonstração local)             */
  /* ------------------------------------------------------------------ */
  const cfg = window.MAXIMO_SUPABASE || {};
  const isConfigured =
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !cfg.SUPABASE_URL.startsWith("COLE_AQUI") &&
    !cfg.SUPABASE_ANON_KEY.startsWith("COLE_AQUI");

  let supabase = null;
  if (isConfigured && window.supabase) {
    supabase = window.supabase.createClient(
      cfg.SUPABASE_URL,
      cfg.SUPABASE_ANON_KEY
    );
  }
  const DEMO = !supabase;

  /* Categorias do cardápio do Goiás (ordem em que aparecem) */
  const CATEGORIAS = [
    "Tradicionais",
    "Queridinhos",
    "Caprichados",
    "Novatos",
    "Doces",
  ];
  let cardapioFilter = "Todos";

  /* ---- Dados de exemplo usados apenas no modo demonstração ---------- */
  const today = new Date();
  // Data local: toISOString usa o horário de Londres e viraria o dia às 21h.
  const iso = (d) =>
    [d.getFullYear(), d.getMonth() + 1, d.getDate()]
      .map((n) => String(n).padStart(2, "0"))
      .join("-");
  const demoSeed = {
    eventos: [
      {
        id: "d1",
        titulo: "Festa do Município de Goiânia",
        descricao: "Nossa barraca estará perto do palco principal. Vem provar!",
        data: iso(new Date(today.getFullYear(), today.getMonth(), 14)),
        hora: "18:00",
        cidade: "Goiânia",
        local: "Praça Cívica",
        endereco: "Praça Cívica, Goiânia - GO",
      },
      {
        id: "d2",
        titulo: "Show na Praça — Anápolis",
        descricao: "Crepes feitos na hora durante todo o evento.",
        data: iso(new Date(today.getFullYear(), today.getMonth(), 22)),
        hora: "19:30",
        cidade: "Anápolis",
        local: "Parque de Exposições",
        endereco: "Parque de Exposições, Anápolis - GO",
      },
    ],
    cardapio_goias: [
      {
        id: "c1",
        nome: "Crepe do Papai",
        descricao: "Carne de sol, calabresa, bacon, milho e catupiry.",
        preco: 30,
        categoria: "Tradicionais",
        imagem_url: "",
      },
      {
        id: "c2",
        nome: "Crepe Romeu e Julieta",
        descricao: "Queijo com goiabada cremosa.",
        preco: 24,
        categoria: "Doces",
        imagem_url: "",
      },
    ],
    videos: [
      {
        id: "v1",
        titulo: "Estação de crepes em ação",
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      },
    ],
  };

  /* ---- Camada de dados unificada ----------------------------------- */
  const store = {
    async list(table) {
      if (DEMO) return demoLocal(table).slice();
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data || [];
    },
    async insert(table, row) {
      if (DEMO) {
        const arr = demoLocal(table);
        arr.push(Object.assign({ id: "x" + Date.now() }, row));
        demoSave(table, arr);
        return;
      }
      const { error } = await supabase.from(table).insert(row);
      if (error) throw error;
    },
    async remove(table, id) {
      if (DEMO) {
        demoSave(
          table,
          demoLocal(table).filter((r) => String(r.id) !== String(id))
        );
        return;
      }
      const { error } = await supabase.from(table).delete().eq("id", id);
      if (error) throw error;
    },
  };

  const DEMO_KEY = "maximo_eventos_demo";
  function demoAll() {
    try {
      return JSON.parse(localStorage.getItem(DEMO_KEY)) || demoSeed;
    } catch (_) {
      return demoSeed;
    }
  }
  function demoLocal(table) {
    return demoAll()[table] || [];
  }
  function demoSave(table, arr) {
    const all = demoAll();
    all[table] = arr;
    localStorage.setItem(DEMO_KEY, JSON.stringify(all));
  }

  /* ------------------------------------------------------------------ */
  /*  2. Autenticação (login do admin)                                  */
  /* ------------------------------------------------------------------ */
  const DEMO_AUTH_KEY = "maximo_eventos_admin";
  const auth = {
    async signIn(email, password) {
      if (DEMO) {
        if (!email || !password) throw new Error("Informe email e senha.");
        localStorage.setItem(DEMO_AUTH_KEY, "1");
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
    },
    async signOut() {
      if (DEMO) {
        localStorage.removeItem(DEMO_AUTH_KEY);
        return;
      }
      await supabase.auth.signOut();
    },
    async isAdmin() {
      if (DEMO) return localStorage.getItem(DEMO_AUTH_KEY) === "1";
      const { data } = await supabase.auth.getSession();
      return !!(data && data.session);
    },
  };

  /* ------------------------------------------------------------------ */
  /*  3. Helpers de UI                                                  */
  /* ------------------------------------------------------------------ */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) =>
    Array.from((root || document).querySelectorAll(sel));
  const esc = (s) =>
    String(s == null ? "" : s).replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[c])
    );
  const money = (v) =>
    v == null || v === ""
      ? ""
      : "R$ " + Number(v).toFixed(2).replace(".", ",");

  const MESES = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ];
  function dataLonga(isoStr) {
    if (!isoStr) return "";
    const [y, m, d] = isoStr.split("-").map(Number);
    return d + " de " + MESES[m - 1] + " de " + y;
  }

  let admin = false;
  let eventos = [];

  function toast(msg, ok) {
    let t = $("#evt-toast");
    if (!t) {
      t = document.createElement("div");
      t.id = "evt-toast";
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.className = "evt-toast " + (ok === false ? "is-error" : "is-ok") + " show";
    setTimeout(() => t.classList.remove("show"), 3200);
  }

  /* ------------------------------------------------------------------ */
  /*  4. Abas                                                           */
  /* ------------------------------------------------------------------ */
  function activateTab(id) {
    if (!document.getElementById(id)) return;
    $$(".evt-tab").forEach((b) =>
      b.classList.toggle("active", b.dataset.target === id)
    );
    $$(".evt-panel").forEach((p) =>
      p.classList.toggle("active", p.id === id)
    );
  }
  function initTabs() {
    $$(".evt-tab").forEach((btn) => {
      btn.addEventListener("click", () => activateTab(btn.dataset.target));
    });
    // Links do cabeçalho que apontam para uma aba (ex.: "Cardápio", "Grupo VIP")
    $$("[data-evt-tab]").forEach((link) => {
      link.addEventListener("click", () => activateTab(link.dataset.evtTab));
    });
  }

  function initCardapioFilter() {
    // Chips de filtro (Todos + categorias)
    const bar = $("#evt-cardapio-filter");
    if (bar) {
      const cats = ["Todos"].concat(CATEGORIAS);
      bar.innerHTML = cats
        .map(
          (c) =>
            `<button type="button" class="evt-cat-chip${
              c === cardapioFilter ? " active" : ""
            }" data-cat="${esc(c)}">${esc(c)}</button>`
        )
        .join("");
      bar.querySelectorAll(".evt-cat-chip").forEach((chip) => {
        chip.addEventListener("click", () => {
          cardapioFilter = chip.dataset.cat;
          bar
            .querySelectorAll(".evt-cat-chip")
            .forEach((c) => c.classList.toggle("active", c === chip));
          renderCardapio();
        });
      });
    }
    // Opções do seletor no formulário de novo item
    const sel = $("#evt-cardapio-cat");
    if (sel) {
      sel.innerHTML = CATEGORIAS.map(
        (c) => `<option value="${esc(c)}">${esc(c)}</option>`
      ).join("");
    }
  }

  /* ------------------------------------------------------------------ */
  /*  5. Calendário                                                     */
  /* ------------------------------------------------------------------ */
  let viewYear = today.getFullYear();
  let viewMonth = today.getMonth();
  let selectedEvent = null;

  function eventosDoDia(isoStr) {
    return eventos
      .filter((e) => e.data === isoStr)
      .sort((a, b) => (a.hora || "").localeCompare(b.hora || ""));
  }

  /* Monta o link do Google Maps a partir do endereço/local do evento */
  function mapsUrl(ev) {
    if (ev && ev.endereco && /^https?:\/\//i.test(String(ev.endereco).trim()))
      return String(ev.endereco).trim();
    const base = ev
      ? ev.endereco || [ev.local, ev.cidade].filter(Boolean).join(", ")
      : "";
    const q = (base || "Goiás").trim();
    return (
      "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(q)
    );
  }
  /* Atualiza os links "Localização" do cabeçalho para o evento selecionado */
  function updateMapsLinks() {
    const url = mapsUrl(selectedEvent);
    $$(".evt-maps-link").forEach((a) => {
      a.href = url;
      a.title = selectedEvent
        ? "Como chegar: " +
          (selectedEvent.local || selectedEvent.cidade || "ver no mapa")
        : "Ver localização no mapa";
    });
  }

  function renderCalendar() {
    const grid = $("#evt-cal-grid");
    const label = $("#evt-cal-label");
    if (!grid) return;
    label.textContent = MESES[viewMonth] + " " + viewYear;

    const first = new Date(viewYear, viewMonth, 1);
    const startDow = first.getDay(); // 0 = domingo
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const todayIso = iso(today);

    const dows = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
    let html = dows
      .map((d) => `<span class="evt-cal__dow">${d}</span>`)
      .join("");

    for (let i = 0; i < startDow; i++)
      html += `<span class="evt-cal__cell is-empty"></span>`;

    for (let day = 1; day <= daysInMonth; day++) {
      const dIso = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(
        day
      ).padStart(2, "0")}`;
      const list = eventosDoDia(dIso);
      const has = list.length > 0;
      const cls =
        "evt-cal__cell" +
        (has ? " has-event" : "") +
        (dIso === todayIso ? " is-today" : "");
      html += `<button type="button" class="${cls}" data-date="${dIso}" ${
        has ? "" : "tabindex=-1"
      }>
        <span class="evt-cal__num">${day}</span>
        ${has ? `<span class="evt-cal__dot">${list.length}</span>` : ""}
      </button>`;
    }
    grid.innerHTML = html;

    grid.querySelectorAll(".has-event").forEach((cell) => {
      cell.addEventListener("click", () => showDay(cell.dataset.date));
    });

    // Mostra automaticamente o próximo evento do mês, se houver
    const upcoming = eventos
      .filter((e) => e.data >= todayIso)
      .sort((a, b) => a.data.localeCompare(b.data))[0];
    if (upcoming) showDay(upcoming.data);
    else renderEventList(null);
  }

  function showDay(isoStr) {
    $$("#evt-cal-grid .evt-cal__cell").forEach((c) =>
      c.classList.toggle("is-selected", c.dataset.date === isoStr)
    );
    selectedEvent = eventosDoDia(isoStr)[0] || null;
    updateMapsLinks();
    renderEventList(isoStr);
  }

  function renderEventList(isoStr) {
    const box = $("#evt-cal-list");
    if (!box) return;
    if (!isoStr) {
      box.innerHTML = `<p class="evt-empty">Nenhum evento agendado ainda.${
        admin ? " Use o botão acima para adicionar." : ""
      }</p>`;
      return;
    }
    const list = eventosDoDia(isoStr);
    let html = `<h3 class="evt-cal-list__date">${dataLonga(isoStr)}</h3>`;
    if (!list.length) {
      html += `<p class="evt-empty">Sem eventos neste dia.</p>`;
    } else {
      html += list
        .map(
          (e) => `
        <article class="evt-event-card">
          <div class="evt-event-card__time">
            <i class="fa-solid fa-clock" aria-hidden="true"></i>
            ${esc(e.hora ? String(e.hora).slice(0, 5) : "A definir")}
          </div>
          <div class="evt-event-card__body">
            <h4>${esc(e.titulo)}</h4>
            ${
              e.cidade || e.local
                ? `<p class="evt-event-card__place"><i class="fa-solid fa-location-dot"></i> ${esc(
                    [e.local, e.cidade].filter(Boolean).join(" — ")
                  )}</p>`
                : ""
            }
            ${e.descricao ? `<p>${esc(e.descricao)}</p>` : ""}
            ${
              e.local || e.cidade || e.endereco
                ? `<a class="evt-event-card__map" href="${esc(
                    mapsUrl(e)
                  )}" target="_blank" rel="noopener"><i class="fa-solid fa-diamond-turn-right" aria-hidden="true"></i> Como chegar</a>`
                : ""
            }
          </div>
          ${
            admin
              ? `<button class="evt-del" data-table="eventos" data-id="${e.id}" title="Remover evento"><i class="fa-solid fa-trash"></i></button>`
              : ""
          }
        </article>`
        )
        .join("");
    }
    box.innerHTML = html;
    bindDelete(box);
  }

  /* ------------------------------------------------------------------ */
  /*  6. Cardápio do Goiás                                              */
  /* ------------------------------------------------------------------ */
  async function renderCardapio() {
    const box = $("#evt-cardapio-grid");
    if (!box) return;
    box.innerHTML = `<p class="evt-empty">Carregando cardápio...</p>`;
    let itens = [];
    try {
      itens = await store.list("cardapio_goias");
    } catch (e) {
      box.innerHTML = `<p class="evt-empty">Não foi possível carregar o cardápio.</p>`;
      return;
    }
    if (!itens.length) {
      box.innerHTML = `<p class="evt-empty">Cardápio em breve.${
        admin ? " Adicione o primeiro item." : ""
      }</p>`;
      return;
    }
    const visiveis =
      cardapioFilter === "Todos"
        ? itens
        : itens.filter((i) => (i.categoria || "") === cardapioFilter);
    if (!visiveis.length) {
      box.innerHTML = `<p class="evt-empty">Nenhum item em "${esc(
        cardapioFilter
      )}" ainda.</p>`;
      return;
    }
    box.innerHTML = visiveis
      .map(
        (i) => `
      <article class="evt-menu-card">
        ${
          i.imagem_url
            ? `<figure class="evt-menu-card__media"><img src="${esc(
                i.imagem_url
              )}" alt="${esc(i.nome)}" loading="lazy"></figure>`
            : ""
        }
        <div class="evt-menu-card__body">
          ${
            i.categoria
              ? `<span class="evt-menu-card__tag">${esc(i.categoria)}</span>`
              : ""
          }
          <h3>${esc(i.nome)}</h3>
          ${i.descricao ? `<p>${esc(i.descricao)}</p>` : ""}
          ${
            i.preco != null && i.preco !== ""
              ? `<span class="evt-menu-card__price">${money(i.preco)}</span>`
              : ""
          }
        </div>
        ${
          admin
            ? `<button class="evt-del" data-table="cardapio_goias" data-id="${i.id}" title="Remover item"><i class="fa-solid fa-trash"></i></button>`
            : ""
        }
      </article>`
      )
      .join("");
    bindDelete(box);
  }

  /* ------------------------------------------------------------------ */
  /*  7. Vídeos do Goiás                                                */
  /* ------------------------------------------------------------------ */
  function youtubeId(url) {
    const m = url.match(
      /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/
    );
    return m ? m[1] : null;
  }
  function isInstagram(url) {
    return /instagram\.com\/(p|reel|tv)\//.test(url);
  }

  let igScriptLoaded = false;
  function loadInstagramEmbed() {
    if (igScriptLoaded) {
      if (window.instgrm) window.instgrm.Embeds.process();
      return;
    }
    igScriptLoaded = true;
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.instagram.com/embed.js";
    document.body.appendChild(s);
  }

  async function renderVideos() {
    const box = $("#evt-videos-grid");
    if (!box) return;
    box.innerHTML = `<p class="evt-empty">Carregando vídeos...</p>`;
    let vids = [];
    try {
      vids = await store.list("videos");
    } catch (e) {
      box.innerHTML = `<p class="evt-empty">Não foi possível carregar os vídeos.</p>`;
      return;
    }
    if (!vids.length) {
      box.innerHTML = `<p class="evt-empty">Nenhum vídeo ainda.${
        admin ? " Cole o link do primeiro vídeo." : ""
      }</p>`;
      return;
    }
    let needIg = false;
    box.innerHTML = vids
      .map((v) => {
        const yt = youtubeId(v.url);
        let media;
        if (yt) {
          media = `<div class="evt-video-card__frame"><iframe src="https://www.youtube-nocookie.com/embed/${yt}" title="${esc(
            v.titulo
          )}" loading="lazy" allowfullscreen allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"></iframe></div>`;
        } else if (isInstagram(v.url)) {
          needIg = true;
          media = `<blockquote class="instagram-media" data-instgrm-permalink="${esc(
            v.url
          )}" data-instgrm-version="14" style="margin:0;width:100%"></blockquote>`;
        } else {
          media = `<a class="evt-video-card__link" href="${esc(
            v.url
          )}" target="_blank" rel="noopener"><i class="fa-solid fa-play"></i> Assistir vídeo</a>`;
        }
        return `<article class="evt-video-card">
          ${media}
          <div class="evt-video-card__bar">
            <h3>${esc(v.titulo)}</h3>
            ${
              admin
                ? `<button class="evt-del" data-table="videos" data-id="${v.id}" title="Remover vídeo"><i class="fa-solid fa-trash"></i></button>`
                : ""
            }
          </div>
        </article>`;
      })
      .join("");
    bindDelete(box);
    if (needIg) loadInstagramEmbed();
  }

  /* ------------------------------------------------------------------ */
  /*  8. Exclusão (admin)                                               */
  /* ------------------------------------------------------------------ */
  function bindDelete(root) {
    $$(".evt-del", root).forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Tem certeza que deseja remover?")) return;
        try {
          await store.remove(btn.dataset.table, btn.dataset.id);
          toast("Removido com sucesso.");
          await reloadAll();
        } catch (e) {
          toast("Erro ao remover: " + e.message, false);
        }
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /*  9. Modais (login + formulários de cadastro)                       */
  /* ------------------------------------------------------------------ */
  function openModal(id) {
    const m = $("#" + id);
    if (m) {
      m.classList.add("open");
      const inp = m.querySelector("input, textarea");
      if (inp) setTimeout(() => inp.focus(), 50);
    }
  }
  function closeModal(id) {
    const m = $("#" + id);
    if (m) m.classList.remove("open");
  }

  function initModals() {
    $$("[data-close-modal]").forEach((el) =>
      el.addEventListener("click", () => closeModal(el.dataset.closeModal))
    );
    $$(".evt-modal").forEach((m) =>
      m.addEventListener("click", (ev) => {
        if (ev.target === m) m.classList.remove("open");
      })
    );
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape")
        $$(".evt-modal.open").forEach((m) => m.classList.remove("open"));
    });

    // Login (acesso oculto: a página aberta com #admin na URL abre o login)
    $("#evt-logout-btn").addEventListener("click", async () => {
      await auth.signOut();
      await refreshAdmin();
      toast("Você saiu da área admin.");
    });
    $("#evt-login-form").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const email = $("#evt-login-email").value.trim();
      const pass = $("#evt-login-pass").value;
      try {
        await auth.signIn(email, pass);
        closeModal("evt-modal-login");
        await refreshAdmin();
        toast("Bem-vindo! Modo admin ativo.");
      } catch (e) {
        toast("Falha no login: " + e.message, false);
      }
    });

    // Botões "adicionar"
    $("#evt-add-evento").addEventListener("click", () =>
      openModal("evt-modal-evento")
    );
    $("#evt-add-cardapio").addEventListener("click", () =>
      openModal("evt-modal-cardapio")
    );
    $("#evt-add-video").addEventListener("click", () =>
      openModal("evt-modal-video")
    );

    // Form: evento
    $("#evt-form-evento").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const f = ev.target;
      const row = {
        titulo: f.titulo.value.trim(),
        data: f.data.value,
        hora: f.hora.value || null,
        cidade: f.cidade.value.trim() || null,
        local: f.local.value.trim() || null,
        endereco: f.endereco.value.trim() || null,
        descricao: f.descricao.value.trim() || null,
      };
      if (!row.titulo || !row.data)
        return toast("Preencha título e data.", false);
      try {
        await store.insert("eventos", row);
        f.reset();
        closeModal("evt-modal-evento");
        toast("Evento adicionado!");
        await reloadAll();
      } catch (e) {
        toast("Erro ao salvar: " + e.message, false);
      }
    });

    // Form: cardápio
    $("#evt-form-cardapio").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const f = ev.target;
      const row = {
        nome: f.nome.value.trim(),
        descricao: f.descricao.value.trim() || null,
        preco: f.preco.value ? Number(f.preco.value) : null,
        categoria: f.categoria.value.trim() || null,
        imagem_url: f.imagem_url.value.trim() || null,
      };
      if (!row.nome) return toast("Informe o nome do item.", false);
      try {
        await store.insert("cardapio_goias", row);
        f.reset();
        closeModal("evt-modal-cardapio");
        toast("Item adicionado ao cardápio!");
        await renderCardapio();
      } catch (e) {
        toast("Erro ao salvar: " + e.message, false);
      }
    });

    // Form: vídeo
    $("#evt-form-video").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const f = ev.target;
      const row = {
        titulo: f.titulo.value.trim(),
        url: f.url.value.trim(),
      };
      if (!row.titulo || !row.url)
        return toast("Informe título e link do vídeo.", false);
      try {
        await store.insert("videos", row);
        f.reset();
        closeModal("evt-modal-video");
        toast("Vídeo adicionado!");
        await renderVideos();
      } catch (e) {
        toast("Erro ao salvar: " + e.message, false);
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /*  10. Estado admin                                                  */
  /* ------------------------------------------------------------------ */
  async function refreshAdmin() {
    admin = await auth.isAdmin();
    document.body.classList.toggle("evt-is-admin", admin);
    await reloadAll();
  }

  async function reloadAll() {
    try {
      eventos = await store.list("eventos");
    } catch (e) {
      eventos = [];
    }
    renderCalendar();
    await renderCardapio();
    await renderVideos();
  }

  /* ------------------------------------------------------------------ */
  /*  11. Inicialização                                                 */
  /* ------------------------------------------------------------------ */
  function init() {
    if (DEMO) {
      const banner = $("#evt-demo-banner");
      if (banner) banner.hidden = false;
    }
    initTabs();
    initCardapioFilter();
    initModals();

    // Acesso admin oculto: abrir a página com #admin na URL revela o login.
    const maybeOpenAdmin = () => {
      if ((location.hash || "").toLowerCase() === "#admin")
        openModal("evt-modal-login");
    };
    maybeOpenAdmin();
    window.addEventListener("hashchange", maybeOpenAdmin);

    updateMapsLinks();

    $("#evt-cal-prev").addEventListener("click", () => {
      viewMonth--;
      if (viewMonth < 0) {
        viewMonth = 11;
        viewYear--;
      }
      renderCalendar();
    });
    $("#evt-cal-next").addEventListener("click", () => {
      viewMonth++;
      if (viewMonth > 11) {
        viewMonth = 0;
        viewYear++;
      }
      renderCalendar();
    });

    refreshAdmin();
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
