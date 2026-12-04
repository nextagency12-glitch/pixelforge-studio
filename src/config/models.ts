export interface ModelOption {
  id: string;
  name: string;
  description: string;
  type: "text_multimodal" | "image_generation";
  isDefault?: boolean;
}

export const GEMINI_MODELS = {
  FLASH_LITE: "gemini-3.1-flash-lite",
  FLASH_35_LITE: "gemini-3.5-flash-lite",
  FLASH_35: "gemini-3.5-flash",
  FLASH_38: "gemini-3.8-flash",
  FLASH_LATEST: "gemini-flash-latest",
  PRO: "gemini-3.1-pro-preview",
  IMAGE: "gemini-3.1-flash-image",
};

export const CENTRAL_MODELS = {
  // Multimodal understanding & metadata generation models
  defaultMetadataModel: "gemini-3.1-flash-lite",
  fallbackMetadataModel: "gemini-3.5-flash-lite",

  // Image editing / enhancement models
  defaultImageModel: "gemini-3.1-flash-image",
  fallbackImageModel: "gemini-3.1-flash-lite-image",

  // Model list for settings selector
  metadataModels: [
    {
      id: "gemini-3.1-flash-lite",
      name: "Gemini 3.1 Flash Lite (Recommended - High Quota)",
      description: "Fastest response, generous free-tier quota, and high uptime for batch metadata generation",
      type: "text_multimodal",
      isDefault: true,
    },
    {
      id: "gemini-3.5-flash-lite",
      name: "Gemini 3.5 Flash Lite",
      description: "High efficiency vision model with extensive free-tier rate limits",
      type: "text_multimodal",
    },
    {
      id: "gemini-3.5-flash",
      name: "Gemini 3.5 Flash",
      description: "Balanced reasoning and visual detail description",
      type: "text_multimodal",
    },
    {
      id: "gemini-3.8-flash",
      name: "Gemini 3.8 Flash (Limit: 20 req/day on Free Tier)",
      description: "Advanced multimodal reasoning (Free tier has 20 requests/day per project limit)",
      type: "text_multimodal",
    },
    {
      id: "gemini-flash-latest",
      name: "Gemini Flash Latest",
      description: "Points to newest stable Flash release",
      type: "text_multimodal",
    },
    {
      id: "gemini-3.1-pro-preview",
      name: "Gemini 3.1 Pro Preview (Paid Billing Only)",
      description: "Complex reasoning (Limit: 0 on free tier; requires paid Google AI Studio billing)",
      type: "text_multimodal",
    },
  ] as ModelOption[],

  imageModels: [
    {
      id: "gemini-3.1-flash-image",
      name: "Gemini 3.1 Flash Image (High Quality)",
      description: "Supports 1K-4K resolution and sharp edge fidelity enhancement",
      type: "image_generation",
      isDefault: true,
    },
    {
      id: "gemini-3.1-flash-lite-image",
      name: "Gemini 3.1 Flash Lite Image",
      description: "Fastest turnaround for rapid preview enhancement",
      type: "image_generation",
    },
    {
      id: "gemini-3-pro-image",
      name: "Gemini 3 Pro Image",
      description: "Ultra high-fidelity photo generation and editing",
      type: "image_generation",
    },
  ] as ModelOption[],
};
