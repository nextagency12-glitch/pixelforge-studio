import { AssetMetadata } from "../types";

export interface TestConnectionResult {
  success: boolean;
  message: string;
  modelUsed?: string;
  status?: string;
}

export interface GenerateMetadataParams {
  imageBase64: string;
  mimeType?: string;
  assetId?: string;
  filename: string;
  targetPlatform?: string;
  targetKeyword?: string;
  keywordCount?: number;
  language?: string;
  model?: string;
  customApiKey?: string;
  signal?: AbortSignal;
}

export interface GenerateMetadataResult {
  success: boolean;
  metadata?: AssetMetadata;
  modelUsed?: string;
  error?: string;
}

// Candidate model chain for direct client requests (using stable free-tier Gemini models)
const CLIENT_GEMINI_MODELS = [
  "gemini-3.1-flash-lite",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-flash-lite-latest",
  "gemini-3.8-flash",
];

/**
 * Resilient JSON extractor and repair engine for client-side fallbacks.
 */
function cleanAndParseJSON(raw: string): any {
  if (!raw || typeof raw !== "string") {
    throw new Error("Empty response string");
  }

  let text = raw.trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  try {
    return JSON.parse(text);
  } catch {
    // Continue
  }

  const firstBrace = text.indexOf("{");
  const lastBrace = text.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    const candidate = text.substring(firstBrace, lastBrace + 1);
    try {
      return JSON.parse(candidate);
    } catch {
      const cleaned = candidate
        .replace(/,\s*([\]}])/g, "$1")
        .replace(/[\x00-\x09\x0B-\x1F\x7F]/g, "");
      try {
        return JSON.parse(cleaned);
      } catch {
        // Continue to truncation repair
      }
    }
  }

  if (firstBrace !== -1) {
    let truncated = text.substring(firstBrace).replace(/[\x00-\x09\x0B-\x1F\x7F]/g, "");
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

    if (inString) truncated += '"';
    truncated = truncated.trim().replace(/[,:]\s*$/, "");

    while (openStack.length > 0) {
      const top = openStack.pop();
      if (top === "bracket") truncated += "]";
      else if (top === "brace") truncated += "}";
    }

    truncated = truncated.replace(/,\s*([\]}])/g, "$1");
    try {
      return JSON.parse(truncated);
    } catch {
      // Fall through to regex extraction
    }
  }

  const recovered: any = {};
  const titleMatch = text.match(/"title"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  if (titleMatch) recovered.title = titleMatch[1];

  const descMatch = text.match(/"description"\s*:\s*"([^"\\]*(?:\\.[^"\\]*)*)"/);
  if (descMatch) recovered.description = descMatch[1];

  const keywordsBlock = text.match(/"keywords"\s*:\s*\[([\s\S]*?)(\]|$)/);
  if (keywordsBlock) {
    const rawItems = keywordsBlock[1].match(/"([^"\\]*(?:\\.[^"\\]*)*)"/g);
    if (rawItems) {
      recovered.keywords = rawItems.map((k) => k.replace(/^"|"$/g, "").trim()).filter(Boolean);
    }
  }

  if (recovered.title || (recovered.keywords && recovered.keywords.length > 0)) {
    return recovered;
  }

  throw new Error("Failed to parse JSON metadata from Gemini response");
}

/**
 * Safely test Gemini API Key.
 * First tries backend proxy /api/gemini/test-connection.
 * If backend returns 404/405/non-JSON (e.g. static Cloudflare Pages or GitHub Pages),
 * seamlessly falls back to direct Google Gemini REST API validation.
 */
export async function testGeminiApiKey(
  customApiKey?: string,
  model = "gemini-3.1-flash-lite"
): Promise<TestConnectionResult> {
  const trimmedKey = customApiKey?.trim();

  if (!trimmedKey) {
    return {
      success: false,
      status: "unconfigured",
      message: "Please enter your Gemini API key from Google AI Studio (aistudio.google.com/apikey) in the field above.",
    };
  }

  // 1. Try Backend Proxy first
  try {
    const res = await fetch("/api/gemini/test-connection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customApiKey: trimmedKey, model }),
    });

    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json();
      if (data.success) {
        return {
          success: true,
          message: data.message || "Connected successfully to Gemini API (Server Proxy)!",
          modelUsed: data.modelUsed,
        };
      }
      if (data.message) {
        return {
          success: false,
          message: data.message,
          status: data.status,
        };
      }
    }
  } catch (proxyErr) {
    // If backend proxy is unreachable, continue to direct client validation
  }

  // 2. Direct Client-side Gemini REST API validation (essential for static Cloudflare Pages)
  if (!trimmedKey) {
    return {
      success: false,
      message: "No API Key provided and server endpoint is not running. Please enter your Gemini API Key in the field above.",
    };
  }

  try {
    const directUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmedKey)}`;
    const directRes = await fetch(directUrl);
    const directData = await directRes.json().catch(() => ({}));

    if (directRes.ok) {
      return {
        success: true,
        message: "Gemini API Key is valid and connected successfully (Direct Edge Mode)!",
        modelUsed: model,
      };
    }

    const errMsg = directData?.error?.message || `HTTP ${directRes.status}: Connection failed`;
    if (errMsg.includes("denied access") || errMsg.includes("PERMISSION_DENIED")) {
      return {
        success: false,
        status: "permission_denied",
        message: "Google AI Studio project access was denied (403 PERMISSION_DENIED). Please create a new API key in a verified Google Cloud project at aistudio.google.com/apikey.",
      };
    }
    if (errMsg.includes("API key not valid") || errMsg.includes("INVALID_ARGUMENT") || directRes.status === 400 || directRes.status === 403) {
      return {
        success: false,
        message: "API key is not valid. Please check your key from Google AI Studio.",
      };
    }

    return {
      success: false,
      message: errMsg,
    };
  } catch (directErr: any) {
    return {
      success: false,
      message: directErr?.message || "Network error: Unable to reach Google Gemini API.",
    };
  }
}

/**
 * Generate stock metadata.
 * First tries backend proxy /api/gemini/metadata.
 * If backend proxy is not reachable (static hosting like Cloudflare Pages dist-only),
 * directly communicates with Google Gemini REST API.
 */
export async function generateStockMetadata(
  params: GenerateMetadataParams
): Promise<GenerateMetadataResult> {
  const cleanBase64 = params.imageBase64.replace(/^data:[^;]+;base64,/, "");

  // 1. Try Backend Proxy
  try {
    const res = await fetch("/api/gemini/metadata", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: params.signal,
      body: JSON.stringify({
        ...params,
        imageBase64: cleanBase64,
      }),
    });

    const contentType = res.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const data = await res.json();
      if (data.success && data.metadata) {
        return {
          success: true,
          metadata: data.metadata,
          modelUsed: data.modelUsed,
        };
      }
      if (data.error) {
        return {
          success: false,
          error: data.error,
        };
      }
    }
  } catch (proxyErr: any) {
    if (proxyErr?.name === "AbortError") throw proxyErr;
  }

  // 2. Direct Client-side Gemini REST API fallback
  const apiKey = params.customApiKey?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is not configured on this host. Please enter your personal Gemini API key in Studio Settings to generate metadata."
    );
  }

  const promptText = `
You are an expert microstock metadata specialist and commercial photography curator.
Analyze this image thoroughly and generate professional, high-converting, compliant stock metadata.

PARAMETERS:
- Target Platform: ${params.targetPlatform || "Universal"} (e.g. Adobe Stock, Shutterstock, Freepik, Vecteezy, Universal)
- Target Context/Theme Keyword: ${params.targetKeyword ? `"${params.targetKeyword}"` : "None specified - derive from actual visual"}
- Target Keyword Count: exactly ${params.keywordCount || 30} keywords (ordered by descending relevance, top 10 being the most powerful)
- Metadata Language: ${params.language || "English"}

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
   - Output exactly ${params.keywordCount || 30} highly relevant keywords.
   - Order strictly by relevance: 1st through 10th keywords MUST be primary, exact visual subject, and core concept.
   - Followed by secondary keywords: style, environment, dominant colors, composition, industry, emotional tone, use cases.
   - NO duplicate keywords, NO trademarks or brand names, NO unverified celebrity names, NO irrelevant trending terms.

4. CATEGORY & CLASSIFICATION:
   - Category (e.g. Business, Technology, Food & Drink, Nature, Architecture, People, Lifestyle, Graphic Resources)
   - Content Type (Photo, Vector, 3D Render, Digital Illustration)
   - Orientation (Horizontal, Vertical, Square)
   - Commercial vs Editorial recommendation (Commercial or Editorial)

5. Return ONLY a valid JSON object matching this schema:
{
  "title": "string",
  "description": "string",
  "keywords": ["string"],
  "category": "string",
  "contentType": "Photo",
  "orientation": "Horizontal",
  "commercialEditorial": "Commercial"
}
`;

  const modelsToTry = [
    params.model || "gemini-3.1-flash-lite",
    ...CLIENT_GEMINI_MODELS.filter((m) => m !== params.model),
  ];

  let lastError: any = null;

  for (const model of modelsToTry) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const reqBody = {
        contents: [
          {
            parts: [
              {
                inline_data: {
                  mime_type: params.mimeType || "image/jpeg",
                  data: cleanBase64,
                },
              },
              {
                text: promptText,
              },
            ],
          },
        ],
        generationConfig: {
          response_mime_type: "application/json",
          temperature: 0.2,
        },
      };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: params.signal,
        body: JSON.stringify(reqBody),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        const errMessage = errJson?.error?.message || `HTTP ${res.status}: ${res.statusText}`;
        console.warn(`[Gemini Direct API] Model ${model} failed:`, errMessage);
        lastError = new Error(errMessage);
        continue;
      }

      const json = await res.json();
      const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error("Empty response from Gemini API");
      }

      // Parse JSON from model output using robust repair
      let parsed: any;
      try {
        parsed = cleanAndParseJSON(rawText);
      } catch {
        parsed = {
          title: "Untitled Stock Asset",
          description: "",
          keywords: [],
        };
      }

      const allKeywords = Array.isArray(parsed.keywords)
        ? parsed.keywords.map((k: any) => String(k).trim()).filter(Boolean)
        : [];

      const metadata: AssetMetadata = {
        assetId: params.assetId || "asset",
        filename: params.filename,
        title: String(parsed.title || "Untitled Stock Asset"),
        description: String(parsed.description || ""),
        keywords: allKeywords,
        primaryKeywords: allKeywords.slice(0, 10),
        secondaryKeywords: allKeywords.slice(10),
        category: String(parsed.category || "General"),
        contentType: String(parsed.contentType || "Photo"),
        orientation: String(parsed.orientation || "Horizontal"),
        commercialEditorial: parsed.commercialEditorial === "Editorial" ? "Editorial" : "Commercial",
      };

      return {
        success: true,
        metadata,
        modelUsed: model,
      };
    } catch (err: any) {
      if (err?.name === "AbortError") throw err;
      lastError = err;
    }
  }

  throw lastError || new Error("Failed to generate metadata using Gemini API.");
}
