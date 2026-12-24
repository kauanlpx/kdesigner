import { AppError } from '../../utils/errors.js';

/**
 * Modular registry and smart capability router for all AI & media providers.
 * Guarantees strict separation between provider integrations and never leaks credentials.
 */
export class ProviderRegistry {
  /**
   * @param {Array<object>} providers
   */
  constructor(providers = []) {
    /** @type {Map<string, object>} */
    this.providers = new Map();
    for (const p of providers) {
      this.providers.set(p.id, p);
    }
  }

  getProvider(id) {
    return this.providers.get(id) || null;
  }

  /**
   * Returns real-time public capability/availability status for every registered provider.
   * Never includes API keys or secret tokens.
   */
  async listCapabilities() {
    const statuses = [];
    for (const provider of this.providers.values()) {
      statuses.push(await provider.getStatus());
    }
    return statuses;
  }

  /**
   * Selects the best connected provider for a given capability.
   * Throws PROVIDER_PENDING_CONFIG (503) if no real provider is configured — never fakes output.
   * @param {string} capability
   * @param {string | null} [preferredId]
   */
  async selectProvider(capability, preferredId = null) {
    if (preferredId && preferredId !== 'auto') {
      const preferred = this.providers.get(preferredId);
      if (!preferred) {
        throw new AppError(400, 'UNKNOWN_PROVIDER', `Provedor '${preferredId}' não registrado.`);
      }
      if (!preferred.capabilities.includes(capability)) {
        throw new AppError(400, 'UNSUPPORTED_CAPABILITY', `O provedor '${preferred.name}' não suporta a tarefa '${capability}'.`);
      }
      const status = await preferred.getStatus();
      if (status.status !== 'connected') {
        throw new AppError(
          503,
          'PROVIDER_PENDING_CONFIG',
          `Provedor '${preferred.name}' está pendente de conexão. ${status.detail}`,
          { providerId: preferred.id, missingEnvVars: status.missingEnvVars, missingTools: status.missingTools || [] }
        );
      }
      return preferred;
    }

    const candidates = [];
    for (const provider of this.providers.values()) {
      if (provider.capabilities.includes(capability)) {
        const status = await provider.getStatus();
        candidates.push({ provider, status });
      }
    }

    const connected = candidates.find((c) => c.status.status === 'connected');
    if (connected) {
      return connected.provider;
    }

    const missing = [...new Set(candidates.flatMap((c) => c.status.missingEnvVars || []))];
    const missingTools = [...new Set(candidates.flatMap((c) => c.status.missingTools || []))];
    throw new AppError(
      503,
      'PROVIDER_PENDING_CONFIG',
      `Nenhum provedor real conectado para '${capability}'. Configure no .env do servidor: ${[...missing, ...missingTools].join(', ') || 'Antigravity'}.`,
      { capability, missingEnvVars: missing, missingTools }
    );
  }
}
