/* =====================================================================
   Máximo Crepes — Avaliações do Google (ao vivo)
   ---------------------------------------------------------------------
   Quando a pessoa chega perto da seção Avaliações, busca no Google a nota,
   o total e as avaliações, pela função "google-reviews" do Supabase.
   Cada busca gasta uma consulta da cota diária; se a cota acabar ou algo
   falhar, ficam a nota e as avaliações fixas que já estão no HTML.

   As regras do Google exigem: autor com foto e link, link para a avaliação
   original, o nome "Google Maps" e o aviso de ordem e filtro.
   Para ligar ou desligar: AVALIACOES_GOOGLE em eventos-config.js.
   ===================================================================== */
(function () {
  "use strict";

  // Mudou aqui? Mude também a frase do aviso em index.html (#avaliacoes-aviso).
  const NOTA_MINIMA = 4;
  const QUANTAS = 3;

  const cfg = window.MAXIMO_SUPABASE || {};
  const secao = document.querySelector("#testimonials");
  if (!cfg.AVALIACOES_GOOGLE || !secao) return;

  const esc = (s) =>
    String(s == null ? "" : s).replace(
      /[&<>"']/g,
      (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );

  // Só aceita endereços https vindos da resposta.
  const link = (url) => (/^https:\/\//.test(url || "") ? esc(url) : "");

  const nota = (r) => Number(r).toFixed(1).replace(".", ",");

  function estrelas(r) {
    let html = "";
    for (let i = 1; i <= 5; i++) {
      const tipo =
        r >= i - 0.25
          ? "fa-solid fa-star"
          : r >= i - 0.75
            ? "fa-solid fa-star-half-stroke"
            : "fa-regular fa-star";
      html += `<i class="${tipo}" aria-hidden="true"></i>`;
    }
    return html;
  }

  function recorta(texto, max) {
    const t = texto.trim();
    return t.length <= max ? t : t.slice(0, max).replace(/\s+\S*$/, "") + "…";
  }

  function mostrarNota(data) {
    if (data.rating == null) return;
    document.querySelectorAll("[data-google-nota]").forEach((el) => {
      el.textContent = nota(data.rating);
    });
    secao.querySelector(".google-stars").innerHTML = estrelas(data.rating);
    if (data.total) {
      secao.querySelector(".google-card-count").textContent =
        `Média de ${data.total.toLocaleString("pt-BR")} avaliações.`;
    }
  }

  function cartao(rv) {
    const foto = link(rv.photo);
    const perfil = link(rv.profileUrl);
    const original = link(rv.url);
    const nome = esc(rv.author || "Cliente do Google");
    return `
      <article class="testimonial-card">
        <header class="testimonial-card-header">
          <div class="testimonial-card-header-surface">
            <span class="testimonial-avatar" aria-hidden="true">${
              foto ? `<img src="${foto}" alt="" width="52" height="52" referrerpolicy="no-referrer" />` : ""
            }</span>
            <div class="testimonial-identity">
              <strong>${
                perfil ? `<a href="${perfil}" target="_blank" rel="noopener nofollow">${nome}</a>` : nome
              }</strong>
              <span class="testimonial-date">${esc(rv.relativeTime)}</span>
            </div>
          </div>
        </header>
        <div class="testimonial-rating" role="img" aria-label="Nota ${esc(rv.rating)} de 5">${estrelas(rv.rating)}</div>
        <blockquote class="testimonial-quote"><p>${esc(recorta(rv.text, 320))}</p></blockquote>
        <footer class="testimonial-source">
          <span class="testimonial-maps" translate="no">Google Maps</span>
          ${original ? `<a href="${original}" target="_blank" rel="noopener nofollow">Ver avaliação</a>` : ""}
        </footer>
      </article>`;
  }

  function mostrarAvaliacoes(reviews) {
    const boas = (reviews || [])
      .filter((rv) => rv.rating >= NOTA_MINIMA && rv.text && rv.text.trim())
      .slice(0, QUANTAS);
    if (!boas.length) return; // ficam as fixas
    const feed = secao.querySelector(".testimonials-feed");
    feed.innerHTML = boas.map(cartao).join("");
    feed.querySelectorAll(".testimonial-avatar img").forEach((img) => {
      img.addEventListener("error", () => img.remove()); // volta o desenho padrão
    });
    secao.querySelector("#avaliacoes-aviso").hidden = false;
  }

  async function carregar() {
    try {
      const res = await fetch(cfg.SUPABASE_URL + "/functions/v1/google-reviews", {
        headers: { apikey: cfg.SUPABASE_ANON_KEY },
      });
      if (!res.ok) return;
      const data = await res.json();
      mostrarNota(data);
      mostrarAvaliacoes(data.reviews);
    } catch (_) {
      // sem conexão com a função: ficam as fixas
    }
  }

  if (!("IntersectionObserver" in window)) return;
  const observador = new IntersectionObserver(
    (entradas) => {
      if (!entradas.some((e) => e.isIntersecting)) return;
      observador.disconnect();
      carregar();
    },
    { rootMargin: "400px 0px" },
  );
  observador.observe(secao);
})();
