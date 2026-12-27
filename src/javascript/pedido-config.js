// Configuração do pedido online do cardápio (carrinho → WhatsApp).
// Para mudar preços, opções ou quais adicionais aparecem em cada seção,
// edite apenas este arquivo.
window.MAXIMO_PEDIDO = {
  whatsapp: "5561982714522",

  // Categorias de adicionais. O preço vale para cada opção marcada.
  adicionais: {
    blend: {
      nome: "Blend",
      preco: 10,
      descricao: "Blend bovino Maturatta (180g)",
      opcoes: ["Blend bovino Maturatta (180g)"],
    },
    proteina: {
      nome: "Proteína",
      preco: 7,
      opcoes: ["Carne de sol", "Frango", "Bacon", "Calabresa", "Pepperoni", "Peito de peru", "Hambúrguer (56g)"],
    },
    queijo: {
      nome: "Queijo",
      preco: 5,
      opcoes: ["Cheddar", "Cream cheese", "Queijo", "Borda de queijo"],
    },
    molho: {
      nome: "Molho",
      preco: 5,
      opcoes: ["Cebola caramelizada"],
    },
    doce: {
      nome: "Doce",
      preco: 5,
      opcoes: ["Chocolate (creme de avelã)", "Paçoca", "Doce de leite", "Goiabada", "Coco ralado", "Ouro Branco"],
    },
    fruta: {
      nome: "Fruta",
      preco: 5,
      opcoes: ["Banana", "Morango"],
    },
    vegetais: {
      nome: "Vegetais",
      preco: 5,
      opcoes: ["Tomate", "Tomate seco", "Azeitona", "Palmito", "Picles"],
    },
    extras: {
      nome: "Extras",
      preco: 4,
      opcoes: ["Presunto", "Ovo", "Salsicha", "Catupiry"],
    },
  },

  // Quais categorias de adicionais aparecem em cada seção do cardápio (id da <section>).
  adicionaisPorSecao: {
    "crepes-salgados": ["proteina", "queijo", "molho", "vegetais", "extras"],
    "crepes-especiais": ["proteina", "queijo", "molho", "vegetais", "extras"],
    "crepes-vegetarianos": ["queijo", "molho", "vegetais", "extras"],
    "crepes-doces": ["doce", "fruta", "queijo"],
    "hamburgueres-tradicionais": ["blend", "proteina", "queijo", "molho", "vegetais", "extras"],
    "hamburgueres-artesanais": ["blend", "proteina", "queijo", "molho", "vegetais", "extras"],
  },

  avisoAdicionais:
    "Adicionais são cobrados conforme a categoria. Trocas apenas por itens de mesmo valor ou menor.",

  // Bebidas: o cliente escolhe o tamanho e depois a bebida disponível nele.
  bebidas: [
    {
      id: "agua",
      nome: "Água",
      detalhe: "Sem gás • Com gás",
      preco: 4,
      imagem: "images/cardapio/anota/agua-mineral-sem-gas.webp",
      opcoes: [
        { nome: "Água mineral sem gás", imagem: "images/cardapio/anota/agua-mineral-sem-gas.webp" },
        { nome: "Água mineral com gás", imagem: "images/cardapio/anota/agua-mineral-gaseificada.webp" },
      ],
    },
    {
      id: "lata",
      nome: "Lata",
      detalhe: "310ml • 350ml",
      preco: 6,
      imagem: "images/cardapio/anota/guarana-antarctica-350ml.webp",
      opcoes: [
        { nome: "Coca-Cola Original 310ml", imagem: "images/cardapio/anota/coca-cola-original-310-ml.webp" },
        { nome: "Coca-Cola Zero 310ml", imagem: "images/cardapio/anota/coca-cola-zero-acucar-310ml.webp" },
        { nome: "Guaraná Antarctica 350ml", imagem: "images/cardapio/anota/guarana-antarctica-350ml.webp" },
        { nome: "Guaraná Antarctica Zero 350ml", imagem: "images/cardapio/anota/guarana-zero-acucar-antarctica-350ml.webp" },
      ],
    },
    {
      id: "garrafa",
      nome: "Garrafa",
      detalhe: "500ml • 600ml",
      preco: 8,
      imagem: "images/cardapio/anota/coca-cola-original-600ml.webp",
      opcoes: [
        { nome: "Coca-Cola Original 600ml", imagem: "images/cardapio/anota/coca-cola-original-600ml.webp" },
        { nome: "Coca-Cola Zero 600ml", imagem: "images/cardapio/anota/coca-cola-600ml-zero-acucar.webp" },
        { nome: "Guaraná Antarctica 600ml", imagem: "images/cardapio/anota/guarana-antarctica-garrafa-600ml.webp" },
        { nome: "Guaraná Antarctica Zero 600ml", imagem: "images/cardapio/anota/guarana-antarctica-zero-acucar-600ml.webp" },
        { nome: "H2OH Limão 500ml", imagem: "images/cardapio/anota/limao-h2oh-500ml.webp" },
        { nome: "H2OH Limoneto 500ml", imagem: "images/cardapio/anota/limoneto-h2oh-500ml.webp" },
      ],
    },
    {
      id: "litro",
      nome: "Litro",
      detalhe: "2 Litros • 2,5 Litros",
      preco: 14,
      imagem: "images/cardapio/anota/coca-cola-garrafa-2l.webp",
      opcoes: [
        { nome: "Coca-Cola 2L", imagem: "images/cardapio/anota/coca-cola-garrafa-2l.webp" },
        { nome: "Guaraná Antarctica 2L", imagem: "images/cardapio/anota/guarana-antarctica-2-l.webp" },
      ],
    },
    {
      id: "suco-sumo",
      nome: "Suco Sumo",
      detalhe: "1 Litro",
      preco: 20,
      imagem: "",
      opcoes: [],
    },
  ],

  // Opção extra mostrada em todos os tamanhos: o atendente confirma no WhatsApp.
  bebidaPerguntar: "Quero saber quais estão disponíveis",

  // Quadro "Mais pedidos", no começo do cardápio. Escreva o nome igual ao da lista.
  maisPedidos: [
    "Crepe do Papai",
    "Máximo Burger",
    "Morango com Chocolate",
    "Crepe da Mamãe",
    "X-Tudo",
    "Frango com Catupiry",
    "Banana com Chocolate",
    "Bacon Supreme",
    "X-Salada",
  ],

  // Sugestões no carrinho: a de bebida some quando já tem bebida, e a de doce também.
  sugestoes: {
    bebidas: ["Coca-Cola Original 310ml", "Guaraná Antarctica 350ml", "Coca-Cola 2L", "Água mineral sem gás"],
    doces: ["Morango com Chocolate", "Banana com Chocolate"],
  },

  pagamentos: ["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro"],
};
