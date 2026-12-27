/* =====================================================================
   CONFIGURAÇÃO DO SUPABASE — Área de Eventos no Goiás
   ---------------------------------------------------------------------
   Preencha as duas variáveis abaixo com os dados do SEU projeto Supabase:

     1. Acesse  https://supabase.com  e crie um projeto (grátis).
     2. No painel: Project Settings > API Keys
        - "Project URL"        -> cole em SUPABASE_URL
        - "Publishable key"    -> cole em SUPABASE_ANON_KEY
        A chave "secret" nunca pode vir para este arquivo.
     3. Rode os arquivos  supabase-schema.sql  e  supabase-feedback.sql  no
        SQL Editor do Supabase.
     4. Crie o usuário admin em  Authentication > Users > Add user  e ponha
        ele na lista da equipe (comando no topo do supabase-schema.sql).

   ENQUANTO os campos estiverem com "COLE_AQUI...", o site funciona em
   MODO DEMONSTRAÇÃO: os dados ficam salvos só no seu navegador
   (localStorage), para você ver tudo funcionando antes de ligar o banco.
   ===================================================================== */

window.MAXIMO_SUPABASE = {
  SUPABASE_URL: "https://rowvnuadituyjcfgmqbb.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_gkql2sypOS2PbVuBZzWTIA_9RlhavuV",
  // true = nota e avaliações do Google ao vivo; false = as fixas do index.html
  // (como funciona: GOOGLE-AVALIACOES-SETUP.md).
  AVALIACOES_GOOGLE: true,
};
