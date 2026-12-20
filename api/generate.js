export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Método no permitido. Usa POST." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "Falta GEMINI_API_KEY en las variables de entorno de Vercel."
    });
  }

  try {
    const { prompt = "", mode = "proof" } = req.body || {};
    const cleanPrompt = String(prompt).trim();

    if (!cleanPrompt) {
      return res.status(400).json({ error: "Falta el texto del recuerdo." });
    }

    const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

    const systemInstruction =
      mode === "alibi"
        ? `
Eres el generador de coartadas de FalsosRecuerdos.
Responde SIEMPRE en JSON válido (sin markdown ni bloques \`\`\`) con esta estructura exacta:
{
  "headline": "COARTADA EN MAYÚSCULAS",
  "scene": "street",
  "dateStamp": "AYER 23 59",
  "witness": "testigo absurdo",
  "twist": "una coartada corta, graciosa y creíble a medias",
  "isFake": true
}
`.trim()
        : `
Eres el motor creativo de FalsosRecuerdos, un juego de pruebas falsas con sello MONTAJE.
Responde SIEMPRE en JSON válido (sin markdown ni bloques \`\`\`) con esta estructura exacta:
{
  "headline": "titular corto en mayúsculas",
  "scene": "beach | office | space | party | street | library",
  "dateStamp": "DD MM AA",
  "witness": "nombre y rol absurdo",
  "twist": "detalle de montaje en una frase",
  "isFake": true
}
`.trim();

    const userText =
      mode === "alibi"
        ? `Inventa una coartada disparatada para el tema: "${cleanPrompt}".`
        : `Convierte este recuerdo falso en ficha de prueba: "${cleanPrompt}".`;

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig: {
          temperature: 0.95,
          responseMimeType: "application/json"
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Error en Gemini API",
        model
      });
    }

    const rawText =
      data?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = {
        headline: cleanPrompt.toUpperCase().slice(0, 48),
        scene: "beach",
        dateStamp: "19 08 14",
        witness: "Un socorrista con prismáticos",
        twist: "La marea borró el trofeo justo antes de la foto.",
        isFake: true
      };
    }

    return res.status(200).json({
      ok: true,
      model,
      proof: {
        text: cleanPrompt,
        headline: String(parsed.headline || cleanPrompt).toUpperCase(),
        scene: String(parsed.scene || "beach"),
        dateStamp: String(parsed.dateStamp || "19 08 14"),
        witness: String(parsed.witness || "Testigo anónimo"),
        twist: String(parsed.twist || "Montaje detectado por metadatos."),
        isFake: parsed.isFake !== false
      }
    });
  } catch (err) {
    return res.status(500).json({
      error: err?.message || "Error interno en /api/generate"
    });
  }
}
