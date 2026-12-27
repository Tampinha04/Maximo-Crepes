/* =====================================================================
   Máximo Crepes — Imagem animada do topo (crepe + burger)
   ---------------------------------------------------------------------
   Usa duas imagens com fundo transparente:
     • hero-crepe-burger.webp  → crepe e burger ligados pelo queijo
     • hero-ingredientes.webp  → bacon, milho, tomate, queijo e orégano

   O crepe e o burger flutuam em ritmos diferentes, então o queijo estica
   de verdade. Os ingredientes saltam do crepe quando a página abre,
   acompanham o mouse e se espalham quando a pessoa toca na imagem.

   Se o navegador não conseguir animar, a imagem parada continua no lugar.
   Para ajustar a intensidade, mexa só em AJUSTES.
   ===================================================================== */
(function () {
  'use strict';

  const AJUSTES = {
    flutuar: 16, // quanto o crepe e o burger sobem e descem
    girar: 0.02, // quanto eles inclinam (radianos)
    esticar: 16, // quanto o queijo estica sozinho
    esticarToque: 420, // força do puxão ao tocar na imagem
    espalhar: 1500, // força com que os ingredientes voam no toque
    vapor: 0.5, // 0 = sem vapor
  };

  // Medidas da cena: as posições abaixo valem para esta largura e altura.
  const CENA_L = 1900;
  const CENA_A = 1820;
  const SOBRA = 0.14; // espaço extra em volta para nada ser cortado

  // Cada ingrediente: [x, y, largura, altura no arquivo, centro x, centro y na cena]
  const INGREDIENTES = [
    [1, 1, 108, 110, 300, 1471], [111, 1, 104, 96, 234, 313], [217, 1, 96, 96, 956, 1405], [315, 1, 95, 92, 1562, 1559],
    [412, 1, 98, 92, 1199, 435], [1, 113, 56, 87, 410, 1359], [59, 113, 48, 85, 950, 356], [109, 113, 88, 84, 1699, 1488],
    [199, 113, 72, 80, 450, 1477], [273, 113, 72, 80, 857, 273], [347, 113, 80, 72, 111, 491], [1, 202, 91, 70, 228, 1164],
    [94, 202, 62, 64, 298, 1335], [158, 202, 51, 64, 1111, 329], [211, 202, 58, 62, 1035, 1500], [271, 202, 60, 61, 1075, 1540],
    [333, 202, 61, 61, 1113, 541], [396, 202, 63, 60, 383, 336], [1, 274, 64, 58, 355, 1263], [67, 274, 59, 57, 732, 307],
    [128, 274, 40, 48, 1077, 487], [170, 274, 64, 42, 149, 412], [236, 274, 52, 34, 944, 217], [290, 274, 26, 28, 1027, 381],
    [318, 274, 20, 28, 230, 1277], [340, 274, 19, 28, 1260, 504], [361, 274, 20, 26, 402, 1599], [383, 274, 19, 24, 343, 217],
    [404, 274, 21, 24, 1085, 1434], [427, 274, 24, 22, 471, 1376], [453, 274, 21, 22, 434, 270], [476, 274, 25, 20, 323, 417],
    [1, 334, 16, 20, 473, 319], [19, 334, 14, 20, 217, 426], [35, 334, 21, 19, 1049, 614], [58, 334, 20, 19, 1091, 438],
    [80, 334, 15, 19, 485, 1562], [97, 334, 32, 18, 899, 346], [131, 334, 21, 18, 1457, 1517], [154, 334, 20, 17, 928, 1321],
    [176, 334, 18, 17, 1726, 1398], [196, 334, 13, 17, 699, 240], [211, 334, 27, 16, 1765, 1387], [240, 334, 24, 16, 172, 1222],
    [266, 334, 22, 16, 1014, 1471], [290, 334, 17, 16, 271, 444], [309, 334, 16, 16, 234, 408], [327, 334, 16, 15, 1164, 583],
    [345, 334, 13, 15, 372, 1358], [360, 334, 16, 14, 981, 1482], [378, 334, 12, 14, 511, 1443], [392, 334, 15, 12, 724, 218],
    [409, 334, 15, 12, 942, 1260], [426, 334, 12, 12, 1314, 481],
  ];
  const ESCALA_ARQUIVO = 0.8;

  const palco = document.querySelector('.hero-food');
  if (!palco) return;
  const base = palco.querySelector('.hero-food__img');
  const calmo = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const VERTICE = `
    attribute vec2 aPos;
    attribute vec2 aUv;
    attribute float aAlfa;
    uniform vec4 uCena;
    varying vec2 vUv;
    varying float vAlfa;
    void main() {
      vUv = aUv;
      vAlfa = aAlfa;
      vec2 p = (aPos - uCena.xy) / uCena.zw;
      gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
    }`;

  // uModo: 0 = imagem, 1 = sombra, 2 = vapor
  const FRAGMENTO = `
    precision mediump float;
    uniform sampler2D uImagem;
    uniform int uModo;
    uniform float uTempo;
    varying vec2 vUv;
    varying float vAlfa;
    float sorteio(vec2 p) { return fract(sin(dot(p, vec2(12.71, 31.17))) * 437.585); }
    float ruido(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(sorteio(i), sorteio(i + vec2(1, 0)), f.x),
                 mix(sorteio(i + vec2(0, 1)), sorteio(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      if (uModo == 0) {
        gl_FragColor = texture2D(uImagem, vUv) * vAlfa;
      } else if (uModo == 1) {
        float d = length(vUv * 2.0 - 1.0);
        float a = smoothstep(1.0, 0.0, d) * vAlfa;
        gl_FragColor = vec4(vec3(0.1, 0.2, 0.0) * a, a);
      } else {
        float sobe = 1.0 - vUv.y;
        vec2 p = vec2(vUv.x * 9.0, vUv.y * 2.2 + uTempo * 0.45);
        p.x += (ruido(vec2(vUv.y * 3.0 + uTempo * 0.35, 4.0)) - 0.5) * 4.0 * sobe;
        float n = ruido(p) * 0.65 + ruido(p * 2.1 + 7.0) * 0.35;
        float fio = smoothstep(0.52, 0.8, n);
        float borda = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x)
                    * smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
        float a = fio * borda * vAlfa;
        gl_FragColor = vec4(a);
      }
    }`;

  function carregar(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  function suave(a, b, v) {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  function iniciar(imgBase, imgIngredientes) {
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-food__canvas';
    canvas.setAttribute('aria-hidden', 'true');
    const opcoes = { alpha: true, premultipliedAlpha: true, antialias: true };
    const gl = canvas.getContext('webgl2', opcoes);
    if (!gl) return;

    function shader(tipo, fonte) {
      const s = gl.createShader(tipo);
      gl.shaderSource(s, fonte);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }

    const programa = gl.createProgram();
    gl.attachShader(programa, shader(gl.VERTEX_SHADER, VERTICE));
    gl.attachShader(programa, shader(gl.FRAGMENT_SHADER, FRAGMENTO));
    gl.linkProgram(programa);
    if (!gl.getProgramParameter(programa, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(programa));
    gl.useProgram(programa);

    const uCena = gl.getUniformLocation(programa, 'uCena');
    const uModo = gl.getUniformLocation(programa, 'uModo');
    const uTempo = gl.getUniformLocation(programa, 'uTempo');

    function textura(img) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }
    const texBase = textura(imgBase);
    const texIngredientes = textura(imgIngredientes);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    [['aPos', 2, 0], ['aUv', 2, 8], ['aAlfa', 1, 16]].forEach(([nome, tamanho, inicio]) => {
      const local = gl.getAttribLocation(programa, nome);
      gl.enableVertexAttribArray(local);
      gl.vertexAttribPointer(local, tamanho, gl.FLOAT, false, 20, inicio);
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    let pontos = [];
    function quad(a, b, c, d) {
      pontos.push(...a, ...b, ...c, ...b, ...d, ...c);
    }
    function retangulo(cx, cy, l, a, alfa) {
      const x0 = cx - l / 2, x1 = cx + l / 2, y0 = cy - a / 2, y1 = cy + a / 2;
      quad([x0, y0, 0, 0, alfa], [x1, y0, 1, 0, alfa], [x0, y1, 0, 1, alfa], [x1, y1, 1, 1, alfa]);
    }
    function desenhar(modo, tex) {
      gl.uniform1i(uModo, modo);
      if (tex) gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pontos), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, pontos.length / 5);
      pontos = [];
    }

    // ---------- Ingredientes ----------
    const BOCA = { x: 610, y: 470 }; // de onde eles saltam no crepe
    const ingredientes = INGREDIENTES.map((i, n) => {
      const l = i[2] / ESCALA_ARQUIVO;
      const tamanho = Math.max(i[2], i[3]);
      return {
        u0: i[0] / imgIngredientes.width, v0: i[1] / imgIngredientes.height,
        u1: (i[0] + i[2]) / imgIngredientes.width, v1: (i[1] + i[3]) / imgIngredientes.height,
        l, a: i[3] / ESCALA_ARQUIVO, x: i[4], y: i[5],
        dx: calmo ? 0 : BOCA.x - i[4], dy: calmo ? 0 : BOCA.y - i[5],
        vx: 0, vy: 0, ang: 0, vang: 0,
        fase: n * 2.399, ritmo: 0.7 + ((n * 37) % 10) / 18,
        perto: 0.35 + Math.min(1, tamanho / 100), // maiores parecem mais perto
        espera: 0.25 + ((n * 13) % 20) * 0.022,
        solto: calmo,
      };
    });

    // ---------- Interação ----------
    const mouse = { x: 0, y: 0, ax: 0, ay: 0 };
    let puxao = 0, vPuxao = 0;

    function posicaoNaCena(evento) {
      const r = palco.getBoundingClientRect();
      return {
        x: ((evento.clientX - r.left) / r.width) * CENA_L,
        y: ((evento.clientY - r.top) / r.height) * CENA_A,
      };
    }

    function espalhar(x, y) {
      ingredientes.forEach((p) => {
        const ddx = p.x + p.dx - x, ddy = p.y + p.dy - y;
        const dist = Math.hypot(ddx, ddy) || 1;
        const forca = (AJUSTES.espalhar * p.perto) / (1 + dist / 700);
        p.vx += (ddx / dist) * forca;
        p.vy += (ddy / dist) * forca - 180;
        p.vang += (p.fase % 2 > 1 ? 1 : -1) * 5;
      });
      vPuxao += AJUSTES.esticarToque;
    }

    if (!calmo) {
      palco.addEventListener('click', (evento) => {
        const p = posicaoNaCena(evento);
        espalhar(p.x, p.y);
      });
      const area = document.getElementById('home') || palco;
      area.addEventListener('pointermove', (evento) => {
        if (evento.pointerType === 'touch') return;
        const p = posicaoNaCena(evento);
        mouse.x = Math.max(-1, Math.min(1, p.x / CENA_L - 0.5));
        mouse.y = Math.max(-1, Math.min(1, p.y / CENA_A - 0.5));
      });
      area.addEventListener('pointerleave', () => {
        mouse.x = 0;
        mouse.y = 0;
      });
    }

    // ---------- Tamanho ----------
    function ajustar() {
      const l = palco.clientWidth * (1 + SOBRA * 2);
      const a = palco.clientHeight * (1 + SOBRA * 2);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(l * dpr));
      canvas.height = Math.max(1, Math.round(a * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform4f(uCena, -CENA_L * SOBRA, -CENA_A * SOBRA, CENA_L * (1 + SOBRA * 2), CENA_A * (1 + SOBRA * 2));
    }

    // ---------- Quadro a quadro ----------
    const MALHA = 24;
    const nivel = calmo ? 0.55 : 1;
    let tempo = 0;

    function quadro(dt) {
      tempo += dt;
      const entrada = suave(0, 1.6, tempo) * nivel;

      mouse.ax += (mouse.x - mouse.ax) * Math.min(1, dt * 5);
      mouse.ay += (mouse.y - mouse.ay) * Math.min(1, dt * 5);

      vPuxao += (-90 * puxao - 7 * vPuxao) * dt;
      puxao += vPuxao * dt;

      const abre = (Math.sin(tempo * 0.9) * AJUSTES.esticar) * entrada + puxao;
      const crepe = {
        x: -abre + mouse.ax * 14, y: Math.sin(tempo * 1.15) * AJUSTES.flutuar * entrada + mouse.ay * 10,
        ang: Math.sin(tempo * 0.8 + 0.6) * AJUSTES.girar * entrada - puxao * 0.0006,
      };
      const burger = {
        x: abre + mouse.ax * 26, y: Math.sin(tempo * 1.15 + 2.2) * AJUSTES.flutuar * 1.15 * entrada + mouse.ay * 18,
        ang: Math.sin(tempo * 0.95 + 2.8) * AJUSTES.girar * 1.2 * entrada + puxao * 0.0008,
      };
      // No primeiro instante tudo fica igual à imagem parada, para não dar tranco.
      crepe.ang -= Math.sin(0.6) * AJUSTES.girar * entrada * Math.exp(-tempo);
      burger.ang -= Math.sin(2.8) * AJUSTES.girar * entrada * Math.exp(-tempo);

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uTempo, tempo);

      // Sombras no chão: menores e mais claras quando a comida sobe
      const sobeCrepe = 1 + crepe.y / 160, sobeBurger = 1 + burger.y / 160;
      const surge = suave(0, 1, tempo);
      retangulo(700 + crepe.x, 1765, 440 * sobeCrepe, 80, 0.3 * surge * sobeCrepe);
      retangulo(1385 + burger.x, 1735, 760 * sobeBurger, 130, 0.26 * surge * sobeBurger);
      desenhar(1);

      if (AJUSTES.vapor > 0) {
        retangulo(600 + crepe.x, 190, 900, 640, AJUSTES.vapor * suave(0.4, 2.2, tempo));
        desenhar(2);
      }

      ingredientes.forEach((p) => {
        if (!p.solto) {
          if (tempo < p.espera) return;
          p.solto = true;
          p.vy = -700 - p.perto * 300;
          p.vang = p.fase % 2 > 1 ? 7 : -7;
        }
        p.vx += (-34 * p.dx - 6.5 * p.vx) * dt;
        p.vy += (-34 * p.dy - 6.5 * p.vy) * dt;
        p.dx += p.vx * dt;
        p.dy += p.vy * dt;
        p.vang += (-14 * p.ang - 3.2 * p.vang) * dt;
        p.ang += p.vang * dt;

        const f = tempo * p.ritmo + p.fase;
        const cx = p.x + p.dx + Math.cos(f * 0.8) * 12 * nivel + mouse.ax * 70 * p.perto;
        const cy = p.y + p.dy + Math.sin(f * 1.3) * 20 * nivel + mouse.ay * 50 * p.perto;
        const ang = p.ang + Math.sin(f) * 0.24 * nivel;
        const cresce = calmo ? 1 : suave(0, 0.45, tempo - p.espera);
        const alfa = calmo ? suave(0, 1, tempo) : cresce;
        const c = Math.cos(ang) * cresce, s = Math.sin(ang) * cresce;
        const canto = (sx, sy, u, v) => {
          const lx = (sx * p.l) / 2, ly = (sy * p.a) / 2;
          return [cx + lx * c - ly * s, cy + lx * s + ly * c, u, v, alfa];
        };
        quad(canto(-1, -1, p.u0, p.v0), canto(1, -1, p.u1, p.v0), canto(-1, 1, p.u0, p.v1), canto(1, 1, p.u1, p.v1));
      });
      if (pontos.length) desenhar(0, texIngredientes);

      // Crepe e burger numa malha: o lado esquerdo segue o crepe, o direito segue
      // o burger, e a faixa do meio (o queijo) estica entre os dois.
      const cc = Math.cos(crepe.ang), cs = Math.sin(crepe.ang);
      const bc = Math.cos(burger.ang), bs = Math.sin(burger.ang);
      const malha = [];
      for (let j = 0; j <= MALHA; j += 1) {
        for (let i = 0; i <= MALHA; i += 1) {
          const u = i / MALHA, v = j / MALHA;
          const x = u * CENA_L, y = v * CENA_A;
          const divisa = 995 - (y - 800) * 0.166;
          const w = suave(divisa - 120, divisa + 120, x);
          const x1 = 590 + (x - 590) * cc - (y - 940) * cs + crepe.x;
          const y1 = 940 + (x - 590) * cs + (y - 940) * cc + crepe.y;
          const x2 = 1400 + (x - 1400) * bc - (y - 1000) * bs + burger.x;
          const y2 = 1000 + (x - 1400) * bs + (y - 1000) * bc + burger.y;
          malha.push([x1 + (x2 - x1) * w, y1 + (y2 - y1) * w, u, v, 1]);
        }
      }
      const passo = MALHA + 1;
      for (let j = 0; j < MALHA; j += 1) {
        for (let i = 0; i < MALHA; i += 1) {
          const n = j * passo + i;
          quad(malha[n], malha[n + 1], malha[n + passo], malha[n + passo + 1]);
        }
      }
      desenhar(0, texBase);
    }

    // ---------- Liga e pausa (só anima quando está na tela) ----------
    let visivel = true, pedido = 0, anterior = 0;
    function laco(agora) {
      pedido = 0;
      const dt = anterior ? Math.min(0.034, (agora - anterior) / 1000) : 0.016;
      anterior = agora;
      quadro(dt);
      agendar();
    }
    function agendar() {
      if (visivel && !pedido) pedido = requestAnimationFrame(laco);
    }

    palco.appendChild(canvas);
    ajustar();
    quadro(0);
    palco.classList.add('is-animado');
    if (!calmo) palco.classList.add('is-interativo');

    if ('ResizeObserver' in window) {
      new ResizeObserver(() => {
        ajustar();
        quadro(0);
      }).observe(palco);
    } else {
      window.addEventListener('resize', ajustar);
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entradas) => {
        visivel = entradas[entradas.length - 1].isIntersecting;
        anterior = 0;
        agendar();
      }).observe(palco);
    }
    canvas.addEventListener('webglcontextlost', () => {
      visivel = false;
      canvas.remove();
      palco.classList.remove('is-animado', 'is-interativo');
    });
    agendar();
  }

  Promise.all([carregar(base.currentSrc || base.src), carregar(base.dataset.ingredientes)])
    .then(([a, b]) => iniciar(a, b))
    .catch((erro) => {
      // Sem animação: a imagem parada continua aparecendo normalmente.
      console.warn('Animação do topo indisponível:', erro);
    });
})();
