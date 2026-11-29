// Gerador de QR Code (modo byte, correcao M, versoes 1 a 15). Sem bibliotecas
// de terceiros: a pagina de pagamento nao carrega codigo de fora.
(function () {
  const EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24];
  const BL = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10];
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; };
  function divisor(grau) {
    const r = new Array(grau).fill(0); r[grau - 1] = 1; let raiz = 1;
    for (let i = 0; i < grau; i++) {
      for (let j = 0; j < grau; j++) { r[j] = mul(r[j], raiz); if (j + 1 < grau) r[j] ^= r[j + 1]; }
      raiz = mul(raiz, 2);
    }
    return r;
  }
  function resto(dados, div) {
    const r = div.map(() => 0);
    for (const b of dados) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }
    return r;
  }
  function brutos(v) {
    let r = (16 * v + 128) * v + 64;
    if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; if (v >= 7) r -= 36; }
    return Math.floor(r / 8);
  }
  window.gerarQR = function (texto) {
    const bytes = Array.from(new TextEncoder().encode(texto));
    let v = 1;
    for (; v <= 15; v++) {
      const cap = (brutos(v) - EC[v - 1] * BL[v - 1]) * 8;
      if (4 + (v < 10 ? 8 : 16) + bytes.length * 8 <= cap) break;
    }
    if (v > 15) throw new Error('texto grande demais');
    const total = brutos(v), nb = BL[v - 1], ne = EC[v - 1], nd = total - ne * nb;
    const bits = [];
    const poe = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
    poe(4, 4); poe(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => poe(b, 8));
    poe(0, Math.min(4, nd * 8 - bits.length));
    poe(0, (8 - bits.length % 8) % 8);
    for (let p = 0xEC; bits.length < nd * 8; p ^= 0xEC ^ 0x11) poe(p, 8);
    const dados = [];
    for (let i = 0; i < bits.length; i += 8) dados.push(parseInt(bits.slice(i, i + 8).join(''), 2));

    const curtos = nb - total % nb, tamCurto = Math.floor(total / nb), div = divisor(ne), blocos = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const d = dados.slice(k, k + tamCurto - ne + (i < curtos ? 0 : 1)); k += d.length;
      const e = resto(d, div);
      if (i < curtos) d.push(0);
      blocos.push(d.concat(e));
    }
    const fluxo = [];
    for (let i = 0; i < blocos[0].length; i++) blocos.forEach((b, j) => { if (i !== tamCurto - ne || j >= curtos) fluxo.push(b[i]); });

    const n = v * 4 + 17;
    const m = Array.from({ length: n }, () => new Array(n).fill(false));
    const fixo = Array.from({ length: n }, () => new Array(n).fill(false));
    const marca = (x, y, escuro) => { m[y][x] = !!escuro; fixo[y][x] = true; };
    for (let i = 0; i < n; i++) { marca(6, i, i % 2 === 0); marca(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
        if (x >= 0 && x < n && y >= 0 && y < n) marca(x, y, d !== 2 && d !== 4);
      }
    }
    const pos = [];
    if (v > 1) {
      const na = Math.floor(v / 7) + 2, passo = Math.ceil((v * 4 + 4) / (na * 2 - 2)) * 2;
      pos.push(6);
      for (let p = n - 7; pos.length < na; p -= passo) pos.splice(1, 0, p);
      pos.forEach((x, i) => pos.forEach((y, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === na - 1) || (i === na - 1 && j === 0)) return;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) marca(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }));
    }
    function formato(mascara) {
      const d = (0 << 3) | mascara; // 0 = correcao M
      let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const f = ((d << 10) | r) ^ 0x5412, bit = (i) => (f >>> i) & 1;
      for (let i = 0; i <= 5; i++) marca(8, i, bit(i));
      marca(8, 7, bit(6)); marca(8, 8, bit(7)); marca(7, 8, bit(8));
      for (let i = 9; i < 15; i++) marca(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) marca(n - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) marca(8, n - 15 + i, bit(i));
      marca(8, n - 8, true);
    }
    formato(0);
    if (v >= 7) {
      let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1F25);
      const f = (v << 12) | r;
      for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = Math.floor(i / 3), c = (f >>> i) & 1; marca(a, b, c); marca(b, a, c); }
    }
    let i = 0;
    for (let direita = n - 1; direita >= 1; direita -= 2) {
      if (direita === 6) direita = 5;
      for (let vert = 0; vert < n; vert++) for (let j = 0; j < 2; j++) {
        const x = direita - j, y = ((direita + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!fixo[y][x] && i < fluxo.length * 8) { m[y][x] = ((fluxo[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
      }
    }
    // Mascara 0 (tabuleiro): valida pela norma e suficiente para leitura na tela.
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixo[y][x] && (x + y) % 2 === 0) m[y][x] = !m[y][x];
    return m;
  };
})();
