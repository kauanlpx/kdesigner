/**
 * Isolated provider adapter for Antigravity Agent (ConversationService / Nano Banana).
 */
export class AntigravityProvider {
  /**
   * @param {import('../../services/antigravityAgentService.js').AntigravityAgentService} agentService
   */
  constructor(agentService) {
    this.id = 'antigravity-agent';
    this.name = 'Antigravity Creative Agent (Nano Banana)';
    this.kind = 'image_agent';
    this.capabilities = ['generate_image', 'edit_image', 'inpaint_mask', 'enhance_image', 'adapt_format', 'remove_bg'];
    this.missingEnvVars = ['ANTIGRAVITY_LS_ADDRESS', 'ANTIGRAVITY_CSRF_TOKEN'];
    this.agentService = agentService;
    this.estimatedCostUsd = 0;
    this.asyncMode = true;
  }

  async getStatus() {
    const status = await this.agentService.checkStatus();
    return {
      id: this.id,
      name: this.name,
      kind: this.kind,
      capabilities: this.capabilities,
      status: status.connected ? 'connected' : 'pending_config',
      connectionMode: status.mode,
      asyncMode: this.asyncMode,
      estimatedCostUsd: this.estimatedCostUsd,
      missingEnvVars: status.connected ? [] : this.missingEnvVars,
      detail: status.connected
        ? `Conectado via ${status.mode}`
        : status.error || 'Defina ANTIGRAVITY_LS_ADDRESS/ANTIGRAVITY_CSRF_TOKEN ou conecte o Command Center.'
    };
  }

  async execute({ jobId, prompt, brief, formatKey, style, sourceImageRelPath, maskImageRelPath }) {
    const dispatched = await this.agentService.dispatchArtJob({
      jobId,
      prompt,
      professionalPrompt: brief?.professionalPrompt || null,
      artDirection: brief?.artDirection || null,
      formatKey,
      style,
      sourceImageRelPath,
      maskImageRelPath,
      noText: Boolean(brief?.noText)
    });
    return {
      status: 'processing',
      conversationId: dispatched.conversationId,
      dispatchMode: dispatched.mode
    };
  }
}
