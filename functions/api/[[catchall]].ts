/**
 * Cloudflare Pages Function
 * Handles /api/* routes on Cloudflare Workers edge runtime.
 */

interface Env {
  GEMINI_API_KEY?: string;
  [key: string]: any;
}

export async function onRequest(context: { request: Request; env: Env }): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;

  const corsHeaders = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  // Health check
  if (pathname === "/api/health") {
    return new Response(
      JSON.stringify({
        status: "ok",
        runtime: "cloudflare-pages",
        hasServerApiKey: Boolean(env.GEMINI_API_KEY),
        time: new Date().toISOString(),
      }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      }
    );
  }

  // Test Connection
  if (pathname === "/api/gemini/test-connection" && request.method === "POST") {
    try {
      const body = (await request.json().catch(() => ({}))) as any;
      const apiKey = body.customApiKey?.trim() || env.GEMINI_API_KEY;

      if (!apiKey) {
        return new Response(
          JSON.stringify({
            success: false,
            status: "missing_key",
            message: "No API key configured in environment or provided in request.",
          }),
          {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          }
        );
      }

      // Validate directly with Gemini models endpoint
      const verifyRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
      );
      const verifyData = (await verifyRes.json().catch(() => ({}))) as any;

      if (verifyRes.ok) {
        return new Response(
          JSON.stringify({
            success: true,
            status: "connected",
            modelUsed: body.model || "gemini-3.8-flash",
            message: "Successfully verified Gemini API key via Cloudflare Edge!",
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          }
        );
      }

      const errMsg =
        verifyData?.error?.message || `HTTP ${verifyRes.status}: Connection failed`;
      return new Response(
        JSON.stringify({
          success: false,
          status: "invalid_key",
          message: errMsg,
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    } catch (e: any) {
      return new Response(
        JSON.stringify({
          success: false,
          message: e?.message || "Internal server error on Cloudflare edge",
        }),
        {
          status: 500,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    }
  }

  // Multimodal Metadata Generation
  if (pathname === "/api/gemini/metadata" && request.method === "POST") {
    try {
      const body = (await request.json().catch(() => ({}))) as any;
      const apiKey = body.customApiKey?.trim() || env.GEMINI_API_KEY;

      if (!apiKey) {
        return new Response(
          JSON.stringify({
            error: "No Gemini API key configured. Provide customApiKey or set GEMINI_API_KEY in Cloudflare Pages.",
          }),
          {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          }
        );
      }

      const cleanBase64 = (body.imageBase64 || "").replace(/^data:[^;]+;base64,/, "");
      if (!cleanBase64) {
        return new Response(
          JSON.stringify({ error: "Missing imageBase64 data." }),
          {
            status: 400,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          }
        );
      }

      const model = body.model || "gemini-3.8-flash";
      const promptText = `
Analyze this image and output microstock metadata adhering strictly to this JSON format:
{
  "title": "string (5-12 words descriptive SEO title)",
  "description": "string (1-2 sentences)",
  "keywords": ["string (exact ${body.keywordCount || 30} keywords ordered by relevance)"],
  "category": "string",
  "contentType": "Photo",
  "orientation": "Horizontal",
  "commercialEditorial": "Commercial"
}
Platform: ${body.targetPlatform || "Universal"}.
Language: ${body.language || "English"}.
`;

      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    inline_data: {
                      mime_type: body.mimeType || "image/jpeg",
                      data: cleanBase64,
                    },
                  },
                  { text: promptText },
                ],
              },
            ],
            generationConfig: {
              response_mime_type: "application/json",
              temperature: 0.2,
            },
          }),
        }
      );

      if (!geminiRes.ok) {
        const errJson = (await geminiRes.json().catch(() => ({}))) as any;
        return new Response(
          JSON.stringify({
            error: errJson?.error?.message || `Gemini API HTTP ${geminiRes.status}`,
          }),
          {
            status: geminiRes.status,
            headers: { "Content-Type": "application/json", ...corsHeaders },
          }
        );
      }

      const geminiData = (await geminiRes.json()) as any;
      const rawText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";

      let metadata: any;
      try {
        metadata = JSON.parse(rawText);
      } catch {
        const m = rawText.match(/\{[\s\S]*\}/);
        metadata = m ? JSON.parse(m[0]) : {};
      }

      return new Response(
        JSON.stringify({
          success: true,
          metadata,
          modelUsed: model,
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    } catch (e: any) {
      return new Response(
        JSON.stringify({ error: e?.message || "Internal edge error" }),
        {
          status: 500,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        }
      );
    }
  }

  // AI Image Enhance (ported from server.ts /api/gemini/enhance for Cloudflare Pages)
  // On any failure the client falls back to its local canvas upscale engine,
  // so this route returns { success:false, fallbackToLocal:true } instead of
  // hard-failing.
  if (pathname === "/api/gemini/enhance" && request.method === "POST") {
    try {
      const body = (await request.json().catch(() => ({}))) as any;
      const apiKey = body.customApiKey?.trim() || env.GEMINI_API_KEY;

      if (!apiKey) {
        return new Response(
          JSON.stringify({
            success: false,
            fallbackToLocal: true,
            message: "No Gemini API key configured. Using studio high-precision engine.",
          }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      const cleanBase64 = (body.imageBase64 || "").replace(/^data:[^;]+;base64,/, "");
      if (!cleanBase64) {
        return new Response(JSON.stringify({ error: "Missing imageBase64 data." }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }

      const model = body.model || "gemini-3.1-flash-image";
      const strength = body.strength ?? 60;
      const preservationStrength = body.preservationStrength ?? 85;
      const enhancePrompt = `
Enhance this image for professional stock-quality output.
Preserve the exact original composition, subject identity, object placement, camera angle, crop, perspective, colors, lighting direction, and visual meaning (Preservation Factor: ${preservationStrength}%).
Improve fine detail, edge clarity, texture fidelity, natural sharpness, micro contrast, and clean up compression artifacts, noise, and pixelation (Enhance Factor: ${strength}%).
Do not introduce new objects. Do not remove existing objects. Do not redesign the image. Do not change facial identity. Do not change text. Do not invent details that alter the original image.
Avoid oversharpening, halos, plastic texture, fake skin, excessive HDR, color shifting, or AI artifacts.
The result must look like a clean, crisp, higher-quality version of the EXACT SAME IMAGE.
`;

      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { inline_data: { mime_type: body.mimeType || "image/jpeg", data: cleanBase64 } },
                  { text: enhancePrompt },
                ],
              },
            ],
          }),
        }
      );

      if (!geminiRes.ok) {
        const errJson = (await geminiRes.json().catch(() => ({}))) as any;
        const errStr = String(errJson?.error?.message || `Gemini API HTTP ${geminiRes.status}`);
        const isQuota =
          errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED") || /quota/i.test(errStr);
        return new Response(
          JSON.stringify({
            success: false,
            fallbackToLocal: true,
            quotaExceeded: isQuota,
            message: isQuota
              ? "Gemini Image Enhancement models require paid tier quota. Applied high-precision microstock studio resampling automatically."
              : "Image enhancement model unavailable. Applied high-precision microstock studio resampling automatically.",
          }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      const geminiData = (await geminiRes.json()) as any;
      let enhancedImageBase64: string | null = null;
      let returnedMimeType = "image/png";
      for (const cand of geminiData?.candidates || []) {
        for (const part of cand?.content?.parts || []) {
          if (part?.inlineData?.data) {
            enhancedImageBase64 = part.inlineData.data;
            returnedMimeType = part.inlineData.mimeType || returnedMimeType;
            break;
          }
        }
        if (enhancedImageBase64) break;
      }

      if (!enhancedImageBase64) {
        return new Response(
          JSON.stringify({
            success: false,
            fallbackToLocal: true,
            message: "AI model returned text description instead of image block. Using studio high-precision engine.",
          }),
          { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }

      return new Response(
        JSON.stringify({
          success: true,
          enhancedImage: `data:${returnedMimeType};base64,${enhancedImageBase64}`,
          mimeType: returnedMimeType,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    } catch (e: any) {
      return new Response(
        JSON.stringify({
          success: false,
          fallbackToLocal: true,
          message: "Image enhancement model unavailable. Applied high-precision microstock studio resampling automatically.",
        }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }
  }

  return new Response(
    JSON.stringify({ error: `Route ${pathname} not found on edge functions.` }),
    {
      status: 404,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    }
  );
}
