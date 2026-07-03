import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Increase payload limit for base64 image uploads
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ limit: "15mb", extended: true }));

// Initialize Gemini API client lazily
let aiClient: GoogleGenAI | null = null;
function getAiClient() {
  if (!aiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      console.warn("WARNING: GEMINI_API_KEY environment variable is not set. AI extraction will be unavailable.");
      return null;
    }
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", time: new Date().toISOString() });
});

// AI extraction endpoint
app.post("/api/extract", async (req, res) => {
  try {
    const { file, mimeType } = req.body;
    if (!file) {
      return res.status(400).json({ error: "No file content provided" });
    }

    const ai = getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: "AI service is currently unconfigured. Please configure GEMINI_API_KEY in the Secrets panel."
      });
    }

    // Extract base64 part if it contains the data: prefix
    let base64Data = file;
    if (file.includes("base64,")) {
      base64Data = file.split("base64,")[1];
    }

    const systemInstruction = `You are an expert AI Invoice Extractor. Analyze the provided invoice/receipt image or PDF and extract the details in JSON format.
If a field is missing, set it to "".
If you are not highly confident about an extracted field (less than 85% certain), mark its confidence in the "confidence" map as false, otherwise true.
For numeric fields (quantity, unitPrice, total, tax, grandTotal), if missing, set them to 0 or null.
Map the invoice products to one of these categories: Grocery, Electronics, Medicine, Fashion, Stationery, Restaurant, Household, Others.
The returned JSON must match this structure exactly:
{
  "shopName": string,
  "invoiceNumber": string,
  "customerName": string,
  "date": string (format: YYYY-MM-DD),
  "time": string (format: HH:MM),
  "gstNumber": string,
  "paymentMethod": string,
  "productName": string (main product or short summary of items),
  "brand": string (brand or company of the main product),
  "quantity": number,
  "unitPrice": number,
  "total": number,
  "tax": number,
  "grandTotal": number,
  "category": string (one of the allowed categories),
  "confidence": {
    "shopName": boolean,
    "invoiceNumber": boolean,
    "customerName": boolean,
    "date": boolean,
    "time": boolean,
    "gstNumber": boolean,
    "paymentMethod": boolean,
    "productName": boolean,
    "brand": boolean,
    "quantity": boolean,
    "unitPrice": boolean,
    "total": boolean,
    "tax": boolean,
    "grandTotal": boolean,
    "category": boolean
  }
}`;

    console.log(`Sending image (${mimeType}) to Gemini API for extraction...`);
    
    // Call the recommended model gemini-2.5-flash
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType: mimeType || "image/jpeg"
          }
        },
        "Extract the invoice/receipt details according to the instructions. Respond ONLY with the JSON object."
      ],
      config: {
        systemInstruction,
        responseMimeType: "application/json"
      }
    });

    const text = response.text || "";
    console.log("Raw response from Gemini API received.");

    // Parse output JSON
    let result;
    try {
      result = JSON.parse(text.trim());
    } catch (parseErr) {
      console.error("Failed to parse Gemini response as JSON. Raw text:", text);
      // Fallback: try to clean markdown backticks
      const cleanedText = text.replace(/```json/g, "").replace(/```/g, "").trim();
      result = JSON.parse(cleanedText);
    }

    res.json(result);
  } catch (error: any) {
    console.error("Error during AI invoice extraction:", error);
    res.status(500).json({ error: error?.message || "An unexpected error occurred during extraction" });
  }
});

// Vite middleware setup or production static file hosting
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
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
