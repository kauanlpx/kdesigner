# KDesigner — Plano de Testes (QA)

**Responsável:** Thiago (QA Engineer — Qualidade & Testes)  
**Runner:** `node --test` (Node.js v24.21.0 nativo)

## 1. Estratégia e Pirâmide de Testes

| Camada | Arquivo | Escopo |
|---|---|---|
| Unitário (Engine & Validador) | `tests/unit/creativeEngine.test.js` | Detecção de categoria ("arte de futebol"), geração para todos os 4 formatos, refinamento de cores/título, sanitização de Scene Graph e renderização SVG XML-escaped |
| Unitário (Banco de Dados) | `tests/unit/db.test.js` | Execução idempotente de migrations, integridade referencial (FKs), constraints CHECK, presets iniciais |
| Integração (API + Bridge) | `tests/integration/api.test.js` | Registro/login/demo, isolamento multi-usuário (403), geração de Card de Futebol, refinamento e restauração de versão, exportação `.svg`, fluxo completo do Antigravity Bridge (`token -> pending -> claim -> deliver -> SSE/DB ready`) |
| Segurança | `tests/security/security.test.js` | Headers de segurança (CSP/nosniff/DENY), bloqueio de path traversal (`../`), rejeição de XSS/SVG injection em Scene Graph e imagens (`data:image/svg+xml`, `javascript:`), isolamento de Bridge Token e payload oversized (413) |

## 2. Critérios de Aceite

- 100% dos testes unitários, de integração e de segurança passando após a edição final.
- Nenhum erro 500 não tratado em entradas malformadas.
- Entrega assíncrona do Antigravity Bridge atualizando versão, status do design e audit log atomicamente.
