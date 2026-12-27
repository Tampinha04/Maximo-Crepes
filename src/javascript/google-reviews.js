/* =====================================================================
   Máximo Crepes — Avaliações do Google (ao vivo)
   ---------------------------------------------------------------------
   A nota aparece em todo elemento com data-google-nota; o 4,8 escrito no
   HTML é o valor reserva.

   Busca nota média, total de avaliações e as últimas avaliações escritas
   através da função "google-reviews" do Supabase (que fala com a Google
   Places API com segurança).

   Reusa as chaves já configuradas em eventos-config.js (window.MAXIMO_SUPABASE).
   Enquanto o Supabase/Google não estiver configurado, o site mantém o
   conteúdo estático que já está no HTML (fallback), sem quebrar nada.
   ===================================================================== */
(function () {
  "use strict";

  const cfg = window.MAXIMO_SUPABASE || {};
  const configured =
    cfg.SUPABASE_URL &&
    cfg.SUPABASE_ANON_KEY &&
    !String(cfg.SUPABASE_URL).startsWith("COLE_AQUI") &&
    !String(cfg.SUPABASE_ANON_KEY).startsWith("COLE_AQUI");

  // Sem configuração → mantém as avaliações estáticas do HTML.
  if (!configured) return;

  const ENDPOINT =
    String(cfg.SUPABASE_URL).replace(/\/+$/, "") +
    "/functions/v1/google-reviews";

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
        }[c]),
    );

  const nota = (r) =>
    r == null ? "" : Number(r).toFixed(1).replace(".", ",");

  function estrelas(r) {
    let html = "";
    for (let i = 1; i <= 5; i++) {
      if (r >= i - 0.25)
        html += '<i class="fa-solid fa-star" aria-hidden="true"></i>';
      else if (r >= i - 0.75)
        html += '<i class="fa-solid fa-star-half-stroke" aria-hidden="true"></i>';
      else html += '<i class="fa-regular fa-star" aria-hidden="true"></i>';
    }
    return html;
  }

  function recorta(texto, max) {
    const t = String(texto || "").trim();
    if (t.length <= max) return t;
    return t.slice(0, max).replace(/\s+\S*$/, "") + "…";
  }

  function atualizaCartaoGoogle(data) {
    if (data.rating != null) {
      document.querySelectorAll("[data-google-nota]").forEach((el) => {
        el.textContent = nota(data.rating);
      });
    }

    const starsEl = document.querySelector(".google-card-score .google-stars");
    if (starsEl && data.rating != null) starsEl.innerHTML = estrelas(data.rating);

    const countEl = document.querySelector(".google-card-count");
    if (countEl && data.total != null) {
      countEl.textContent =
        data.total.toLocaleString("pt-BR") +
        " avaliações verificadas no Google.";
    }
  }

  function atualizaFeed(reviews) {
    const feed = document.querySelector(".testimonials-feed");
    if (!feed || !reviews || !reviews.length) return;

    const cards = reviews
      .filter((rv) => rv && rv.text && rv.text.trim())
      .slice(0, 3)
      .map(function (rv) {
        return (
          '<article class="testimonial-card">' +
          '<header class="testimonial-card-header">' +
          '<div class="testimonial-card-header-surface">' +
          '<span class="testimonial-avatar" aria-hidden="true"></span>' +
          '<div class="testimonial-identity">' +
          "<strong>" +
          esc(rv.author) +
          "</strong>" +
          "<span>Google Avaliações</span>" +
          "</div>" +
          '<span class="testimonial-date">' +
          esc(rv.relativeTime) +
          "</span>" +
          "</div>" +
          "</header>" +
          '<div class="testimonial-rating" aria-label="Avaliação ' +
          (rv.rating || 5) +
          ' estrelas">' +
          estrelas(rv.rating || 5) +
          "</div>" +
          '<blockquote class="testimonial-quote"><p>' +
          esc(recorta(rv.text, 320)) +
          "</p></blockquote>" +
          '<footer class="testimonial-source">' +
          '<i class="fa-brands fa-google" aria-hidden="true"></i>' +
          "<span>Avaliação verificada</span>" +
          "</footer>" +
          "</article>"
        );
      });

    if (cards.length) feed.innerHTML = cards.join("");
  }

  async function carregar() {
    let data;
    try {
      const res = await fetch(ENDPOINT, {
        headers: {
          apikey: cfg.SUPABASE_ANON_KEY,
          Authorization: "Bearer " + cfg.SUPABASE_ANON_KEY,
        },
      });
      if (!res.ok) return; // mantém o fallback estático
      data = await res.json();
    } catch (_) {
      return; // rede indisponível → mantém o fallback estático
    }
    if (!data || data.error) return;

    atualizaCartaoGoogle(data);
    atualizaFeed(data.reviews);
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", carregar);
  else carregar();
})();
