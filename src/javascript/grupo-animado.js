/* =====================================================================
   Máximo Crepes — Conversa animada do Clube (celular da página inicial)
   ---------------------------------------------------------------------
   No grupo só a equipe escreve: os clientes reagem e votam nas enquetes.
   As mensagens, reações e a enquete ficam escritas no index.html (#zap).
   Este arquivo só faz elas "chegarem" uma por uma, na ordem em que estão.
   Sem JavaScript, ou com animações reduzidas, a conversa aparece pronta.

   A conversa roda só enquanto está na tela, recomeça sozinha e para de
   recomeçar quando a pessoa vota. Para mudar o ritmo, mexa em RITMO.
   ===================================================================== */
(function () {
  'use strict';

  // Tempos em milissegundos
  const RITMO = {
    digitar: 700, // mínimo "digitando..."
    porLetra: 16, // e mais isto a cada letra da mensagem
    digitarMaximo: 1300,
    entreMensagens: 1100,
    entreVotos: 170,
    entreReacoes: 75,
    lerNoFim: 9000, // conversa completa parada antes de recomeçar
  };

  const zap = document.querySelector('#zap');
  if (!zap) return;
  const lista = zap.querySelector('.zap-lista');
  const situacao = zap.querySelector('#zap-situacao');
  const enquete = zap.querySelector('.zap-enquete');
  const dica = enquete.querySelector('.zap-enquete__dica');
  const opcoes = Array.from(enquete.querySelectorAll('.zap-opcao')).map((botao) => ({
    botao,
    final: Number(botao.dataset.votos),
    votos: Number(botao.dataset.votos),
  }));
  const situacaoNormal = situacao.textContent;
  let escolhida = null; // opção em que o visitante votou

  // ---------- Enquete ----------

  function desenharVotos() {
    const total = opcoes.reduce((soma, o) => soma + o.votos + (o === escolhida ? 1 : 0), 0);
    opcoes.forEach((o) => {
      const votos = o.votos + (o === escolhida ? 1 : 0);
      o.botao.querySelector('b').textContent = votos;
      o.botao.querySelector('.zap-opcao__barra span').style.width = (total ? (votos / total) * 100 : 0) + '%';
      o.botao.querySelectorAll('.zap-opcao__quem i').forEach((foto, i) => {
        foto.hidden = o.votos <= i;
      });
      o.botao.setAttribute('aria-pressed', String(o === escolhida));
    });
  }

  opcoes.forEach((o) => {
    o.botao.addEventListener('click', () => {
      escolhida = escolhida === o ? null : o;
      dica.textContent = escolhida ? 'Valeu! Vote de verdade no grupo.' : 'Toque para votar';
      desenharVotos();
    });
  });

  const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calmo || !('IntersectionObserver' in window) || !lista.animate) return;

  // ---------- Relógio: só anda com o celular na tela e sem pausa ----------

  let naTela = false;
  let pausado = false;
  let esperando = []; // conversa e votos correm ao mesmo tempo

  function conferirRelogio() {
    if (!naTela || pausado) return;
    esperando.forEach((seguir) => seguir());
    esperando = [];
  }

  async function espera(ms) {
    for (let falta = ms; falta > 0; falta -= 60) {
      if (!naTela || pausado) await new Promise((ok) => esperando.push(ok));
      await new Promise((ok) => setTimeout(ok, Math.min(60, falta)));
    }
  }

  // ---------- Movimentos ----------

  const SUAVE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

  // A lista fica presa embaixo: o que entra empurra o resto para cima, sem pulo.
  function mudarLista(mudanca) {
    const antes = lista.offsetHeight;
    mudanca();
    const diferenca = lista.offsetHeight - antes;
    if (!diferenca) return;
    lista.animate([{ transform: `translateY(${diferenca}px)` }, { transform: 'none' }], {
      duration: 340,
      easing: SUAVE,
      composite: 'add',
    });
  }

  function surgir(el, de) {
    el.animate([{ opacity: 0, transform: `scale(${de})` }, { opacity: 1, transform: 'none' }], {
      duration: 280,
      easing: 'cubic-bezier(0.3, 1.5, 0.5, 1)',
    });
  }

  // Emoji que sai da mensagem e sobe por fora do celular.
  function voar(emoji, origem) {
    const palco = zap.getBoundingClientRect();
    const fone = zap.querySelector('.zap-fone').getBoundingClientRect();
    const ponto = origem.getBoundingClientRect();
    const el = document.createElement('span');
    el.className = 'zap-voa';
    el.setAttribute('aria-hidden', 'true');
    el.textContent = emoji;
    el.style.left = fone.right - palco.left - 22 + 'px';
    el.style.top = ponto.top - palco.top - 10 + 'px';
    zap.appendChild(el);
    const lado = Math.random() * 26 - 13;
    el.animate(
      [
        { opacity: 0, transform: 'scale(0.4)' },
        { opacity: 1, transform: `translate(${lado}px, -40px) scale(1.1)`, offset: 0.25 },
        { opacity: 0, transform: `translate(${-lado}px, -170px) scale(0.9)` },
      ],
      { duration: 1900, easing: 'ease-out' }
    ).onfinish = () => el.remove();
  }

  // ---------- Roteiro ----------

  const dia = lista.querySelector('.zap-dia');
  const roteiro = Array.from(lista.querySelectorAll('.zap-msg')).map((el) => {
    const reacoes = el.querySelector('.zap-reacoes');
    return {
      el,
      reacoes,
      emojis: reacoes ? Array.from(reacoes.querySelectorAll('span')) : [],
      total: reacoes ? Number(reacoes.querySelector('b').textContent) : 0,
      letras: Array.from(el.querySelectorAll('p')).reduce((soma, p) => soma + p.textContent.length, 0),
    };
  });

  function limpar() {
    lista.replaceChildren(dia);
    roteiro.forEach((m) => {
      if (!m.reacoes) return;
      m.el.classList.remove('tem-reacao');
      m.reacoes.hidden = true;
      m.emojis.forEach((e) => (e.hidden = true));
    });
    opcoes.forEach((o) => (o.votos = 0));
    desenharVotos();
  }

  function criarDigitando() {
    const digitando = document.createElement('li');
    digitando.className = 'zap-msg zap-digitando';
    digitando.setAttribute('aria-hidden', 'true');
    digitando.innerHTML = '<div class="zap-balao"><i></i><i></i><i></i></div>';
    return digitando;
  }

  async function reagir(m) {
    const conta = m.reacoes.querySelector('b');
    for (let i = 0; i < m.emojis.length; i += 1) {
      conta.textContent = i + 1;
      mudarLista(() => {
        m.reacoes.hidden = false;
        m.emojis[i].hidden = false;
        m.el.classList.add('tem-reacao');
      });
      surgir(i ? m.emojis[i] : m.reacoes, 0.3);
      voar(m.emojis[i].textContent, m.reacoes);
      await espera(380);
    }
    for (let n = m.emojis.length + 1; n <= m.total; n += 1) {
      conta.textContent = n;
      if (n % 7 === 0) voar(m.emojis[n % m.emojis.length].textContent, m.reacoes);
      await espera(RITMO.entreReacoes);
    }
  }

  // Mistura os votos: todas as opções sobem juntas até o número escrito no HTML.
  async function receberVotos() {
    const fila = opcoes
      .flatMap((o) => Array.from({ length: o.final }, (_, i) => ({ o, quando: (i + 0.5) / o.final })))
      .sort((a, b) => a.quando - b.quando);
    for (const voto of fila) {
      await espera(RITMO.entreVotos);
      voto.o.votos += 1;
      desenharVotos();
    }
  }

  async function chegar(m) {
    const digitando = criarDigitando();
    situacao.textContent = 'Máximo Crepes está digitando…';
    situacao.classList.add('is-digitando');
    mudarLista(() => lista.append(digitando));
    surgir(digitando, 0.6);
    await espera(Math.min(RITMO.digitar + m.letras * RITMO.porLetra, RITMO.digitarMaximo));

    situacao.textContent = situacaoNormal;
    situacao.classList.remove('is-digitando');
    mudarLista(() => digitando.replaceWith(m.el));
    surgir(m.el, 0.85);
  }

  async function rodar() {
    for (;;) {
      limpar();
      await espera(400);
      const emAndamento = [];
      for (const m of roteiro) {
        await chegar(m);
        if (m.el.contains(enquete)) emAndamento.push(receberVotos());
        await espera(RITMO.entreMensagens);
        if (m.reacoes) emAndamento.push(reagir(m));
        if (m.reacoes) await espera(700);
      }
      await Promise.all(emAndamento);
      await espera(RITMO.lerNoFim);
      if (escolhida) break; // votou: a conversa fica como está
      await lista.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300 }).finished;
    }
    pausa.hidden = true;
  }

  // ---------- Pausa e início ----------

  const pausa = document.querySelector('#zap-pausa');
  pausa.hidden = false;
  pausa.addEventListener('click', () => {
    pausado = !pausado;
    pausa.setAttribute('aria-label', pausado ? 'Continuar a simulação' : 'Pausar a simulação');
    pausa.querySelector('i').className = pausado ? 'fa-solid fa-play' : 'fa-solid fa-pause';
    conferirRelogio();
  });

  new IntersectionObserver(
    (entradas) => {
      naTela = entradas[entradas.length - 1].isIntersecting;
      conferirRelogio();
    },
    { threshold: 0.3 }
  ).observe(zap.querySelector('.zap-fone'));

  rodar();
})();
