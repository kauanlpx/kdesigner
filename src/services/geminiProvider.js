import { FORMAT_SPECS, validateAndSanitizeScene } from './sceneValidator.js';

const SYSTEM_INSTRUCTION = `You are KDesigner's AI Art Director connected to Antigravity.
Return ONLY a valid JSON object matching the KDesigner Scene Graph v1 schema:
{
  "schemaVersion": 1,
  "width": number,
  "height": number,
  "theme": {
    "category": "football" | "promo" | "tech" | "event" | "food" | "general",
    "style": string,
    "palette": { "primary": hex, "secondary": hex, "backgroundStart": hex, "backgroundEnd": hex, "textPrimary": hex, "textMuted": hex }
  },
  "background": {
    "type": "gradient_mesh" | "solid",
    "colors": [hex, hex],
    "angle": number,
    "pattern": "none" | "pitch_lines" | "dots" | "grid" | "diagonal_stripes" | "radial_rings",
    "glowColor": hex,
    "glowOpacity": number
  },
  "layers": [
    // Allowed types: "shape" (shape: rect|circle|stripe), "vector" (vectorKey: football_crest|soccer_ball|stadium_lights|trophy|lightning|sparkles|tech_grid|ticket_star|flame|crown), "badge", "text", "cta"
  ]
}
Make sure text copy is punchy, in the user's language (Portuguese if prompt is Portuguese), coordinates fit cleanly inside width x height, and contrast is high.`;

/**
 * Generates or refines a Scene Graph via Google Gemini API.
 * @param {{ apiKey: string, model?: string, prompt: string, formatKey: string, style: string, existingScene?: object }} params
 */
export async function generateWithGemini({
  apiKey,
  model = 'gemini-2.5-flash',
  prompt,
  formatKey,
  style,
  existingScene = null
}) {
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada.');
  }

  const format = FORMAT_SPECS[formatKey] || FORMAT_SPECS.card_square;
  const userMessage = existingScene
    ? `Refine this existing Scene Graph JSON (${format.width}x${format.height}) according to this instruction: "${prompt}".\nCurrent Scene:\n${JSON.stringify(existingScene)}`
    : `Create a high-impact visual design Scene Graph (${format.width}x${format.height}, style=${style}) for this request: "${prompt}".`;

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
      contents: [{ role: 'user', parts: [{ text: userMessage }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json'
      }
    }),
    signal: AbortSignal.timeout(20_000)
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Gemini API retornou HTTP ${response.status}: ${errText.slice(0, 200)}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error('Resposta vazia da Gemini API.');
  }

  const parsed = JSON.parse(rawText);
  return validateAndSanitizeScene(parsed, { width: format.width, height: format.height });
}
