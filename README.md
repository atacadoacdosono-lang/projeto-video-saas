# Projeto Vídeo SaaS (ReelFlow)

Ferramenta de assinatura para **baixar, editar em lote e agendar vídeos** para o
Instagram, pelo navegador. Produto **original**, inspirado na ideia de ferramentas
parecidas do mercado — código e visual escritos do zero.

## Estado atual (v0.2)

- `index.html`: página de apresentação e vendas (a "vitrine").
- `painel.html`: painel. **Importar** e **Cortes** já funcionam de verdade quando
  abertos pelo servidor; Editor em lote, Legendas e Agenda ainda são demonstração.
- `server.js`: o motor. Recebe vídeos (arquivo ou link direto .mp4), guarda na
  biblioteca e gera cortes em lote com ffmpeg:
  - **Dividir em partes**: corta o vídeo inteiro em pedaços de N segundos.
  - **Escolher trechos**: você marca início e fim no player (ou digita `0:12`).
  - Formatos: vertical 9:16 (preenche ou com faixas), quadrado 1:1 ou original.
  - Os cortes entram numa fila (um por vez, para não pesar a VPS) e ficam na
    Biblioteca para assistir e baixar.

Tudo fica salvo na pasta `dados/` (vídeos, cortes, miniaturas e `db.json`).

## Instalar na VPS (Ubuntu)

```bash
git clone https://github.com/atacadoacdosono-lang/projeto-video-saas.git
cd projeto-video-saas
bash instalar-vps.sh
```

O script instala ffmpeg, Node e pm2, pede uma senha para o painel e mostra o
endereço (`http://IP-DA-VPS:3000/painel`). Se a sua hospedagem tiver firewall no
painel dela (Hostinger, por exemplo), libere a porta **3000**.

Para atualizar depois: `git pull && npm install && pm2 restart reelflow`

## Rodar no computador (teste)

Precisa de [Node.js](https://nodejs.org) e ffmpeg instalados.

```bash
npm install
npm start          # abre em http://localhost:3000/painel
```

Variáveis opcionais: `APP_SENHA` (protege com senha), `PORTA` (padrão 3000),
`PASTA_DADOS` (onde salvar), `LIMITE_MB` (tamanho máximo por vídeo, padrão 500).

## O que ainda falta (ver `NOTAS.md`)

1. IA de "melhores momentos" (sugerir os trechos automaticamente).
2. Legendas automáticas (transcrição + legenda queimada no vídeo).
3. Editor em lote real (logo, template, música).
4. Agendamento + publicação pela API oficial da Meta.
5. Contas de clientes e pagamento.

## Avisos importantes

- Usar só com conteúdo próprio ou autorizado. Respeitar direitos autorais e as
  regras do Instagram/TikTok/Meta.
- Produto não afiliado ao Instagram, TikTok ou Meta.
