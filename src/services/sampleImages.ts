import { AssetItem } from "../types";
import { createImmediateThumbnail } from "./imageProcessing";

// Creates crisp sample cybersecurity & line art icon assets for instant 1-tap testing
export async function generateSampleIcons(): Promise<AssetItem[]> {
  const samples = [
    {
      name: "cybersecurity_shield_padlock.png",
      title: "Cybersecurity Shield with Padlock Line Icon",
      draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = "#000000";
        ctx.fillStyle = "#000000";
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Shield contour
        ctx.beginPath();
        ctx.moveTo(w * 0.5, h * 0.15);
        ctx.lineTo(w * 0.8, h * 0.25);
        ctx.lineTo(w * 0.8, h * 0.55);
        ctx.bezierCurveTo(w * 0.8, h * 0.78, w * 0.5, h * 0.88, w * 0.5, h * 0.88);
        ctx.bezierCurveTo(w * 0.5, h * 0.88, w * 0.2, h * 0.78, w * 0.2, h * 0.55);
        ctx.lineTo(w * 0.2, h * 0.25);
        ctx.closePath();
        ctx.stroke();

        // Padlock body
        ctx.beginPath();
        ctx.roundRect(w * 0.38, h * 0.48, w * 0.24, h * 0.22, 8);
        ctx.fill();

        // Padlock shackle
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.45, w * 0.08, Math.PI, 0, false);
        ctx.stroke();

        // Keyhole negative space
        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.57, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(w * 0.49, h * 0.57, 10, 14);

        // Security circuit ticks
        ctx.lineWidth = 8;
        ctx.strokeStyle = "#000000";
        ctx.beginPath();
        ctx.moveTo(w * 0.1, h * 0.4);
        ctx.lineTo(w * 0.18, h * 0.4);
        ctx.moveTo(w * 0.82, h * 0.4);
        ctx.lineTo(w * 0.9, h * 0.4);
        ctx.moveTo(w * 0.1, h * 0.6);
        ctx.lineTo(w * 0.18, h * 0.6);
        ctx.moveTo(w * 0.82, h * 0.6);
        ctx.lineTo(w * 0.9, h * 0.6);
        ctx.stroke();
      },
    },
    {
      name: "microchip_circuit_security.png",
      title: "Microchip Hardware Security Core Icon",
      draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = "#000000";
        ctx.fillStyle = "#000000";
        ctx.lineWidth = 14;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Central Chip Box
        ctx.beginPath();
        ctx.roundRect(w * 0.28, h * 0.28, w * 0.44, h * 0.44, 12);
        ctx.stroke();

        // Inner Core Box
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.roundRect(w * 0.38, h * 0.38, w * 0.24, h * 0.24, 6);
        ctx.fill();

        // Chip Pins (Top, Bottom, Left, Right)
        ctx.lineWidth = 8;
        const pins = [0.35, 0.45, 0.55, 0.65];
        pins.forEach((pos) => {
          // Top pins
          ctx.beginPath();
          ctx.moveTo(w * pos, h * 0.28);
          ctx.lineTo(w * pos, h * 0.14);
          ctx.stroke();

          // Bottom pins
          ctx.beginPath();
          ctx.moveTo(w * pos, h * 0.72);
          ctx.lineTo(w * pos, h * 0.86);
          ctx.stroke();

          // Left pins
          ctx.beginPath();
          ctx.moveTo(w * 0.28, h * pos);
          ctx.lineTo(w * 0.14, h * pos);
          ctx.stroke();

          // Right pins
          ctx.beginPath();
          ctx.moveTo(w * 0.72, h * pos);
          ctx.lineTo(w * 0.86, h * pos);
          ctx.stroke();
        });
      },
    },
  ];

  const results: AssetItem[] = [];
  const size = 512;

  for (const item of samples) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) continue;

    item.draw(ctx, size, size);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/png")
    );
    if (!blob) continue;

    const file = new File([blob], item.name, { type: "image/png" });
    const { thumbnailUrl, width, height, megapixels } = await createImmediateThumbnail(file);
    const assetId = `sample_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const originalUrl = URL.createObjectURL(file);

    results.push({
      id: assetId,
      filename: item.name,
      fileSize: file.size,
      fileType: "image/png",
      widthOriginal: width,
      heightOriginal: height,
      megapixels,
      thumbnailUrl,
      originalBlob: file,
      originalUrl,
      status: "WAITING",
      createdAt: Date.now(),
      metadata: {
        assetId,
        filename: item.name,
        title: item.title,
        description: `${item.title}. Clean line art vector style outline icon for cybersecurity and technology concepts.`,
        keywords: [
          "icon",
          "cybersecurity",
          "security",
          "line art",
          "vector",
          "black and white",
          "minimalist",
          "technology",
          "shield",
          "protection",
          "digital",
          "hardware",
        ],
        primaryKeywords: ["icon", "cybersecurity", "security"],
        secondaryKeywords: ["line art", "vector", "technology"],
        category: "Technology",
        contentType: "Vector",
        orientation: "Square",
        commercialEditorial: "Commercial",
      },
    });
  }

  return results;
}
