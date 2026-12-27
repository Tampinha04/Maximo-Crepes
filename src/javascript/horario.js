/* =====================================================================
   Máximo Crepes — Horário de funcionamento
   ---------------------------------------------------------------------
   Para mudar o horário, edite só o HORARIO abaixo. O site inteiro usa
   este arquivo (cardápio, carrinho, o horário escrito na página inicial
   e o horário informado ao Google):
     • diasFechados: 0 = domingo, 1 = segunda, 2 = terça ... 6 = sábado
     • datasFechadas: feriados e folgas, no formato "AAAA-MM-DD".
       Ex.: datasFechadas: ['2027-01-01', '2027-02-09'],
     • abre / fecha: horário de Brasília, no formato "HH:MM"
   O horário usado é sempre o de Brasília, não o relógio do visitante.
   ===================================================================== */
(function () {
  const HORARIO = {
    diasFechados: [2], // fechamos só às terças
    datasFechadas: ['2026-12-31', '2027-01-01'], // feriados: "AAAA-MM-DD"
    abre: '17:30',
    fecha: '22:30',
    fuso: 'America/Sao_Paulo',
  };

  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

  function minutos(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  const ABRE = minutos(HORARIO.abre);
  const FECHA = minutos(HORARIO.fecha);

  // "Agora" com os campos (dia, hora) já convertidos para o fuso da loja.
  function agora() {
    const real = new Date();
    try {
      return new Date(real.toLocaleString('en-US', { timeZone: HORARIO.fuso }));
    } catch (error) {
      return real; // navegador antigo: usa o relógio do aparelho
    }
  }

  // "17:30" → "17h30", "18:00" → "18h"
  function horaTexto(hhmm) {
    const [h, m] = hhmm.split(':');
    return Number(h) + 'h' + (m === '00' ? '' : m);
  }

  function maiuscula(texto) {
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  function dataISO(data) {
    const doisDigitos = (n) => String(n).padStart(2, '0');
    return data.getFullYear() + '-' + doisDigitos(data.getMonth() + 1) + '-' + doisDigitos(data.getDate());
  }

  function dataFechada(data) {
    return HORARIO.datasFechadas.includes(dataISO(data));
  }

  function diaAberto(data) {
    return !HORARIO.diasFechados.includes(data.getDay()) && !dataFechada(data);
  }

  function estaAberto(data) {
    const d = data || agora();
    const agoraMin = d.getHours() * 60 + d.getMinutes();
    return diaAberto(d) && agoraMin >= ABRE && agoraMin <= FECHA;
  }

  // Próximo dia/hora de abertura (hoje mais tarde ou no próximo dia aberto).
  function proximaAbertura(data) {
    const base = data || agora();
    const agoraMin = base.getHours() * 60 + base.getMinutes();

    // Olha até um ano à frente, para funcionar mesmo com férias longas.
    for (let i = 0; i < 366; i += 1) {
      const dia = new Date(base);
      dia.setDate(base.getDate() + i);
      dia.setHours(Math.floor(ABRE / 60), ABRE % 60, 0, 0);
      if (diaAberto(dia) && (i > 0 || agoraMin < ABRE)) return dia;
    }
    return null;
  }

  function faltaParaAbrir(data) {
    const base = data || agora();
    const proxima = proximaAbertura(base);
    return proxima ? Math.max(0, proxima - base) : 0;
  }

  // "2h 15min", "40min", "1 dia e 3h"
  function tempoTexto(ms) {
    const totalMin = Math.ceil(ms / 60000);
    const dias = Math.floor(totalMin / 1440);
    const horas = Math.floor((totalMin % 1440) / 60);
    const min = totalMin % 60;

    if (dias > 0) {
      const parte = horas > 0 ? ' e ' + horas + 'h' : '';
      return dias + (dias === 1 ? ' dia' : ' dias') + parte;
    }
    if (horas > 0) return horas + 'h' + (min > 0 ? ' ' + min + 'min' : '');
    return Math.max(1, min) + 'min';
  }

  // "hoje às 17h30", "amanhã às 17h30", "quarta às 17h30", "quarta (07/01) às 17h30"
  function quandoAbreTexto(data) {
    const base = data || agora();
    const proxima = proximaAbertura(base);
    if (!proxima) return '';

    const diasDiferenca = Math.round(
      (new Date(proxima).setHours(0, 0, 0, 0) - new Date(base).setHours(0, 0, 0, 0)) / 864e5
    );
    let quando = DIAS[proxima.getDay()];
    if (diasDiferenca === 0) quando = 'hoje';
    else if (diasDiferenca === 1) quando = 'amanhã';
    else if (diasDiferenca >= 7) quando += ' (' + dataISO(proxima).split('-').reverse().slice(0, 2).join('/') + ')';
    return quando + ' às ' + horaTexto(HORARIO.abre);
  }

  // "Quarta a segunda", "Todos os dias" ou "Segunda, quarta e sexta"
  function textoDias() {
    const abertos = [1, 2, 3, 4, 5, 6, 0].filter((dia) => !HORARIO.diasFechados.includes(dia));
    if (abertos.length === 7) return 'Todos os dias';

    // Dias em sequência (a semana dá a volta: domingo → segunda) viram "X a Y".
    const inicios = abertos.filter((dia) => !abertos.includes((dia + 6) % 7));
    if (abertos.length > 2 && inicios.length === 1) {
      return maiuscula(DIAS[inicios[0]]) + ' a ' + DIAS[(inicios[0] + abertos.length - 1) % 7];
    }
    return maiuscula(abertos.map((dia) => DIAS[dia]).join(', ').replace(/, ([^,]*)$/, ' e $1'));
  }

  // "Quarta a segunda, das 17h30 às 22h30"
  function textoHorario() {
    return textoDias() + ', das ' + horaTexto(HORARIO.abre) + ' às ' + horaTexto(HORARIO.fecha);
  }

  // Frase curta para mostrar no carrinho
  function textoStatus(data) {
    const base = data || agora();
    if (estaAberto(base)) return 'Aberto agora até ' + horaTexto(HORARIO.fecha);
    return 'Fechado — abrimos ' + quandoAbreTexto(base) + ' (falta ' + tempoTexto(faltaParaAbrir(base)) + ')';
  }

  // Mensagem temática de quando a pessoa tenta pedir fora do horário
  function mensagemFechada(data) {
    const base = data || agora();
    const dia = base.getDay();
    const agoraMin = base.getHours() * 60 + base.getMinutes();
    const voltamos = 'Voltamos ' + quandoAbreTexto(base) + '.';

    if (HORARIO.diasFechados.includes(dia)) {
      const unico = HORARIO.diasFechados.length === 1;
      return {
        titulo: maiuscula(DIAS[dia]) + ' é dia de descanso da chapa',
        texto: (unico ? 'É o único dia da semana em que a gente para. ' : '') + voltamos,
      };
    }
    if (dataFechada(base)) {
      return {
        titulo: 'Hoje a chapa está de folga',
        texto: 'Não vamos abrir hoje. ' + voltamos,
      };
    }
    if (agoraMin < ABRE) {
      return {
        titulo: 'A chapa ainda está esquentando',
        texto: 'A massa está descansando e o recheio sendo preparado. Já já a gente abre!',
      };
    }
    return {
      titulo: 'A chapa já descansou por hoje',
      texto: 'Fechamos às ' + horaTexto(HORARIO.fecha) + ', mas seu pedido fica guardado aqui. ' + voltamos,
    };
  }

  window.MaximoHorario = {
    config: HORARIO,
    agora,
    estaAberto,
    proximaAbertura,
    faltaParaAbrir,
    tempoTexto,
    quandoAbreTexto,
    textoStatus,
    textoHorario,
    mensagemFechada,
  };

  // Horário escrito nas páginas (o texto do HTML é só reserva).
  document.querySelectorAll('[data-horario-texto]').forEach((el) => {
    el.textContent = textoHorario();
  });

  // Etiqueta "Aberto agora" / "Fechado". Com data-horario-pill="curto", sem a contagem.
  function atualizarEtiquetas() {
    const aberto = estaAberto();
    document.querySelectorAll('[data-horario-pill]').forEach((el) => {
      const curto = el.dataset.horarioPill === 'curto';
      el.hidden = false;
      el.classList.toggle('is-closed', !aberto);
      el.innerHTML = '<i class="fa-solid fa-' + (aberto ? 'circle-check' : 'clock') + '" aria-hidden="true"></i> ';
      el.append(curto && !aberto ? 'Abre ' + quandoAbreTexto() : textoStatus());
    });
  }
  atualizarEtiquetas();
  setInterval(atualizarEtiquetas, 60000);

  // Dados da loja para o Google (index.html): mantém o horário igual ao HORARIO.
  const dadosGoogle = document.querySelector('#dados-google');
  if (dadosGoogle) {
    const SEMANA = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const loja = JSON.parse(dadosGoogle.textContent);
    loja.openingHoursSpecification = [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: SEMANA.filter((nome, dia) => !HORARIO.diasFechados.includes(dia)),
        opens: HORARIO.abre,
        closes: HORARIO.fecha,
      },
    ];
    dadosGoogle.textContent = JSON.stringify(loja);
  }
})();
