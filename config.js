// Configuração do Palpite DAE de Jundiaí.
// API_URL: cole aqui a URL do web app do Apps Script (termina em /exec).
export const CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbxgKgP90QipX4TvTlQwN_54NJIgI9tICWLoVBPTSjYp6rM771xgIakHk9GZmv5rCUUjBg/exec",
  // Poses da mascote (WebP com fundo transparente, em assets/mascote/). Cada tela usa uma pose pelo nome.
  POSES: {
    boasvindas: "assets/mascote/boasvindas.webp",     // entrada
    apresentando: "assets/mascote/boasvindas.webp", // como funciona
    pensando: "assets/mascote/pensando.webp",         // durante a pergunta
    joinha: "assets/mascote/joinha.webp",             // acertou
    ops: "assets/mascote/ops.webp",                   // errou
    triste: "assets/mascote/triste.webp",             // tempo esgotado
    festa: "assets/mascote/festa.webp",               // resultado alto
    celular: "assets/mascote/surpresa.webp",           // já jogou / ranking
    dica: "assets/mascote/pensando.webp",                 // reserva
    surpresa: "assets/mascote/surpresa.webp"          // reserva
  },
  MARCA: {
    titulo: "Palpite DAE de Jundiaí",
    selo: "DAE Jundiaí",
    logo: "assets/logo-dae.svg" // logotipo do DAE (versão negativa, branca)
  }
};
