# KDesigner — Documentação da API REST & Antigravity Bridge

**Responsável:** Juliana (Documentation Engineer — Documentação Técnica)

## 1. Autenticação

| Método | Rota | Descrição |
|---|---|---|
| `POST` | `/api/auth/register` | Cria conta (`name`, `email`, `password`) e inicia sessão |
| `POST` | `/api/auth/login` | Autentica usuário existente |
| `POST` | `/api/auth/demo` | Cria/acessa conta demo local instantânea |
| `POST` | `/api/auth/logout` | Encerra a sessão atual |
| `GET` | `/api/auth/me` | Retorna o perfil do usuário autenticado |

## 2. Estúdio de Design & Geração IA

| Método | Rota | Descrição |
|---|---|---|
| `GET` | `/api/formats` | Lista formatos suportados (`card_square`, `post_portrait`, `story_vertical`, `banner_wide`) |
| `GET` | `/api/presets` | Lista presets de prompts pré-cadastrados no SQLite |
| `GET` | `/api/designs` | Lista artes do usuário autenticado |
| `POST` | `/api/designs/generate` | Solicita criação de arte/card (`prompt`, `formatKey`, `style`, `engineMode`) |
| `POST` | `/api/designs/:id/refine` | Refina uma arte existente criando nova versão |
| `GET` | `/api/designs/:id` | Retorna detalhes, versão atual e último job |
| `PATCH` | `/api/designs/:id` | Salva alterações manuais de título ou `scene` |
| `DELETE` | `/api/designs/:id` | Exclui a arte |
| `GET` | `/api/designs/:id/versions` | Lista histórico de versões |
| `POST` | `/api/designs/:id/versions/:versionId/restore` | Restaura uma versão anterior |
| `GET` | `/api/designs/:id/export.svg` | Exporta a arte em formato SVG sanitizado |
| `GET` | `/api/events` | Stream Server-Sent Events (`job.queued`, `job.processing`, `job.completed`, `job.failed`) |

## 3. Antigravity Bridge (Conexão Externa)

Gerenciamento (autenticado via sessão do usuário):
- `GET /api/bridge/status`
- `GET /api/bridge/tokens`
- `POST /api/bridge/tokens` (`{ "name": "Antigravity Agent" }`) → retorna `kd_agy_...` uma única vez
- `DELETE /api/bridge/tokens/:id`

Operação do Worker/Agente Antigravity (header `X-Antigravity-Token: kd_agy_...`):
- `GET /api/bridge/jobs/pending` — Lista jobs na fila do proprietário do token
- `POST /api/bridge/jobs/:id/claim` — Assume atomicamente um job (`{ "workerId": "..." }`)
- `POST /api/bridge/jobs/:id/deliver` — Entrega o `scene` JSON finalizado para renderização imediata no app
- `POST /api/bridge/jobs/:id/fail` — Reporta falha com mensagem diagnóstica
