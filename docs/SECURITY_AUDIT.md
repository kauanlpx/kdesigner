# KDesigner — Relatório de Auditoria de Segurança

**Auditora responsável:** Beatriz (Cybersecurity Engineer — Segurança & Auditoria)  
**Status:** Aprovado com endurecimentos aplicados

## 1. Controles Auditados

| Controle | Implementação | Status |
|---|---|---|
| Autenticação & Senhas | `scryptSync` com salt aleatório de 16 bytes + `timingSafeEqual`; cookies `HttpOnly; SameSite=Lax` | Aprovado |
| Armazenamento de Tokens | `sessions.token_hash` e `bridge_tokens.token_hash` armazenados apenas como digest SHA-256 | Aprovado |
| Isolamento Multi-Tenant | Todos os endpoints de `designs`, `versions`, `jobs`, `events` e `bridge` validam `user_id` | Aprovado |
| Prevenção de XSS / SVG Injection | `sceneValidator.js` bloqueia `data:image/svg+xml`, `javascript:`, cores CSS inválidas e limita a 40 camadas; `svgRenderer.js` aplica escape XML estrito; exportação `.svg` envia `Content-Disposition: attachment` e `Content-Security-Policy: default-src 'none'` | Aprovado |
| CSP no Frontend | `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`; zero `innerHTML` com dados do usuário | Aprovado |
| Path Traversal | `serveStatic` valida null bytes, backslashes e garante prefixo `path.resolve(publicDir) + path.sep` | Aprovado |
| SQL Injection | 100% das queries utilizam statements preparados com placeholders `?` | Aprovado |
| Proteção contra DoS / Abuso | Limite de corpo JSON (`256 KB` API / `2 MB` entrega de arte), rate limiting por IP e por usuário (`30 req/min` em geração), limite de 10 conexões SSE simultâneas por usuário e limite de 10 Bridge Tokens ativos | Aprovado |
| Proteção contra SSRF no Webhook | `isValidWebhookUrl` permite apenas `https:` público (bloqueando `169.254.169.254` e faixas RFC1918) ou `http://localhost`/`127.0.0.1` explícito | Aprovado |

## 2. Melhorias Aplicadas Durante a Auditoria

1. Adicionado rate limit dedicado (`gen:<userId>`, 30/min) em `/api/designs/generate` e `/api/designs/:id/refine`.
2. Adicionado teto de 10 streams SSE simultâneos por usuário em `EventBus.subscribe`.
3. Adicionado bloqueio de IPs privados/metadata em `isValidWebhookUrl` contra SSRF em webhooks HTTPS.
4. Adicionado header `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'` nas respostas `/api/designs/:id/export.svg`.
