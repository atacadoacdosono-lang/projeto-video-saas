# Notas — o que o produto faz e o que construir

## Funcionalidades observadas (base para o nosso produto original)

A partir do estudo da página de apresentação de um produto do mercado, o conjunto
de funções é:

1. **Encontrar / baixar vídeos** (Instagram/TikTok), em lote, com métricas de
   desempenho mostradas antes do download (um "radar" do que performa).
2. **Biblioteca** na nuvem: originais centralizados, cada vídeo com o status da
   etapa em que está (do download à publicação).
3. **Editor em lote**: aplicar o mesmo template/logo/legenda/música em vários
   vídeos de uma vez; também importar vídeos do computador.
4. **Agendamento**: distribuir vídeos pela semana e publicar no Instagram pela
   **API oficial da Meta**.
5. **Contas/planos**: trial + planos mensais, Pix com desconto, garantia de 7 dias,
   workspaces isolados por conta.

## Roteiro sugerido

- [x] **Vitrine** feita (index.html)
- [x] **Marca** definida: ReelFlow
- [x] **Painel (maquete funcional)** feito (painel.html): navegação + fluxo importar→momentos→cortes→legendas→agenda, dados de exemplo
- [x] **Motor v0.2** (server.js): importar arquivo/link direto + cortes em lote (por duração ou trechos, 9:16/1:1) com ffmpeg, fila e biblioteca
- [ ] Próximas etapas do motor: IA de momentos, legendas automáticas, editor em lote, publicação
- [ ] Cadastro de interessados (capturar e-mail) — validar demanda antes de construir.
- [ ] Pagamento/assinatura (ex.: Mercado Pago, Stripe) ligado aos botões.
- [ ] Painel logado (a parte grande): escolher a tecnologia (provável Next.js).
- [ ] Integração oficial Meta/Instagram (exige app na Meta + aprovação, como no
      projeto do agente de vendas).

## Pontos de atenção legais

- Baixar e republicar conteúdo de terceiros esbarra nos termos das plataformas e
  em direito autoral. Posicionar a ferramenta para **conteúdo próprio ou autorizado**.
- A publicação via API oficial da Meta é o caminho correto (não automação não oficial).
