# ReelFlow — Plano Técnico e Orçamento

> Documento de decisão. Objetivo: mostrar, com números, o que é preciso para o
> ReelFlow fazer de verdade as funções do produto de referência (Velyra Pro Suite),
> em que ordem construir e quanto custa por mês cada parte.
> Escrito em **05/11/2026**. Valores em reais são estimativas de mercado nesta data
> (dólar considerado ~R$ 5,50); planos de nuvem mudam, então trate como faixa, não preço fechado.

---

## 1. Resumo em uma página (leia isto primeiro)

- Construir **tudo** que o Velyra faz é um projeto de **SaaS completo**: não é um site,
  é um sistema com login, banco de dados, armazenamento de vídeo na nuvem, um "motor"
  que processa vídeo, integração aprovada com a Meta e cobrança recorrente.
- Realisticamente, um **MVP funcional** (o essencial que já entrega valor e pode cobrar)
  leva **~2 a 4 meses** de trabalho focado, **mais** o tempo de aprovação da Meta
  (que não depende da gente e pode levar semanas).
- Custo de infraestrutura no começo (pouco uso): **~R$ 150 a R$ 400/mês**. Esse número
  **cresce com o uso**, porque vídeo é caro de guardar e de processar. Além disso, o
  gateway de pagamento fica com ~5% de cada venda.
- A função "**baixar Reels em lote**" é a mais arriscada: **não existe API oficial** do
  Instagram para baixar vídeos. Fazer isso vai contra os termos do Instagram e é um
  risco jurídico real. **Recomendo deixar de fora do lançamento** (ver seção 6).
- **Recomendação:** cortar o escopo do v1 para o que é legítimo e vendável —
  **enviar seus vídeos → editar em lote → agendar e publicar no Instagram → cobrar** —
  e deixar downloader, TikTok e analytics para depois.

---

## 2. Arquitetura recomendada

Escolhi ferramentas que um fundador solo consegue manter e que têm plano gratuito
para começar.

| Camada | Ferramenta recomendada | Por quê |
|---|---|---|
| Site + painel (a cara do app) | **Next.js** hospedado na **Vercel** | É a evolução natural do que já temos (HTML/React); deploy fácil. |
| Login, banco de dados, arquivos | **Supabase** (Postgres + Auth + Storage) | Faz 3 coisas num lugar só, tem plano grátis, é simples. |
| Guardar os vídeos | **Cloudflare R2** | Armazenamento barato e **sem taxa de download** (egress), que é onde Supabase/AWS doem. |
| Motor que edita vídeo (ffmpeg) | **Worker em container** (Railway, Render ou Fly.io) | Edição de vídeo é pesada; precisa de uma máquina rodando ffmpeg fora da Vercel. |
| Fila de tarefas | **Supabase (tabela) ou Upstash Redis** | Organiza os "trabalhos" (editar, agendar, publicar) em ordem. |
| Pagamento (Pix + cartão) | **Mercado Pago** | Nativo do Brasil, Pix recorrente, cartão. (Stripe não faz Pix recorrente fácil no BR.) |
| Publicar no Instagram | **Instagram Graph API** (app na **Meta**) | Caminho oficial e seguro. Exige conta Profissional do usuário + aprovação da Meta. |

**Como as peças conversam:** o usuário entra no painel (Next.js/Vercel) → envia vídeos
que vão para o R2 e aparecem na Biblioteca (Supabase) → pede edição em lote → o pedido
entra na fila → o Worker pega, roda o ffmpeg, salva o vídeo pronto → o usuário agenda →
na hora marcada, o sistema publica via API da Meta.

---

## 3. As etapas, em ordem (o que construir e quanto demora)

Tempo assumindo que **eu faço a programação** e você acompanha/decide. São faixas, não promessas.

**Fase 0 — Fundação** · *~1 a 2 semanas*
Projeto Next.js, deploy na Vercel, login/cadastro (Supabase Auth), estrutura do banco.
Resultado: dá para criar conta e entrar num painel vazio de verdade.

**Fase 1 — Biblioteca + Envio de vídeos** · *~1 a 2 semanas*
Enviar vídeos do computador/celular, guardar no R2, listar na Biblioteca com status.
Resultado: o usuário já tem a "nuvem de vídeos" dele.

**Fase 2 — Editor em lote** · *~3 a 5 semanas* (a parte mais difícil)
Worker com ffmpeg aplicando template (logo, texto, música) em vários vídeos de uma vez.
Resultado: a função que mais dá trabalho técnico — e a que mais diferencia o produto.

**Fase 3 — Instagram: conexão + agenda + publicação** · *~3 a 4 semanas de código + espera da Meta*
Criar o app na Meta, conectar a conta do usuário (OAuth oficial), fila de agendamento,
publicação automática pela Graph API.
⚠️ **Começar a papelada da Meta o quanto antes** — a aprovação roda em paralelo e demora.

**Fase 4 — Pagamento e planos** · *~2 semanas*
Assinatura no Mercado Pago (Pix/cartão), aplicar os limites de cada plano, trial de 3 dias.
Resultado: o produto passa a **gerar receita**.

**Fase 5 — Extras (depois do MVP)**
Analytics dos posts · TikTok · multi-perfis/Agency · (eventual) downloader com análise jurídica.

**Soma do MVP (Fases 0 a 4): ~10 a 15 semanas de desenvolvimento** + tempo de aprovação da Meta.

---

## 4. Orçamento mensal (custo de manter no ar)

### Começo (poucos usuários / validação)
| Item | Custo/mês (estimado) |
|---|---|
| Vercel | R$ 0 (plano grátis no início) |
| Supabase | R$ 0 (plano grátis no início) |
| Cloudflare R2 (armazenamento) | ~R$ 10 a R$ 50 (depende de quantos GB de vídeo) |
| Worker de vídeo (Railway/Render) | ~R$ 30 a R$ 120 |
| Domínio | ~R$ 40/ano (≈ R$ 3,50/mês) |
| **Total inicial** | **≈ R$ 150 a R$ 400/mês** |

### Crescendo (usuários pagantes ativos)
Conforme entra gente de verdade, sobem os custos de **processar vídeo** (CPU do worker),
**guardar vídeo** (GB no R2) e os planos pagos de Vercel (~R$ 110) e Supabase (~R$ 140).
Faixa realista com movimento: **R$ 500 a R$ 2.000+/mês** — e aumenta com o volume de vídeos.
**Vídeo é o grande vilão de custo**: cada usuário guardando 15–100 GB e processando dezenas
de vídeos por dia pesa. Por isso os planos do Velyra têm limites de GB e de vídeos/mês — é
assim que se controla o custo.

### Taxas por venda (não é mensalidade, sai de cada pagamento)
- **Mercado Pago:** ~4,99% no cartão; Pix mais barato (~0,99%). Numa venda de R$ 97, ficam ~R$ 1 a R$ 5 com o gateway.

### Custos que não são em dinheiro
- **Meta/TikTok:** aprovação é "grátis", mas custa **tempo** e exige **verificação de empresa** (documentos).
- **Seu tempo** acompanhando, testando e dando suporte.

---

## 5. Onde dá pra economizar / acelerar

- **Cortar o escopo do v1** (recomendado): sem downloader, sem TikTok, sem analytics.
  Foca em enviar → editar → agendar/publicar no Instagram → cobrar. Menos tempo, menos custo, menos risco.
- **Edição no navegador** (ffmpeg.wasm) em vez de servidor: elimina o custo do worker,
  mas é mais lento e ruim para lote grande. Serve para um começo enxuto.
- **Começar sem a edição em lote**: um v0 que só envia, agenda e publica já é um produto
  usável e bem mais rápido de entregar. A edição entra na versão seguinte.

---

## 6. Riscos e pontos de atenção (ler com carinho)

1. **Downloader de Reels = risco jurídico.** Não há API oficial de download do Instagram.
   Raspar conteúdo viola os termos e pode gerar bloqueio/processo, ainda mais republicando
   vídeo de terceiros (direito autoral). **Recomendo não construir no lançamento.** Se um dia
   for construir, posicionar 100% para **conteúdo próprio ou autorizado** e passar por um advogado.
2. **Dependência da Meta.** A publicação depende de aprovação da Meta e de o usuário ter conta
   Profissional. Se a Meta negar ou mudar regras, a função principal é afetada. Começar cedo.
3. **Custo cresce com o uso.** Diferente de um site, cada usuário ativo custa dinheiro
   (storage + processamento). O preço dos planos tem que cobrir isso — fazer a conta antes.
4. **Disco local cheio.** Para programar/testar aqui, seu PC precisa de espaço (vários GB).
   Hoje tem ~0,94 GB. Opções: liberar espaço (CapCut ~8,7 GB, cache do Chrome ~4 GB) **ou**
   desenvolver 100% na nuvem.
5. **Suporte e manutenção.** Produto que cobra precisa de alguém respondendo cliente e
   consertando bug. É um compromisso contínuo, não um "entrega e acabou".

---

## 7. Recomendação final e próximo passo

**Escopo sugerido do MVP (o que eu construiria primeiro):**
1. Conta e login (Fase 0)
2. Biblioteca + envio de vídeos próprios (Fase 1)
3. Agendar e publicar no Instagram pela API oficial (Fase 3)
4. Pagamento com Pix/cartão (Fase 4)
5. **Editor em lote vem logo depois** (Fase 2) — é o maior diferencial, mas o mais pesado.

Isso entrega um produto **real, legítimo e cobrável** no menor tempo e custo, deixando as
partes caras/arriscadas (edição pesada, downloader, TikTok) para quando já houver gente pagando.

**Próximo passo que eu sugiro:** antes de escrever a primeira linha do app, (a) liberar disco
ou decidir ir pra nuvem, e (b) começar a abertura do app na Meta. Quando você quiser, a gente
arranca pela Fase 0.
