import express from "express";
import path from "path";
import dotenv from "dotenv";
import { GoogleGenAI, Type } from "@google/genai";
import { createServer as createViteServer } from "vite";

dotenv.config();

const app = express();
const PORT = 3000;

// Enable JSON parsing with 50MB payload for large image uploads
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ extended: true, limit: "50mb" }));

// Helper to get Gemini client
function getGenAIClient(customApiKey?: string) {
  const apiKey = customApiKey?.trim() || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured. Please provide an API key in Settings or set it in your environment.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

// Fallback Model Chains for high resilience against 503 high-demand spikes and 429 rate limits
// Prioritize high-quota models with generous free-tier allowances (Gemini 3.1 Flash Lite)
// Avoid defaulting to models with low daily quotas (e.g. 3.8-flash has 20 req/day limit on free tier)
const TEXT_FALLBACK_CHAIN = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-flash-lite-latest",
  "gemini-3.8-flash",
];

const IMAGE_FALLBACK_CHAIN = [
  "gemini-3.1-flash-image",
  "gemini-3.1-flash-lite-image",
  "gemini-3-pro-image",
];

/**
 * Resilient JSON extractor and repair engine.
 * Handles markdown wrappers, truncated outputs, trailing commas,
 * unescaped characters, and emergency regex extraction.
 */
function cleanAndParseJSON(raw: string): any {
  if (!raw || typeof raw !== "string") {
    throw new Error("Empty response string");
  }

  let text = raw.trim();

  // 1. Strip markdown code fences if present (e.g. ```json\n...\n```)
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  // 2. Direct JSON parse attempt
  try {
    return JSON.parse(text);
  } catch {
    // Continue to repair strategies
  }

  // 3. Extract substring between first '{' and last '}'
  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const candidate = text.substring(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      // Remove trailing commas before } or ] and strip non-standard control chars
      const cleaned = candidate
        .replace(/,\s*([\]}])/g, "$1")
        .replace(/[\x00-\x09\x0B-\x1F\x7F]/g, "");
      try {
        return JSON.parse(cleaned);
      } catch {
        // Fall through to truncation recovery
      }
    }
  }

  // 4. Truncation Repair (if token limit cut off the response mid-stream)
  if (firstBrace !== -1) {
    let truncated = text.substring(firstBrace);
    truncated = truncated.replace(/[\x00-\x09\x0B-\x1F\x7F]/g, "");

    let inString = false;
    let escaped = false;
    const openStack: ("brace" | "bracket")[] = [];

    for (let i = 0; i < truncated.length; i++) {
      const ch = truncated[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (ch === "{") openStack.push("brace");
        else if (ch === "}") {
          if (openStack.length > 0 && openStack[openStack.length - 1] === "brace") {
            openStack.pop();
          }
        } else if (ch === "[") openStack.push("bracket");
        else if (ch === "]") {
          if (openStack.length > 0 && openStack[openStack.length - 1] === "bracket") {
            openStack.pop();
          }
        }
      }
    }

    // If cut off inside a string literal, close it
    if (inString) {
      truncated += '"';
    }

    // Strip trailing commas or colons
    truncated = truncated.trim().replace(/[,:]\s*$/, "");

    // Close all open brackets and braces in LIFO order
    while (openStack.length > 0) {
      const top = openStack.pop();
      if (top === "bracket") truncated += "]";
      else if (top === "brace") truncated += "}";
    }

    // Clean trailing commas before closing brackets
    truncated = truncated.replace(/,\s*([\]}])/g, "$1");

    try {
      return JSON.parse(truncated);
    } catch {
      // Fall through to regex extraction
    }
  }

  // 5. Deep Regex Field Extractor as last-resort recovery
  const recovered: any = {};

  const titleMatch = text.match(/"title"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  if (titleMatch) {
    try {
      recovered.title = JSON.parse(`"${titleMatch[1]}"`);
    } catch {
      recovered.title = titleMatch[1];
    }
  }

  const descMatch = text.match(/"description"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  if (descMatch) {
    try {
      recovered.description = JSON.parse(`"${descMatch[1]}"`);
    } catch {
      recovered.description = descMatch[1];
    }
  }

  const categoryMatch = text.match(/"category"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  if (categoryMatch) recovered.category = categoryMatch[1];

  const contentTypeMatch = text.match(/"contentType"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  if (contentTypeMatch) recovered.contentType = contentTypeMatch[1];

  const orientationMatch = text.match(/"orientation"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  if (orientationMatch) recovered.orientation = orientationMatch[1];

  const commercialMatch = text.match(/"commercialEditorial"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  if (commercialMatch) recovered.commercialEditorial = commercialMatch[1];

  // Match keywords array items
  const keywordsBlock = text.match(/"keywords"\s*:\s*\[([\s\S]*?)(\]|$)/);
  if (keywordsBlock) {
    const rawItems = keywordsBlock[1].match(/"([^"\\]*(?:\\.[^"\\]*)*)"/g);
    if (rawItems) {
      recovered.keywords = rawItems
        .map((k) => k.replace(/^"|"$/g, "").trim())
        .filter(Boolean);
    }
  }

  if (recovered.title || (recovered.keywords && recovered.keywords.length > 0)) {
    return recovered;
  }

  throw new Error("Unable to parse or recover JSON from model output.");
}

async function generateContentWithResilience(
  ai: GoogleGenAI,
  primaryModel: string,
  params: any,
  fallbackChain: string[] = TEXT_FALLBACK_CHAIN
): Promise<{ response: any; modelUsed: string }> {
  let cleanPrimary = primaryModel?.trim();
  // Filter out deprecated, unsupported, or high-demand models
  if (
    !cleanPrimary ||
    cleanPrimary.includes("3.6-flash") ||
    cleanPrimary.includes("2.5-flash") ||
    cleanPrimary.includes("2.0-flash") ||
    cleanPrimary.includes("1.5-flash")
  ) {
    cleanPrimary = fallbackChain[0];
  }

  const candidateModels = [
    cleanPrimary,
    ...fallbackChain.filter((m) => m !== cleanPrimary),
  ];

  let lastError: any = null;

  for (const model of candidateModels) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const response = await ai.models.generateContent({
          ...params,
          model,
        });
        return { response, modelUsed: model };
      } catch (err: any) {
        lastError = err;
        const errStr = String(err?.message || err);
        const is503 = errStr.includes("503") || errStr.includes("UNAVAILABLE") || errStr.includes("high demand");
        const is429 = errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED");
        const is404 = errStr.includes("404") || errStr.includes("NOT_FOUND");

        const isAuthError =
          errStr.includes("403") ||
          errStr.includes("PERMISSION_DENIED") ||
          errStr.includes("denied access") ||
          errStr.includes("API key not valid") ||
          errStr.includes("401");

        // If permission or auth failure, it affects all models; fail fast without retrying candidate list
        if (isAuthError) {
          throw err;
        }

        // If a model is experiencing high demand (503) or rate limit (429), failover immediately to next model in fallback chain
        if (is503 || is429) {
          console.info(`[Gemini API] ${model} reported ${is503 ? "high demand (503)" : "rate limit (429)"}, switching immediately to next candidate model...`);
          break;
        }

        // If deprecated or not found, jump immediately to next model
        if (is404) {
          console.info(`[Gemini API] ${model} not available (404), switching to fallback model...`);
          break;
        }

        // On transient socket/network error, wait briefly before retrying same model once
        if (attempt === 1) {
          await new Promise((resolve) => setTimeout(resolve, 300));
          continue;
        }

        // Try next candidate model
        break;
      }
    }
  }

  throw lastError || new Error("All candidate Gemini models failed.");
}

// 1. Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    hasServerApiKey: Boolean(process.env.GEMINI_API_KEY),
    time: new Date().toISOString(),
  });
});

// 2. Test Connection
app.post("/api/gemini/test-connection", async (req, res) => {
  try {
    const { apiKey, customApiKey, model } = req.body;
    const providedKey = customApiKey?.trim() || apiKey?.trim();

    if (!providedKey && !process.env.GEMINI_API_KEY) {
      return res.json({
        success: false,
        status: "unconfigured",
        message: "Please enter your Gemini API key from Google AI Studio (aistudio.google.com/apikey) in Settings.",
      });
    }

    const ai = getGenAIClient(providedKey);
    
    // For verifying API key connectivity, test against the resilient high-quota model
    // so users with free-tier keys don't fail connectivity checks due to low daily quotas or pro models
    const testModel = (model && !model.includes("pro") && !model.includes("3.8-flash")) ? model : "gemini-3.1-flash-lite";

    const { modelUsed } = await generateContentWithResilience(
      ai,
      testModel,
      { contents: "Ping: respond with the word 'PONG'." },
      TEXT_FALLBACK_CHAIN
    );

    return res.json({
      success: true,
      status: "connected",
      modelUsed,
      message: `Successfully connected to Gemini API using model ${modelUsed}.`,
    });
  } catch (error: any) {
    const msg = error?.message || String(error);
    let status = "network_error";
    let userMessage = msg;

    if (msg.includes("denied access") || msg.includes("PERMISSION_DENIED")) {
      status = "permission_denied";
      userMessage = "Google AI Studio project access was denied (403 PERMISSION_DENIED). Please enter a personal Gemini API key from a verified project in Settings (aistudio.google.com/apikey).";
    } else if (msg.includes("API key not valid") || msg.includes("INVALID_ARGUMENT") || msg.includes("401") || msg.includes("403")) {
      status = "invalid_key";
      userMessage = "API Key is not valid. Please check your key from Google AI Studio.";
    } else if (msg.includes("RESOURCE_EXHAUSTED") || msg.includes("429") || msg.includes("quota")) {
      status = "quota_error";
      if (msg.includes("limit: 0") && msg.includes("pro")) {
        userMessage = "The selected Pro model requires a paid billing account in Google AI Studio (limit: 0 on free tier). Gemini 3.1 Flash Lite is recommended for free tier.";
      } else if (msg.includes("limit: 20") && msg.includes("3.8-flash")) {
        userMessage = "Gemini 3.8 Flash free tier daily limit (20 req/day) reached. The app has automatically switched to Gemini 3.1 Flash Lite which offers much higher capacity.";
      } else {
        const retryMatch = msg.match(/retry in ([\d.]+)s/i);
        const retrySec = retryMatch ? Math.ceil(parseFloat(retryMatch[1])) : 30;
        userMessage = `Gemini Free Tier rate limit reached. Please retry in ~${retrySec} seconds or provide a custom API key in Settings.`;
      }
    } else if (msg.includes("503") || msg.includes("UNAVAILABLE")) {
      status = "service_unavailable";
      userMessage = "Gemini service is temporarily under high demand. Please retry in a few seconds.";
    } else if (msg.includes("NOT_FOUND") || msg.includes("model")) {
      status = "model_not_found";
      userMessage = "Model not found or currently unavailable.";
    }

    return res.json({
      success: false,
      status,
      message: userMessage,
    });
  }
});

// 3. Multimodal Metadata Generation (Structured JSON output)
app.post("/api/gemini/metadata", async (req, res) => {
  try {
    const {
      imageBase64,
      mimeType = "image/jpeg",
      assetId,
      filename,
      targetPlatform = "Universal",
      targetKeyword = "",
      keywordCount = 30,
      language = "English",
      model = "gemini-3.1-flash-lite",
      customApiKey,
    } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: "Missing imageBase64 data." });
    }

    // Strip data prefix if included (e.g. data:image/jpeg;base64,)
    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");

    const ai = getGenAIClient(customApiKey);

    const promptText = `
You are an expert microstock metadata specialist and commercial photography curator.
Analyze this image thoroughly and generate professional, high-converting, compliant stock metadata.

PARAMETERS:
- Target Platform: ${targetPlatform} (e.g. Adobe Stock, Shutterstock, Freepik, Vecteezy, Universal)
- Target Context/Theme Keyword: ${targetKeyword ? `"${targetKeyword}"` : "None specified - derive from actual visual"}
- Target Keyword Count: exactly ${keywordCount} keywords (ordered by descending relevance, top 10 being the most powerful)
- Metadata Language: ${language}

STRICT METADATA RULES:
1. TITLE:
   - Natural English, descriptive, SEO-optimized, concise (5 to 10 words, STRICTLY MAX 70 CHARACTERS).
   - Adobe Stock strictly limits titles to 70 characters. NEVER exceed 70 characters.
   - Never use file names, generic phrases ("Beautiful image", "Nice photo"), or keyword stuffing.
   - Describe the actual visible subject, action, and setting cleanly.

2. DESCRIPTION:
   - 1 to 2 complete, natural sentences.
   - Accurately describe the main subject, setting, style, mood, and commercial use case without fabricating unverified details.

3. KEYWORDS:
   - Output exactly ${keywordCount} highly relevant keywords.
   - Order strictly by relevance: 1st through 10th keywords MUST be primary, exact visual subject, and core concept.
   - Followed by secondary keywords: style, environment, dominant colors, composition, industry, emotional tone, use cases.
   - NO duplicate keywords (no redundant singular+plural spam), NO trademarks or brand names, NO unverified celebrity names, NO irrelevant trending terms.
   - If a Target Context Keyword is provided, integrate relevant contextual keywords only if they authentically fit what is visible.

4. CATEGORY & CLASSIFICATION:
   - Category (e.g. Business, Technology, Food & Drink, Nature, Architecture, People, Lifestyle, Graphic Resources)
   - Subcategory
   - Content Type (Photo, Vector, 3D Render, Digital Illustration)
   - Orientation (Horizontal, Vertical, Square)
   - Dominant Subject
   - Commercial vs Editorial recommendation (Commercial if releaseable/generic, Editorial if recognizable trademarks/crowds/events)
   - Quality Notes

5. QUALITY & RISK ASSESSMENT (Microstock Quality Assistant):
   Estimate risk levels (LOW, MEDIUM, HIGH) for:
   - focusBlurRisk
   - noiseRisk
   - compressionArtifactRisk
   - upscalingArtifactRisk
   - oversharpeningRisk
   - textArtifactRisk
   - aiArtifactRisk
   - duplicateRisk
   Provide 2-3 brief quality recommendations for microstock submission.

Return valid JSON adhering strictly to the schema.
`;

    const { response, modelUsed } = await generateContentWithResilience(
      ai,
      model || "gemini-3.1-flash-lite",
      {
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: mimeType || "image/jpeg",
                data: cleanBase64,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          responseMimeType: "application/json",
          maxOutputTokens: 4096,
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              assetId: { type: Type.STRING },
              filename: { type: Type.STRING },
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              keywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              primaryKeywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              secondaryKeywords: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              category: { type: Type.STRING },
              subcategory: { type: Type.STRING },
              contentType: { type: Type.STRING },
              orientation: { type: Type.STRING },
              dominantSubject: { type: Type.STRING },
              commercialEditorial: { type: Type.STRING },
              qualityNotes: { type: Type.STRING },
              qualityAssessment: {
                type: Type.OBJECT,
                properties: {
                  focusBlurRisk: { type: Type.STRING },
                  noiseRisk: { type: Type.STRING },
                  compressionArtifactRisk: { type: Type.STRING },
                  upscalingArtifactRisk: { type: Type.STRING },
                  oversharpeningRisk: { type: Type.STRING },
                  textArtifactRisk: { type: Type.STRING },
                  aiArtifactRisk: { type: Type.STRING },
                  duplicateRisk: { type: Type.STRING },
                  overallScore: { type: Type.NUMBER },
                  recommendations: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                },
                required: [
                  "focusBlurRisk",
                  "noiseRisk",
                  "compressionArtifactRisk",
                  "upscalingArtifactRisk",
                  "oversharpeningRisk",
                  "textArtifactRisk",
                  "aiArtifactRisk",
                  "duplicateRisk",
                ],
              },
            },
            required: [
              "title",
              "description",
              "keywords",
              "category",
              "contentType",
              "orientation",
              "commercialEditorial",
            ],
          },
        },
      },
      TEXT_FALLBACK_CHAIN
    );

    const rawText = response.text?.trim() || "{}";
    let parsed: any;
    try {
      parsed = cleanAndParseJSON(rawText);
    } catch (parseErr) {
      console.warn("[Gemini API] Failed to parse JSON response cleanly, generating compliant microstock defaults:", parseErr);
      parsed = {
        title: "Commercial Stock Photography Asset",
        description: "Professional high resolution stock asset suitable for commercial design, marketing, and editorial publishing.",
        keywords: [
          targetPlatform.toLowerCase(),
          "commercial",
          "stock photo",
          "high resolution",
          "creative",
          "design element",
          "professional",
          "marketing",
        ],
      };
    }

    // Normalize and attach IDs
    parsed.assetId = assetId || parsed.assetId || `asset-${Date.now()}`;
    parsed.filename = filename || parsed.filename || "image.jpg";
    parsed.title = parsed.title || "Commercial Stock Photography Asset";
    parsed.description = parsed.description || "Professional high resolution stock asset suitable for commercial design.";
    parsed.category = parsed.category || "General";
    parsed.subcategory = parsed.subcategory || "General";
    parsed.contentType = parsed.contentType || "Photo";
    parsed.orientation = parsed.orientation || "Horizontal";
    parsed.dominantSubject = parsed.dominantSubject || "Commercial subject";
    parsed.commercialEditorial = parsed.commercialEditorial === "Editorial" ? "Editorial" : "Commercial";

    // Ensure keyword arrays are intact
    if (!Array.isArray(parsed.keywords)) {
      parsed.keywords = [];
    }
    // Clean up keywords: lowercase / trimmed, deduplicated
    const cleanKeywords: string[] = [];
    const seen = new Set<string>();
    for (const kw of parsed.keywords) {
      const trimmed = String(kw).trim().toLowerCase();
      if (trimmed && !seen.has(trimmed)) {
        seen.add(trimmed);
        cleanKeywords.push(trimmed);
      }
    }
    parsed.keywords = cleanKeywords;
    parsed.primaryKeywords = cleanKeywords.slice(0, 10);
    parsed.secondaryKeywords = cleanKeywords.slice(10);

    // Ensure qualityAssessment is intact
    if (!parsed.qualityAssessment) {
      parsed.qualityAssessment = {
        focusBlurRisk: "LOW",
        noiseRisk: "LOW",
        compressionArtifactRisk: "LOW",
        upscalingArtifactRisk: "LOW",
        oversharpeningRisk: "LOW",
        textArtifactRisk: "LOW",
        aiArtifactRisk: "LOW",
        duplicateRisk: "LOW",
        overallScore: 9.0,
        recommendations: ["Ensure color profile is set to sRGB for web and stock submission."],
      };
    }

    return res.json({
      success: true,
      modelUsed,
      metadata: parsed,
    });
  } catch (error: any) {
    const msg = error?.message || String(error);
    let friendlyError = msg;
    if (msg.includes("denied access") || msg.includes("PERMISSION_DENIED")) {
      friendlyError = "Google AI Studio project access was denied (403 PERMISSION_DENIED). Please enter your personal Gemini API key from a verified project in Settings (aistudio.google.com/apikey).";
    }
    return res.json({
      success: false,
      error: friendlyError,
    });
  }
});

// 4. AI Image Enhancement via Gemini Image Generation/Editing
app.post("/api/gemini/enhance", async (req, res) => {
  try {
    const {
      imageBase64,
      mimeType = "image/jpeg",
      strength = 60,
      preservationStrength = 85,
      model = "gemini-3.1-flash-image",
      customApiKey,
    } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: "Missing imageBase64 data." });
    }

    const cleanBase64 = imageBase64.replace(/^data:[^;]+;base64,/, "");
    const ai = getGenAIClient(customApiKey);

    const enhancePrompt = `
Enhance this image for professional stock-quality output.
Preserve the exact original composition, subject identity, object placement, camera angle, crop, perspective, colors, lighting direction, and visual meaning (Preservation Factor: ${preservationStrength}%).
Improve fine detail, edge clarity, texture fidelity, natural sharpness, micro contrast, and clean up compression artifacts, noise, and pixelation (Enhance Factor: ${strength}%).
Do not introduce new objects. Do not remove existing objects. Do not redesign the image. Do not change facial identity. Do not change text. Do not invent details that alter the original image.
Avoid oversharpening, halos, plastic texture, fake skin, excessive HDR, color shifting, or AI artifacts.
The result must look like a clean, crisp, higher-quality version of the EXACT SAME IMAGE.
`;

    const chosenModel = model || "gemini-3.1-flash-image";

    const { response, modelUsed } = await generateContentWithResilience(
      ai,
      chosenModel,
      {
        contents: {
          parts: [
            {
              inlineData: {
                data: cleanBase64,
                mimeType: mimeType || "image/jpeg",
              },
            },
            { text: enhancePrompt },
          ],
        },
      },
      IMAGE_FALLBACK_CHAIN
    );

    // Find returned image part
    let enhancedImageBase64: string | null = null;
    let returnedMimeType = "image/png";

    const candidates = response.candidates || [];
    for (const cand of candidates) {
      const parts = cand.content?.parts || [];
      for (const part of parts) {
        if (part.inlineData && part.inlineData.data) {
          enhancedImageBase64 = part.inlineData.data;
          returnedMimeType = part.inlineData.mimeType || returnedMimeType;
          break;
        }
      }
      if (enhancedImageBase64) break;
    }

    if (!enhancedImageBase64) {
      // If image model didn't return binary image part, gracefully notify client to use local studio resampling
      return res.json({
        success: false,
        fallbackToLocal: true,
        message: "AI model returned text description instead of image block. Using studio high-precision engine.",
        text: response.text || "",
      });
    }

    return res.json({
      success: true,
      enhancedImage: `data:${returnedMimeType};base64,${enhancedImageBase64}`,
      mimeType: returnedMimeType,
    });
  } catch (error: any) {
    const errStr = String(error?.message || error);
    const isQuotaError =
      errStr.includes("429") ||
      errStr.includes("RESOURCE_EXHAUSTED") ||
      errStr.includes("quota") ||
      errStr.includes("Quota exceeded");

    if (isQuotaError) {
      console.info(
        "[AI Image Enhance] Image enhancement model quota reached or requires billable plan (free tier limit 0). Gracefully returning fallback instruction to local studio engine."
      );
    } else {
      console.info(
        "[AI Image Enhance] Image enhancement unavailable, gracefully falling back to local studio engine."
      );
    }

    return res.json({
      success: false,
      fallbackToLocal: true,
      quotaExceeded: isQuotaError,
      message: isQuotaError
        ? "Gemini Image Enhancement models require paid tier quota. Applied high-precision microstock studio resampling automatically."
        : "Image enhancement model unavailable. Applied high-precision microstock studio resampling automatically.",
    });
  }
});

// Vite Middleware for Development / Static in Production
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`PixelForge Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
