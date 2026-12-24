# KDesigner — Studio de Design com IA & Conexão Antigravity

O **KDesigner** é um estúdio de design interativo onde você descreve em linguagem natural a arte ou o card que deseja (por exemplo: *"Ah, eu quero uma arte de futebol para Flamengo x Palmeiras às 21h30"*), e o sistema conectado ao **Antigravity** produz a arte pronta e editável diretamente dentro do aplicativo.

## Recursos Principais

- **Pedir Arte à IA (Prompt Studio):** Peça artes de futebol, cards promocionais, banners tech, flyers de eventos ou cardápios em linguagem natural.
- **Conexão Flexível ao Antigravity & IA:**
  - **Antigravity Real (`antigravity-agent` — padrão):** Aciona uma conversa real do Antigravity via `ConversationService` (`ANTIGRAVITY_LS_ADDRESS` / `ANTIGRAVITY_CSRF_TOKEN`) ou relay do AI Agent Command Center (`ANTIGRAVITY_RELAY_URL`), usando `image-generator` (Nano Banana) para gerar exatamente a arte pedida e entregá-la em `public/generated/<jobId>.png` + `.json`, carregando automaticamente no canvas em tempo real (SSE + polling).
  - **Auto (`auto`):** Usa Google Gemini (`GEMINI_API_KEY`) quando configurado ou o motor criativo nativo instantâneo.
  - **Antigravity Bridge (`antigravity-bridge`):** Fila de jobs em tempo real (`queued` → `processing` → `completed`) com notificações **SSE**, autenticação via Bridge Token (`kd_agy_...`) e worker Python pronto em `integrations/antigravity-worker/worker.py`.
  - **Gemini API Direta (`gemini`):** Geração de Scene Graph JSON estruturado via Gemini.
  - **Studio Local (`local`):** Motor criativo determinístico de resposta imediata sem chaves externas.
- **Editor Visual Interativo no App:**
  - Selecione, arraste e edite textos, fontes, cores, ícones vetoriais, badges, botões CTA, formas e imagens.
  - **Refinar com IA:** Envie instruções como *"Muda para vermelho e preto"* ou *"Troca o título para FINAL DO CAMPEONATO"*.
  - **Histórico de Versões** salvo em SQLite + Undo/Redo no canvas.
  - **Exportação:** Baixe em **PNG HD** ou **SVG vetorial**.

## Requisitos

- **Node.js `>= 22.5.0`** (testado em **v24.21.0** com `node:sqlite` e `node:test` nativos — zero instalação de pacotes externos necessária).
- *(Opcional)* **Python 3.10+** para rodar o worker externo em `integrations/antigravity-worker/worker.py`.

## Como Executar

1. Copie `.env.example` para `.env` (opcional — o servidor já sobe com configuração segura padrão):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Inicie o servidor:
   ```powershell
   node src/server.js
   ```
3. Acesse no navegador:
   `http://127.0.0.1:3010`
4. Clique em **Entrar no Studio (Conta Demo Instantânea)** ou crie sua conta e peça sua primeira arte (ex.: *"Quero uma arte de futebol"*).

## Conectando um Agente Antigravity Externo (Opcional)

1. No topo do KDesigner, clique no botão **Antigravity**.
2. Gere um novo **Bridge Token** (`kd_agy_...`).
3. Em outro terminal, inicie o worker:
   ```powershell
   $env:KDESIGNER_URL = "http://127.0.0.1:3010"
   $env:KDESIGNER_BRIDGE_TOKEN = "kd_agy_SEU_TOKEN"
   python integrations/antigravity-worker/worker.py
   ```
4. No painel esquerdo do KDesigner, escolha **Conexão IA: Antigravity Bridge (Fila)** e peça um card — o worker produzirá e entregará a arte automaticamente dentro do app via SSE!

## Testes Automatizados

```powershell
npm test
```

## Documentação Adicional

- [Arquitetura Técnica](docs/ARCHITECTURE.md)
- [Documentação da API](docs/API.md)
- [Plano de Testes](docs/TEST_PLAN.md)
- [Auditoria de Segurança](docs/SECURITY_AUDIT.md)
- [Revisão Técnica](docs/CODE_REVIEW.md)
