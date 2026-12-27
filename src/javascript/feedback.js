// Área do cliente: ideias, feedbacks e melhorias (Supabase, tabela "feedbacks").
// O formulário e a votação ficam na home (#opiniao); o painel da equipe fica em
// src/feedback.html#admin.
(function () {
  const TABLE = 'feedbacks';
  const WHATSAPP = '5561982714522';
  const COOLDOWN_MS = 60 * 1000;
  const COOLDOWN_KEY = 'maximo-feedback-enviado';
  const VOTE_TABLE = 'ideias_votacao';
  const VOTER_KEY = 'maximo-eleitor';
  const VOTED_KEY = 'maximo-votos';
  const HOME_OPINIAO = '../index.html#opiniao';
  const VOTABLE = ['ideia', 'sabor', 'melhoria'];

  const VOTE_STATUS = {
    aberta: 'Em votação',
    encerrada: 'Encerrada (oculta)',
    aprovada: 'Virou realidade',
  };

  const TIPOS = {
    ideia: { nome: 'Ideia', icone: 'fa-lightbulb', label: 'Conta sua ideia', placeholder: 'Ex.: que tal um combo crepe + bebida no fim de semana?' },
    sabor: { nome: 'Novo sabor', icone: 'fa-utensils', label: 'Qual sabor você quer ver no cardápio?', placeholder: 'Ex.: crepe de frango com cream cheese e pimenta biquinho.' },
    melhoria: { nome: 'Melhoria', icone: 'fa-screwdriver-wrench', label: 'O que podemos melhorar?', placeholder: 'Ex.: a embalagem poderia segurar melhor o calor na entrega.' },
    elogio: { nome: 'Elogio', icone: 'fa-heart', label: 'O que você mais gostou?', placeholder: 'Ex.: o Crepe do Papai estava perfeito e o atendimento foi rápido!' },
    reclamacao: { nome: 'Reclamação', icone: 'fa-triangle-exclamation', label: 'Conta o que aconteceu', placeholder: 'Conta com detalhes (dia, pedido, o que deu errado) para a gente resolver.' },
  };

  const STATUS = {
    novo: 'Novo',
    lido: 'Lido',
    andamento: 'Em andamento',
    resolvido: 'Resolvido',
  };

  const NOTAS = { 1: 'Ruim', 2: 'Regular', 3: 'Boa', 4: 'Muito boa', 5: 'Excelente' };

  const $ = (selector) => document.querySelector(selector);

  const config = window.MAXIMO_SUPABASE || {};
  const supabase =
    window.supabase && config.SUPABASE_URL && !/COLE_AQUI/.test(config.SUPABASE_URL)
      ? window.supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY)
      : null;

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  let toastTimer = null;
  function toast(message) {
    const el = $('#fb-toast');
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
  }

  // ---------- Formulário do cliente ----------

  function initForm() {
    const form = $('#fb-form-el');
    const textarea = $('#fb-mensagem');
    const errorEl = $('#fb-error');
    const submitBtn = $('#fb-submit');
    const openedAt = Date.now();

    function currentTipo() {
      return (form.querySelector('input[name="tipo"]:checked') || {}).value || 'ideia';
    }

    function applyTipo() {
      const tipo = TIPOS[currentTipo()];
      $('#fb-msg-label').textContent = tipo.label;
      textarea.placeholder = tipo.placeholder;
    }

    form.addEventListener('change', (event) => {
      if (event.target.name === 'tipo') applyTipo();
      if (event.target.name === 'nota') $('#fb-stars-label').textContent = NOTAS[event.target.value] || '';
    });

    textarea.addEventListener('input', () => {
      $('#fb-count').textContent = textarea.value.length;
      if (!errorEl.hidden) errorEl.hidden = true;
      textarea.classList.remove('is-invalid');
    });

    function showError(message) {
      errorEl.innerHTML = message;
      errorEl.hidden = false;
    }

    function whatsappFallback(row) {
      const text =
        'Olá! Quero deixar um feedback (' + TIPOS[row.tipo].nome + '):\n\n' + row.mensagem + (row.nome ? '\n\n— ' + row.nome : '');
      return 'https://api.whatsapp.com/send?phone=' + WHATSAPP + '&text=' + encodeURIComponent(text);
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorEl.hidden = true;

      const data = new FormData(form);
      const row = {
        tipo: currentTipo(),
        nota: data.get('nota') ? Number(data.get('nota')) : null,
        mensagem: String(data.get('mensagem') || '').trim(),
        nome: String(data.get('nome') || '').trim() || null,
        contato: String(data.get('contato') || '').trim() || null,
        pode_contatar: data.get('pode_contatar') === 'on',
        pagina: location.pathname.slice(-120),
      };

      // Robôs preenchem o campo escondido ou enviam rápido demais: fingimos sucesso.
      if (data.get('site') || Date.now() - openedAt < 2500) {
        showSuccess(row);
        return;
      }

      if (row.mensagem.length < 5) {
        textarea.classList.add('is-invalid');
        textarea.focus();
        showError('Escreve um pouquinho mais para a gente entender (mínimo de 5 letras).');
        return;
      }

      let lastSent = 0;
      try {
        lastSent = Number(localStorage.getItem(COOLDOWN_KEY)) || 0;
      } catch (error) {
        lastSent = 0;
      }
      if (Date.now() - lastSent < COOLDOWN_MS) {
        showError('Você acabou de enviar uma mensagem. Espere um minutinho para mandar outra.');
        return;
      }

      submitBtn.disabled = true;
      submitBtn.querySelector('span').textContent = 'Enviando...';

      try {
        if (!supabase) throw new Error('Banco de dados não configurado');
        const { error } = await supabase.from(TABLE).insert(row);
        if (error) throw error;
        try {
          localStorage.setItem(COOLDOWN_KEY, String(Date.now()));
        } catch (storageError) {
          // sem armazenamento: só não aplica o intervalo entre envios
        }
        showSuccess(row);
      } catch (error) {
        console.error('Falha ao enviar feedback:', error);
        showError(
          'Não conseguimos enviar agora. <button type="button" class="fb-inline-link">Envie pelo WhatsApp</button> que a mensagem chega do mesmo jeito.'
        );
        // Botão em vez de link: o Analytics registra o destino dos links externos
        // clicados, e este contém o nome e a mensagem da pessoa.
        errorEl.querySelector('button').addEventListener('click', () => {
          window.open(whatsappFallback(row), '_blank', 'noopener');
        });
      } finally {
        submitBtn.disabled = false;
        submitBtn.querySelector('span').textContent = 'Enviar para a equipe';
      }
    });

    function showSuccess(row) {
      const messages = {
        elogio: 'Que alegria ler isso! Vamos mostrar para toda a equipe.',
        reclamacao: row.contato
          ? 'Sentimos muito pelo que aconteceu. A equipe vai ler com atenção e entrar em contato.'
          : 'Sentimos muito pelo que aconteceu. A equipe vai ler com atenção para não se repetir.',
        sabor: 'Anotado! Quem sabe esse sabor não aparece no cardápio em breve?',
      };
      $('#fb-success-text').textContent =
        messages[row.tipo] || 'Sua mensagem chegou para a equipe. É assim que o Máximo fica cada vez melhor.';
      form.hidden = true;
      const success = $('#fb-success');
      success.hidden = false;
      success.focus({ preventScroll: true });
      $('#fb-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    $('#fb-again').addEventListener('click', () => {
      form.reset();
      $('#fb-count').textContent = '0';
      $('#fb-stars-label').textContent = '';
      applyTipo();
      $('#fb-success').hidden = true;
      form.hidden = false;
      textarea.focus();
    });

    applyTipo();
  }

  // ---------- Votação pública ----------

  // Devolve a função que recarrega a lista (usada pelo painel ao publicar/mudar status).
  function initVoting() {
    const voteSection = $('#fb-votacao');
    const voteList = $('#fb-vote-list');
    let publicIdeas = [];
    let voteTab = 'aberta';
    const voting = new Set();

    function readStorage(key, fallback) {
      try {
        const value = JSON.parse(localStorage.getItem(key));
        return value == null ? fallback : value;
      } catch (error) {
        return fallback;
      }
    }

    function writeStorage(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch (error) {
        // sem armazenamento: o voto vale, só não fica marcado depois de recarregar
      }
    }

    function randomId() {
      if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
      return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
        const random = (Math.random() * 16) | 0;
        return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
      });
    }

    // Identificador anônimo deste navegador: o banco aceita um voto por ideia para cada um.
    let voterId = readStorage(VOTER_KEY, null);
    if (!voterId) {
      voterId = randomId();
      writeStorage(VOTER_KEY, voterId);
    }
    const myVotes = new Set(readStorage(VOTED_KEY, []));

    async function loadPublicIdeas() {
      if (!supabase) return;
      const { data, error } = await supabase
        .from(VOTE_TABLE)
        .select('id, tipo, titulo, descricao, votos, status, created_at')
        .in('status', ['aberta', 'aprovada'])
        .order('votos', { ascending: false })
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Falha ao carregar votação:', error);
        return;
      }
      publicIdeas = data || [];
      const hasIdeas = publicIdeas.length > 0;
      voteSection.hidden = !hasIdeas;
      const heroLink = $('#fb-hero-vote');
      if (heroLink) heroLink.hidden = !hasIdeas;
      if (hasIdeas && !publicIdeas.some((idea) => idea.status === 'aberta')) voteTab = 'aprovada';
      renderPublicIdeas();
    }

    function renderPublicIdeas() {
      const counts = { aberta: 0, aprovada: 0 };
      publicIdeas.forEach((idea) => {
        counts[idea.status] += 1;
      });
      $('#fb-vote-count-aberta').textContent = counts.aberta;
      $('#fb-vote-count-aprovada').textContent = counts.aprovada;
      voteSection.querySelectorAll('[data-vote-tab]').forEach((tab) => {
        const active = tab.dataset.voteTab === voteTab;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
      });

      const ideas = publicIdeas.filter((idea) => idea.status === voteTab);
      const top = Math.max(1, ...ideas.map((idea) => idea.votos));

      voteList.innerHTML = ideas.length
        ? ideas
            .map((idea, index) => {
              const tipo = TIPOS[idea.tipo] || TIPOS.ideia;
              const voted = myVotes.has(idea.id);
              const open = idea.status === 'aberta';
              const plural = idea.votos === 1 ? 'voto' : 'votos';
              return `
                <li class="fb-idea fb-idea--${escapeHtml(idea.tipo)}${voted ? ' is-voted' : ''}" data-idea="${escapeHtml(idea.id)}">
                  <div class="fb-idea__body">
                    <span class="fb-idea__tipo"><i class="fa-solid ${tipo.icone}" aria-hidden="true"></i> ${escapeHtml(tipo.nome)}
                      ${open && index === 0 && idea.votos > 0 ? '<em class="fb-idea__lead"><i class="fa-solid fa-crown" aria-hidden="true"></i> Mais votada</em>' : ''}
                      ${!open ? '<em class="fb-idea__done"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Virou realidade</em>' : ''}
                    </span>
                    <h3>${escapeHtml(idea.titulo)}</h3>
                    ${idea.descricao ? `<p>${escapeHtml(idea.descricao)}</p>` : ''}
                    <div class="fb-idea__bar" aria-hidden="true"><span style="width:${Math.round((idea.votos / top) * 100)}%"></span></div>
                  </div>
                  ${
                    open
                      ? `<button type="button" class="fb-idea__vote" data-vote aria-pressed="${voted}"
                          aria-label="${voted ? 'Tirar meu voto de' : 'Votar em'} ${escapeHtml(idea.titulo)}">
                          <i class="fa-${voted ? 'solid' : 'regular'} fa-heart" aria-hidden="true"></i>
                          <strong>${idea.votos}</strong><small>${voted ? 'Votou!' : plural}</small>
                        </button>`
                      : `<div class="fb-idea__vote fb-idea__vote--static"><i class="fa-solid fa-heart" aria-hidden="true"></i><strong>${idea.votos}</strong><small>${plural}</small></div>`
                  }
                </li>`;
            })
            .join('')
        : `<li class="fb-empty">${
            voteTab === 'aberta' ? 'Nenhuma ideia em votação agora. Mande a sua lá em cima!' : 'Em breve as primeiras ideias da galera vão aparecer aqui.'
          }</li>`;
    }

    voteSection.addEventListener('click', async (event) => {
      const tab = event.target.closest('[data-vote-tab]');
      if (tab) {
        voteTab = tab.dataset.voteTab;
        renderPublicIdeas();
        return;
      }

      const button = event.target.closest('[data-vote]');
      if (!button) return;
      const id = button.closest('[data-idea]').dataset.idea;
      const idea = publicIdeas.find((entry) => entry.id === id);
      if (!idea || voting.has(id)) return;

      // Atualiza na hora e confirma com o banco em seguida.
      voting.add(id);
      const wasVoted = myVotes.has(id);
      const before = idea.votos;
      if (wasVoted) myVotes.delete(id);
      else myVotes.add(id);
      idea.votos = Math.max(0, before + (wasVoted ? -1 : 1));
      renderPublicIdeas();

      const { data, error } = await supabase.rpc('alternar_voto', { p_ideia: id, p_eleitor: voterId });
      voting.delete(id);
      const result = Array.isArray(data) ? data[0] : data;

      if (error || !result) {
        console.error('Falha ao votar:', error);
        if (wasVoted) myVotes.add(id);
        else myVotes.delete(id);
        idea.votos = before;
        toast(/encerrada/i.test((error && error.message) || '') ? 'Essa votação já foi encerrada.' : 'Não foi possível registrar o voto. Tente de novo.');
      } else {
        if (result.ja_votou) myVotes.add(id);
        else myVotes.delete(id);
        idea.votos = result.total;
        if (result.ja_votou) toast('Voto registrado! Obrigado por participar.');
      }
      writeStorage(VOTED_KEY, Array.from(myVotes));
      renderPublicIdeas();
    });

    loadPublicIdeas();
    return loadPublicIdeas;
  }

  // ---------- Painel da equipe (#admin) ----------

  function initTeamPanel() {
    const adminSection = $('#fb-admin');
    const loginModal = $('#fb-login');
    let allRows = [];
    let adminIdeas = [];
    let tipoFilter = '';

    function openLogin() {
      if (!supabase) {
        toast('Supabase não configurado.');
        return;
      }
      loginModal.hidden = false;
      $('#fb-login-email').focus();
    }

    // Esta página é só da equipe: quem não entrar volta para a seção "Sua opinião" da home.
    function leavePanel() {
      location.replace(HOME_OPINIAO);
    }

    function closeLogin() {
      loginModal.hidden = true;
      if (adminSection.hidden) leavePanel();
    }

    loginModal.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-login]')) closeLogin();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !loginModal.hidden) closeLogin();
    });

    $('#fb-login-form').addEventListener('submit', async (event) => {
      event.preventDefault();
      const loginError = $('#fb-login-error');
      loginError.hidden = true;
      const { error } = await supabase.auth.signInWithPassword({
        email: $('#fb-login-email').value.trim(),
        password: $('#fb-login-pass').value,
      });
      if (error) {
        loginError.textContent = 'Não foi possível entrar: confira o e-mail e a senha.';
        loginError.hidden = false;
        return;
      }
      closeLogin();
      await showAdmin();
    });

    $('#fb-logout').addEventListener('click', async () => {
      await supabase.auth.signOut();
      leavePanel();
    });

    $('#fb-refresh').addEventListener('click', loadFeedbacks);
    $('#fb-filter-status').addEventListener('change', renderList);

    $('#fb-filter-tipo').addEventListener('click', (event) => {
      const chip = event.target.closest('[data-tipo]');
      if (!chip) return;
      tipoFilter = chip.dataset.tipo;
      renderFilters();
      renderList();
    });

    async function showAdmin() {
      adminSection.hidden = false;
      await loadFeedbacks();
      adminSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    function adminMessage(text) {
      const el = $('#fb-admin-msg');
      el.textContent = text || '';
      el.hidden = !text;
    }

    async function loadFeedbacks() {
      adminMessage('Carregando...');
      const [{ data, error }, votes] = await Promise.all([
        supabase.from(TABLE).select('*').order('created_at', { ascending: false }).limit(1000),
        supabase.from(VOTE_TABLE).select('*').order('created_at', { ascending: false }),
      ]);

      if (votes.error) console.error('Falha ao carregar votação:', votes.error);
      adminIdeas = votes.data || [];
      renderAdminVotes();

      if (error) {
        console.error(error);
        adminMessage(
          /relation|does not exist|schema cache/i.test(error.message)
            ? 'A tabela de feedbacks ainda não existe. Rode o arquivo supabase-feedback.sql no SQL Editor do Supabase.'
            : 'Erro ao carregar: ' + error.message
        );
        allRows = [];
      } else {
        allRows = data || [];
        adminMessage(allRows.length ? '' : 'Nenhuma mensagem ainda. Divulgue a página para os clientes!');
      }
      renderStats();
      renderFilters();
      renderList();
    }

    function renderStats() {
      const novos = allRows.filter((row) => row.status === 'novo').length;
      const notas = allRows.filter((row) => row.nota);
      const media = notas.length ? notas.reduce((sum, row) => sum + row.nota, 0) / notas.length : 0;
      const semana = allRows.filter((row) => Date.now() - new Date(row.created_at) < 7 * 864e5).length;

      $('#fb-stats').innerHTML = `
        <div class="fb-stat"><strong>${allRows.length}</strong><span>Mensagens</span></div>
        <div class="fb-stat"><strong>${novos}</strong><span>Novas</span></div>
        <div class="fb-stat"><strong>${semana}</strong><span>Últimos 7 dias</span></div>
        <div class="fb-stat"><strong>${media ? media.toFixed(1).replace('.', ',') : '—'}</strong><span>Nota média${notas.length ? ' (' + notas.length + ')' : ''}</span></div>
      `;
    }

    function renderFilters() {
      const counts = {};
      allRows.forEach((row) => {
        counts[row.tipo] = (counts[row.tipo] || 0) + 1;
      });
      const chips = [['', 'Todos', allRows.length]].concat(
        Object.keys(TIPOS).map((key) => [key, TIPOS[key].nome, counts[key] || 0])
      );
      $('#fb-filter-tipo').innerHTML = chips
        .map(
          ([key, nome, count]) =>
            `<button type="button" class="fb-chip${tipoFilter === key ? ' is-active' : ''}" data-tipo="${key}" aria-pressed="${tipoFilter === key}">${escapeHtml(nome)} <b>${count}</b></button>`
        )
        .join('');
    }

    function contactLink(contato) {
      const digits = contato.replace(/\D/g, '');
      if (/@/.test(contato)) return `<a href="mailto:${escapeHtml(contato)}">${escapeHtml(contato)}</a>`;
      if (digits.length >= 10) {
        const phone = digits.startsWith('55') ? digits : '55' + digits;
        // Botão em vez de link para o telefone do cliente não ir para o Analytics.
        return `<button type="button" class="fb-inline-link" data-wa-phone="${phone}"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> ${escapeHtml(contato)}</button>`;
      }
      return escapeHtml(contato);
    }

    document.addEventListener('click', (event) => {
      const contact = event.target.closest('[data-wa-phone]');
      if (contact) window.open('https://api.whatsapp.com/send?phone=' + contact.dataset.waPhone, '_blank', 'noopener');
    });

    function voteControl(row) {
      if (!VOTABLE.includes(row.tipo)) return '';
      const published = adminIdeas.find((idea) => idea.feedback_id === row.id);
      if (published) {
        return `<button type="button" class="fb-item__published" data-go-votes>
          <i class="fa-solid fa-check-to-slot" aria-hidden="true"></i> ${escapeHtml(VOTE_STATUS[published.status])} · ${published.votos} ${published.votos === 1 ? 'voto' : 'votos'}
        </button>`;
      }
      return `<button type="button" class="fb-item__publish" data-publish><i class="fa-solid fa-bullhorn" aria-hidden="true"></i> Colocar em votação</button>`;
    }

    function renderAdminVotes() {
      const open = adminIdeas.filter((idea) => idea.status === 'aberta').length;
      $('#fb-admin-vote-count').textContent = open;
      const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });
      const sorted = adminIdeas.slice().sort((a, b) => b.votos - a.votos);

      $('#fb-admin-votes').innerHTML = sorted.length
        ? sorted
            .map((idea) => {
              const tipo = TIPOS[idea.tipo] || TIPOS.ideia;
              const options = Object.keys(VOTE_STATUS)
                .map((key) => `<option value="${key}"${idea.status === key ? ' selected' : ''}>${VOTE_STATUS[key]}</option>`)
                .join('');
              return `
                <li class="fb-item fb-item--${escapeHtml(idea.tipo)}" data-vote-id="${escapeHtml(idea.id)}">
                  <div class="fb-item__top">
                    <span class="fb-item__tipo"><i class="fa-solid ${tipo.icone}" aria-hidden="true"></i> ${escapeHtml(tipo.nome)}</span>
                    <time datetime="${escapeHtml(idea.created_at)}">Publicada em ${dateFormat.format(new Date(idea.created_at))}</time>
                  </div>
                  <strong class="fb-item__title">${escapeHtml(idea.titulo)}</strong>
                  ${idea.descricao ? `<p class="fb-item__msg">${escapeHtml(idea.descricao)}</p>` : ''}
                  <span class="fb-item__votes"><i class="fa-solid fa-heart" aria-hidden="true"></i> ${idea.votos} ${idea.votos === 1 ? 'voto' : 'votos'}</span>
                  <div class="fb-item__actions">
                    <label class="fb-field fb-field--inline"><span class="sr-only">Situação</span>
                      <select data-vote-status>${options}</select></label>
                    <button type="button" class="fb-link fb-link--danger" data-vote-delete><i class="fa-solid fa-trash-can" aria-hidden="true"></i> Remover</button>
                  </div>
                </li>`;
            })
            .join('')
        : '<li class="fb-empty">Nenhuma ideia publicada ainda.</li>';
    }

    function switchAdminTab(name) {
      adminSection.querySelectorAll('[data-admin-tab]').forEach((tab) => {
        const active = tab.dataset.adminTab === name;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', String(active));
      });
      adminSection.querySelectorAll('[data-admin-panel]').forEach((panel) => {
        panel.hidden = panel.dataset.adminPanel !== name;
      });
    }

    adminSection.addEventListener('click', (event) => {
      const tab = event.target.closest('[data-admin-tab]');
      if (tab) switchAdminTab(tab.dataset.adminTab);
      if (event.target.closest('[data-go-votes]')) switchAdminTab('votacao');
    });

    $('#fb-admin-votes').addEventListener('change', async (event) => {
      if (!event.target.matches('[data-vote-status]')) return;
      const item = event.target.closest('[data-vote-id]');
      const { error } = await supabase.from(VOTE_TABLE).update({ status: event.target.value }).eq('id', item.dataset.voteId);
      if (error) {
        toast('Não foi possível mudar a situação.');
        return;
      }
      const idea = adminIdeas.find((entry) => entry.id === item.dataset.voteId);
      if (idea) idea.status = event.target.value;
      renderAdminVotes();
      renderList();
      refreshPublicIdeas();
      toast('Situação atualizada.');
    });

    $('#fb-admin-votes').addEventListener('click', async (event) => {
      if (!event.target.closest('[data-vote-delete]')) return;
      if (!window.confirm('Remover esta ideia da votação? Os votos dela serão apagados.')) return;
      const item = event.target.closest('[data-vote-id]');
      const { error } = await supabase.from(VOTE_TABLE).delete().eq('id', item.dataset.voteId);
      if (error) {
        toast('Não foi possível remover.');
        return;
      }
      adminIdeas = adminIdeas.filter((idea) => idea.id !== item.dataset.voteId);
      renderAdminVotes();
      renderList();
      refreshPublicIdeas();
      toast('Ideia removida da votação.');
    });

    // Janela "Colocar em votação"
    const publishModal = $('#fb-publish');
    const publishForm = $('#fb-publish-form');
    let publishingId = null;

    function openPublish(row) {
      publishingId = row.id;
      publishForm.reset();
      publishForm.tipo.value = row.tipo;
      const text = row.mensagem.replace(/\s+/g, ' ').trim();
      publishForm.titulo.value = text.length <= 90 ? text : text.slice(0, 87).replace(/\s+\S*$/, '') + '...';
      publishForm.descricao.value = text.length > 90 ? text.slice(0, 400) : '';
      $('#fb-publish-error').hidden = true;
      publishModal.hidden = false;
      publishForm.titulo.focus();
      publishForm.titulo.select();
    }

    function closePublish() {
      publishModal.hidden = true;
      publishingId = null;
    }

    publishModal.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-publish]')) closePublish();
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !publishModal.hidden) closePublish();
    });

    publishForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const idea = {
        feedback_id: publishingId,
        tipo: publishForm.tipo.value,
        titulo: publishForm.titulo.value.trim(),
        descricao: publishForm.descricao.value.trim() || null,
      };
      const errorBox = $('#fb-publish-error');
      if (idea.titulo.length < 3) {
        errorBox.textContent = 'Escreva um título com pelo menos 3 letras.';
        errorBox.hidden = false;
        return;
      }

      const { data, error } = await supabase.from(VOTE_TABLE).insert(idea).select().single();
      if (error) {
        console.error(error);
        errorBox.textContent = /relation|does not exist|schema cache/i.test(error.message)
          ? 'A tabela de votação ainda não existe. Rode o supabase-feedback.sql no Supabase.'
          : 'Não foi possível publicar: ' + error.message;
        errorBox.hidden = false;
        return;
      }

      adminIdeas.unshift(data);
      const row = allRows.find((entry) => entry.id === publishingId);
      if (row && row.status === 'novo') {
        row.status = 'andamento';
        await supabase.from(TABLE).update({ status: 'andamento' }).eq('id', row.id);
      }
      closePublish();
      renderAdminVotes();
      renderStats();
      renderList();
      refreshPublicIdeas();
      toast('Publicada! Os clientes já podem votar.');
    });

    function renderList() {
      const status = $('#fb-filter-status').value;
      const rows = allRows.filter((row) => (!tipoFilter || row.tipo === tipoFilter) && (!status || row.status === status));
      const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

      $('#fb-list').innerHTML = rows.length
        ? rows
            .map((row) => {
              const tipo = TIPOS[row.tipo] || { nome: row.tipo, icone: 'fa-comment' };
              const stars = row.nota
                ? `<span class="fb-item__stars" aria-label="${row.nota} de 5 estrelas">${'★'.repeat(row.nota)}${'☆'.repeat(5 - row.nota)}</span>`
                : '';
              const statusOptions = Object.keys(STATUS)
                .map((key) => `<option value="${key}"${row.status === key ? ' selected' : ''}>${STATUS[key]}</option>`)
                .join('');
              return `
                <li class="fb-item fb-item--${escapeHtml(row.tipo)}${row.status === 'novo' ? ' is-new' : ''}" data-id="${escapeHtml(row.id)}">
                  <div class="fb-item__top">
                    <span class="fb-item__tipo"><i class="fa-solid ${tipo.icone}" aria-hidden="true"></i> ${escapeHtml(tipo.nome)}</span>
                    ${stars}
                    <time datetime="${escapeHtml(row.created_at)}">${dateFormat.format(new Date(row.created_at))}</time>
                  </div>
                  <p class="fb-item__msg">${escapeHtml(row.mensagem)}</p>
                  <div class="fb-item__meta">
                    <span><i class="fa-solid fa-user" aria-hidden="true"></i> ${escapeHtml(row.nome || 'Anônimo')}</span>
                    ${row.contato ? `<span>${contactLink(row.contato)}</span>` : ''}
                    ${row.pode_contatar ? '<span class="fb-item__ok"><i class="fa-solid fa-phone" aria-hidden="true"></i> Aceita contato</span>' : ''}
                  </div>
                  ${voteControl(row)}
                  <div class="fb-item__actions">
                    <label class="fb-field fb-field--inline"><span class="sr-only">Status</span>
                      <select data-status>${statusOptions}</select></label>
                    <button type="button" class="fb-link fb-link--danger" data-delete><i class="fa-solid fa-trash-can" aria-hidden="true"></i> Apagar</button>
                  </div>
                </li>`;
            })
            .join('')
        : allRows.length
        ? '<li class="fb-empty">Nenhuma mensagem com esses filtros.</li>'
        : '';
    }

    $('#fb-list').addEventListener('change', async (event) => {
      if (!event.target.matches('[data-status]')) return;
      const item = event.target.closest('[data-id]');
      const { error } = await supabase.from(TABLE).update({ status: event.target.value }).eq('id', item.dataset.id);
      if (error) {
        toast('Não foi possível mudar o status.');
        return;
      }
      const row = allRows.find((entry) => String(entry.id) === item.dataset.id);
      if (row) row.status = event.target.value;
      item.classList.toggle('is-new', event.target.value === 'novo');
      renderStats();
      toast('Status atualizado.');
    });

    $('#fb-list').addEventListener('click', async (event) => {
      if (event.target.closest('[data-publish]')) {
        const row = allRows.find((entry) => String(entry.id) === event.target.closest('[data-id]').dataset.id);
        if (row) openPublish(row);
        return;
      }
      if (!event.target.closest('[data-delete]')) return;
      if (!window.confirm('Apagar esta mensagem para sempre?')) return;
      const item = event.target.closest('[data-id]');
      const { error } = await supabase.from(TABLE).delete().eq('id', item.dataset.id);
      if (error) {
        toast('Não foi possível apagar.');
        return;
      }
      allRows = allRows.filter((row) => String(row.id) !== item.dataset.id);
      renderStats();
      renderFilters();
      renderList();
      toast('Mensagem apagada.');
    });

    async function initAdmin() {
      if (!supabase) {
        leavePanel();
        return;
      }
      const { data } = await supabase.auth.getSession();
      if (data && data.session) {
        await showAdmin();
      } else if (location.hash.toLowerCase() === '#admin') {
        openLogin();
      } else {
        leavePanel();
      }
    }

    window.addEventListener('hashchange', () => {
      if (location.hash.toLowerCase() === '#admin' && adminSection.hidden) openLogin();
    });

    initAdmin();
  }

  // Cada parte só roda se existir na página (home tem formulário e votação; feedback.html tem o painel).
  if ($('#fb-form-el')) initForm();
  const refreshPublicIdeas = $('#fb-votacao') ? initVoting() : () => {};
  if ($('#fb-admin')) initTeamPanel();
})();
