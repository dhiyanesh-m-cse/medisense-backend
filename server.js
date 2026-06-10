const express = require("express");
const cors = require("cors");
const Anthropic = require("@anthropic-ai/sdk");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3001;

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

app.use(cors({ origin: process.env.FRONTEND_URL || "*" }));
app.use(express.json({ limit: "20mb" }));

// Health check
app.get("/", (req, res) => res.json({ status: "MediSense AI backend running ✅" }));

// Analyze endpoint
app.post("/api/analyze", async (req, res) => {
  try {
    const { imageBase64, imageType, symptoms, age, sex } = req.body;

    const userContent = [];

    if (imageBase64 && imageType) {
      userContent.push({
        type: "image",
        source: { type: "base64", media_type: imageType, data: imageBase64 },
      });
    }

    const prompt = `You are MediSense AI, a medical image analysis assistant. Analyze the following and provide a structured JSON response.

Patient info:${age ? " Age: " + age : ""}${sex ? ", Sex: " + sex : ""}
Symptoms: ${symptoms || "None provided"}
${imageBase64 ? "A medical image has been provided for analysis." : "No image provided — analyze based on symptoms only."}

Respond ONLY with a valid JSON object (no markdown, no extra text) with this exact structure:
{
  "urgency": "emergency" | "urgent" | "safe",
  "urgency_message": "short message about urgency level",
  "urgency_subtitle": "recommended action in one sentence",
  "findings": ["finding 1", "finding 2", "finding 3"],
  "conditions": [
    {"name": "Condition Name", "likelihood": 75},
    {"name": "Condition Name", "likelihood": 45},
    {"name": "Condition Name", "likelihood": 20}
  ],
  "summary": "A 3-4 sentence patient-friendly summary. Use careful non-diagnostic language.",
  "suggested_questions": ["Question 1?", "Question 2?", "Question 3?"]
}`;

    userContent.push({ type: "text", text: prompt });

    const message = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [{ role: "user", content: userContent }],
    });

    const text = message.content.map((b) => b.text || "").join("");
    const clean = text.replace(/```json|```/g, "").trim();
    const result = JSON.parse(clean);

    res.json({ success: true, result });
  } catch (err) {
    console.error("Analyze error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Chat endpoint
app.post("/api/chat", async (req, res) => {
  try {
    const { analysisContext, history, userMessage } = req.body;

    const systemPrompt = `You are MediSense AI assistant. Context from the analysis: ${analysisContext}
Answer the patient's follow-up question clearly, in simple language. Be helpful but always recommend consulting a real doctor for definitive advice. Keep responses concise (2-4 sentences).`;

    const messages = [...(history || []), { role: "user", content: userMessage }];

    const message = await client.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      system: systemPrompt,
      messages,
    });

    const reply = message.content.map((b) => b.text || "").join("");
    res.json({ success: true, reply });
  } catch (err) {
    console.error("Chat error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, () => console.log(`MediSense AI backend running on port ${PORT}`));
