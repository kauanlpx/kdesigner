# KDesigner — Arquitetura Técnica

**Versão:** 1.0.0  
**Arquiteta responsável:** Maria (Arquiteta de Software — Design Técnico)  
**Trace ID:** `8a410537-8aab-4f00-aeff-2dec188fd213`

## 1. Visão Geral do Sistema

O **KDesigner** é um estúdio de design assistido por IA conectado ao ecossistema **Antigravity**. O usuário descreve em linguagem natural o que deseja criar (por exemplo, *"Quero uma arte de futebol para dia de jogo"* ou *"Crie um card promocional"*), escolhe o formato e o modo de geração, e o sistema produz um **Scene Graph vetorial/composicional editável**, renderizando a arte final diretamente no aplicativo com suporte a edição de camadas, versionamento, refinamento iterativo por prompt e exportação em **PNG (HD)** e **SVG**.

## 2. Diagrama de Arquitetura

```mermaid
flowchart LR
    UI["Frontend Studio (HTML5 Canvas + Inspector + SSE)"] -->|"REST API / JSON"| API["Backend HTTP Server (Node.js 24 ESM)"]
    UI <-->|"Server-Sent Events (/api/events)"| SSE["Realtime Event Bus"]
    API --> AUTH["Auth & RBAC Middleware"]
    API --> DESIGN["Design & Versioning Service"]
    API --> ORCH["AI Orchestrator"]
    ORCH -->|"Modo: Local / Fallback"| LOCAL["Creative Engine (Procedural Art Director)"]
    ORCH -->|"Modo: Gemini"| GEMINI["Google Gemini Provider"]
    ORCH -->|"Modo: Antigravity Bridge"| QUEUE["Job Queue (design_jobs)"]
    QUEUE -->|"Webhook / Polling API"| AGY["Antigravity Agent / Worker SDK"]
    AGY -->|"POST /api/bridge/jobs/:id/deliver"| BRIDGE["Bridge Delivery & Sanitizer"]
    BRIDGE --> DESIGN
    BRIDGE --> SSE
    DESIGN --> DB[("SQLite (node:sqlite WAL)")]
    AUTH --> DB
    QUEUE --> DB
```

## 3. Fluxo de Produção de Arte Conectado ao Antigravity

1. **Solicitação no App:** O usuário envia `POST /api/designs/generate` com `prompt`, `format` (`card_square`, `post_portrait`, `story_vertical`, `banner_wide`), `style` e `engineMode` (`auto`, `antigravity-bridge`, `gemini`, `local`).
2. **Registro e Job Tracking:** Um registro `designs` e um `design_jobs` são criados atomicamente no SQLite.
3. **Resolução pelo Provedor:**
   - **`auto`:** Tenta `gemini` (se `GEMINI_API_KEY` estiver configurada) ou `antigravity-bridge` (se `ANTIGRAVITY_BRIDGE_WEBHOOK_URL` estiver configurada); caso contrário, usa o `Creative Engine` nativo para entrega instantânea.
   - **`antigravity-bridge`:** Enfileira o job (`queued`), dispara webhook assíncrono opcional (assinado com HMAC-SHA256) e aguarda o agente Antigravity consumir `GET /api/bridge/jobs/pending`, assumir com `POST /api/bridge/jobs/:id/claim` e entregar a arte final em `POST /api/bridge/jobs/:id/deliver`. Assim que entregue, o backend valida/sanitiza o Scene Graph, cria a `design_version`, atualiza o `design` e notifica o cliente via SSE (`job.completed`).
   - **`gemini`:** Chama a API Gemini solicitando um Scene Graph JSON estritamente tipado, valida e sanitiza todos os elementos.
   - **`local`:** Executa o motor criativo determinístico/temático (ex.: Futebol/Matchday, Card Promo, Tech Launch, Evento, Gastronomia) gerando camadas ricas e editáveis.
4. **Entrega e Edição no App:** O frontend recebe a versão concluída, renderiza imediatamente no Artboard Canvas e permite editar textos, cores, posições, camadas, refinar com novo prompt (`POST /api/designs/:id/refine`) e exportar PNG/SVG.

## 4. Contrato do Scene Graph (`scene_json`)

Cada arte gerada segue um contrato estruturado e sanitizado:

```json
{
  "schemaVersion": 1,
  "width": 1080,
  "height": 1080,
  "theme": {
    "category": "football",
    "style": "sport_epic",
    "palette": {
      "primary": "#16a34a",
      "secondary": "#facc15",
      "backgroundStart": "#051910",
      "backgroundEnd": "#0a2e1a",
      "textPrimary": "#ffffff",
      "textMuted": "#cbd5e1"
    }
  },
  "background": {
    "type": "gradient_mesh",
    "colors": ["#051910", "#0b3b21", "#040d08"],
    "angle": 145,
    "pattern": "pitch_lines",
    "glowColor": "#22c55e",
    "glowOpacity": 0.35
  },
  "layers": [
    {
      "id": "layer-emblem-1",
      "type": "vector",
      "name": "Escudo / Bola",
      "vectorKey": "football_crest",
      "x": 540,
      "y": 320,
      "width": 260,
      "height": 260,
      "color": "#facc15",
      "accentColor": "#16a34a",
      "opacity": 0.95,
      "visible": true,
      "locked": false
    }
  ]
}
```

Tipos de camadas suportados:
- `shape`: retângulos, círculos, pílulas, faixas diagonais e cards translúcidos (`rect`, `circle`, `stripe`).
- `vector`: ícones e ilustrações vetoriais seguras (`football_crest`, `soccer_ball`, `stadium_lights`, `trophy`, `lightning`, `sparkles`, `tech_grid`, `ticket_star`, `flame`, `crown`).
- `badge`: etiqueta superior/inferior com preenchimento e borda.
- `text`: títulos, subtítulos, placares, datas e rodapés com suporte a fonte, peso, alinhamento, cor e sombra.
- `cta`: botão/chamada de ação estilizada.
- `image`: imagem segura (`https://` ou `data:image/png|jpeg|webp` validada, sem SVG ativo em `<img>` não sanitizado).

## 5. Estrutura de Diretórios

```text
kdesigner/
├── docs/                      # Documentação de arquitetura, testes, segurança e API
├── integrations/
│   └── antigravity-worker/    # Worker Python para conectar agentes Antigravity à fila
├── public/                    # Frontend SPA modular (HTML5 Canvas, CSS, ES Modules)
│   ├── css/styles.css
│   ├── js/
│   │   ├── api.js
│   │   ├── canvasRenderer.js
│   │   ├── modals.js
│   │   └── studio.js
│   └── index.html
├── src/
│   ├── config.js              # Configuração e validação de variáveis de ambiente
│   ├── app.js                 # Roteador HTTP, middlewares e composição de rotas
│   ├── server.js              # Entrypoint HTTP + graceful shutdown
│   ├── db/
│   │   ├── connection.js      # Conexão SQLite (WAL, FKs, busy_timeout)
│   │   ├── migrator.js        # Executor idempotente de migrations
│   │   ├── cli.js             # CLI de banco (migrate/seed)
│   │   └── migrations/        # Scripts SQL versionados
│   ├── middleware/
│   │   ├── auth.js            # Sessões HMAC + autenticação Bridge Token
│   │   ├── rateLimit.js       # Rate limiting por IP/rota
│   │   └── security.js        # Headers de segurança e CORS restritivo
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── bridgeRoutes.js
│   │   ├── designRoutes.js
│   │   └── healthRoutes.js
│   ├── services/
│   │   ├── antigravityBridge.js
│   │   ├── authService.js
│   │   ├── creativeEngine.js
│   │   ├── designService.js
│   │   ├── eventBus.js
│   │   ├── geminiProvider.js
│   │   ├── sceneValidator.js
│   │   └── svgRenderer.js
│   └── utils/
│       ├── crypto.js
│       ├── errors.js
│       └── http.js
└── tests/
    ├── unit/
    ├── integration/
    └── security/
```

## 6. Decisões Arquiteturais e Fronteiras de Segurança

- **Zero dependências externas no runtime principal:** Uso nativo de `node:http`, `node:sqlite`, `node:crypto` e `fetch` do Node.js 24, eliminando superfície de ataque de cadeia de suprimentos e garantindo inicialização determinística.
- **Isolamento de Tenant / Usuário:** Toda leitura, edição, refinamento, exportação e criação de token verifica `user_id` contra o usuário autenticado.
- **Bridge Token com Hash SHA-256:** Tokens do Antigravity Bridge são exibidos uma única vez na criação e armazenados apenas como hash SHA-256 (`bridge_tokens.token_hash`).
- **Sanitização Estrita de Arte:** Qualquer Scene Graph vindo do Gemini ou do Antigravity Bridge passa por validação estrutural e sanitização contra XSS/SVG malicioso antes de ser salvo ou renderizado.
