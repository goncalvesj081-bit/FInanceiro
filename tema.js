// Roda antes da primeira pintura para não piscar no tema errado.
try {
  const tema = localStorage.getItem("financeiro.tema");
  if (tema === "claro" || tema === "escuro") document.documentElement.dataset.tema = tema;
} catch { /* armazenamento bloqueado: segue o tema do aparelho */ }
