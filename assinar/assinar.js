(function () {
  'use strict';
  const SERVIDOR = 'https://fortaleza-licencas.fortalezadigitalsecurity.workers.dev';
  const MAX = 850000; // tamanho maximo do texto do comprovante
  const $ = (id) => document.getElementById(id);
  const dados = new URLSearchParams(location.hash.slice(1));
  const base = { app_id: dados.get('app') || '', aparelho: dados.get('aparelho') || '' };
  const reais = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  let opcoes = [];
  // Os meses ficam no endereco: se a pagina recarregar depois de ir ao banco,
  // a escolha continua a mesma.
  let meses = Math.floor(Number(dados.get('meses'))) || 1;

  async function chamar(rota, corpo) {
    const r = await fetch(SERVIDOR + rota, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
    return r.json();
  }

  function desenharQR(texto) {
    const m = window.gerarQR(texto), borda = 4, escala = 6, tela = $('qr');
    tela.width = tela.height = (m.length + borda * 2) * escala;
    const g = tela.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, tela.width, tela.height);
    g.fillStyle = '#000';
    m.forEach((linha, y) => linha.forEach((escuro, x) => { if (escuro) g.fillRect((x + borda) * escala, (y + borda) * escala, escala, escala); }));
  }

  function mostrar() {
    const o = opcoes[meses - 1];
    dados.set('meses', String(meses));
    history.replaceState(null, '', '#' + dados.toString());
    $('meses').textContent = meses === 1 ? '1 mês' : meses + ' meses';
    $('total').textContent = reais(o.valor);
    $('copia').value = o.pix;
    desenharQR(o.pix);
    $('menos').disabled = meses <= 1;
    $('mais').disabled = meses >= opcoes.length;
  }

  // Diminui a foto no proprio celular antes de enviar.
  async function prepararFoto(arquivo) {
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      let lado = 1600, qualidade = 0.85;
      for (let i = 0; i < 8; i++) {
        const f = Math.min(1, lado / Math.max(img.width, img.height));
        const tela = document.createElement('canvas');
        tela.width = Math.max(1, Math.round(img.width * f));
        tela.height = Math.max(1, Math.round(img.height * f));
        const g = tela.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, tela.width, tela.height);
        g.drawImage(img, 0, 0, tela.width, tela.height);
        const base64 = tela.toDataURL('image/jpeg', qualidade).split(',')[1];
        if (base64.length <= MAX) return base64;
        lado = Math.round(lado * 0.8); qualidade -= 0.05;
      }
      throw new Error('grande');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function enviar() {
    const aviso = $('resultado'), arquivo = $('arquivo').files[0];
    const nome = $('nome').value.trim(), whatsapp = $('whatsapp').value.trim();
    if (nome.length < 2) { aviso.textContent = 'Escreva o seu nome.'; return; }
    if (whatsapp.replace(/\D/g, '').length < 10) { aviso.textContent = 'Escreva o WhatsApp com DDD.'; return; }
    if (!arquivo) { aviso.textContent = 'Anexe a foto ou o print do comprovante.'; return; }
    $('enviar').disabled = true;
    aviso.textContent = 'Enviando...';
    try {
      let foto;
      try { foto = await prepararFoto(arquivo); } catch (e) { aviso.textContent = 'Não consegui abrir essa imagem. Tente um print do comprovante.'; $('enviar').disabled = false; return; }
      const r = await chamar('/v2/assinar', { ...base, nome, whatsapp, meses, comprovante: { dados: foto } });
      if (!r.ok) { aviso.textContent = r.motivo || 'Não deu certo. Tente de novo.'; $('enviar').disabled = false; return; }
      aviso.textContent = 'Pedido enviado! Assim que o pagamento for conferido, o app libera. Abra o aplicativo e toque em "Já paguei — conferir agora".';
    } catch (e) {
      aviso.textContent = 'Sem internet ou o servidor não respondeu. Tente de novo.';
      $('enviar').disabled = false;
    }
  }

  async function iniciar() {
    if (!base.app_id || !base.aparelho) { $('aviso').textContent = 'Abra esta página pelo botão "Assinar" dentro do aplicativo.'; return; }
    let r;
    try { r = await chamar('/v2/assinatura', base); } catch (e) { $('aviso').textContent = 'Não consegui falar com o servidor. Confira a internet e recarregue.'; return; }
    const zap = String((r.contato && r.contato.whatsapp) || '').replace(/\D/g, '');
    if (zap) { $('suporte').href = 'https://wa.me/' + zap; $('suporte').hidden = false; }
    if (!r.ok) { $('aviso').textContent = r.motivo || 'Assinatura indisponível.'; return; }
    $('titulo').textContent = 'Assinatura — ' + r.app.nome;
    if (r.licenca.bloqueada) { $('aviso').textContent = 'A licença deste aparelho está bloqueada. Fale com o suporte.'; return; }
    if (r.licenca.vitalicia) { $('aviso').textContent = 'Este aparelho já tem licença vitalícia. Não precisa pagar.'; return; }
    const partes = [];
    if (r.licenca.ativa) partes.push('Sua licença vale até ' + new Date(r.licenca.vence).toLocaleDateString('pt-BR') + '. Os meses novos somam a esse prazo.');
    if (r.pedido && r.pedido.status === 'pendente' && r.pedido.meses) partes.push('Já existe um pedido de ' + r.pedido.meses + ' mês(es) esperando conferência. Enviar de novo substitui o anterior.');
    $('situacao').textContent = partes.join(' ');
    opcoes = r.opcoes;
    meses = Math.min(opcoes.length, Math.max(1, meses));
    $('recebedor').textContent = r.recebedor;
    $('aviso').hidden = true;
    $('conteudo').hidden = false;
    mostrar();
  }

  // Trocar os meses muda o valor: o comprovante tem que ser do valor mostrado.
  $('menos').addEventListener('click', () => { if (meses > 1) { meses--; mostrar(); } });
  $('mais').addEventListener('click', () => { if (meses < opcoes.length) { meses++; mostrar(); } });
  $('copiar').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('copia').value); } catch (e) { $('copia').select(); document.execCommand('copy'); }
    $('copiar').textContent = 'Copiado!';
    setTimeout(() => { $('copiar').textContent = 'Copiar código Pix'; }, 2000);
  });
  $('enviar').addEventListener('click', enviar);
  iniciar();
})();
