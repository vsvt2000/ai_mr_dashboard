// src/lib/gemini.ts
// VERSION 1 - try this first

export interface AnalysisResult {
  sentiment_breakdown: {
    positive: number;
    neutral: number;
    negative: number;
  };
  themes: string[];
  score: number;
  recommendation: string;
}

export async function analyzeWithGemini(feedback: string): Promise<AnalysisResult> {
  const prompt = `
You are a customer feedback analyst. Analyze the following customer feedback and return ONLY a valid JSON object with no markdown, no explanation, just raw JSON.

Feedback:
${feedback}

Return exactly this structure:
{
  "sentiment_breakdown": { "positive": <number 0-100>, "neutral": <number 0-100>, "negative": <number 0-100> },
  "themes": ["theme1", "theme2", "theme3"],
  "score": <overall sentiment score 0-100>,
  "recommendation": "<one concrete marketing action based on the feedback>"
}

Make sure positive + neutral + negative = 100.
  `;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${process.env.NEXT_PUBLIC_GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    }
  );

  if (!response.ok) {
    const errorBody = await response.json();
    console.error("Gemini error details:", errorBody);
    throw new Error(`Gemini API error: ${response.status}`);
  }

  const data = await response.json();
  const raw: string = data.candidates[0].content.parts[0].text.trim();
  const cleaned = raw.replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned) as AnalysisResult;
}