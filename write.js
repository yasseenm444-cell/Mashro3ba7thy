// Vercel serverless function: POST /api/write
// Needs the environment variable GEMINI_API_KEY (set it in Vercel > Settings > Environment Variables).
// Optional: GEMINI_MODEL (default: gemini-2.5-flash)

const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

function buildPrompt(b) {
  const isEn = b.subject === "إنجليزي";
  const angles = Array.isArray(b.angles) ? b.angles : [];
  const words = Math.max(100, Math.min(1500, parseInt(b.words, 10) || 500));
  const lang = isEn ? "English" : "Arabic (Modern Standard, clear and formal)";

  const common = [
    `You are helping an Egyptian secondary-school (Baccalaureate) student group write a school research project.`,
    `Subject: ${b.subject}. Research topic: ${b.topic}.`,
    `Curriculum book: ${b.book}. Book units: ${b.units}.`,
    b.extra ? `Extra points from the students: ${b.extra}.` : "",
    `Research sections (one per student): ${angles.map((a, i) => `${i + 1}) ${a}`).join(" | ")}.`,
    `Write in ${lang}.`,
    `Rules: plain paragraphs only, separated by a blank line. No headings, no markdown, no bullet points, no numbering, no tables.`,
    `Never include any web links or URLs. If you cite a source, cite only the book title by name (for example the curriculum book above), never a link and never an invented page number.`,
    `Do not repeat ideas, sentences or examples. Be accurate; do not invent facts, dates, names or statistics.`,
    `Target length: about ${words} words.`
  ].filter(Boolean).join("\n");

  if (b.part === "intro") {
    return `${common}\n\nTask: write only the INTRODUCTION of the research: define the topic, why it matters, the research question, and briefly preview the sections. Do not write conclusions.`;
  }
  if (b.part === "conclusion") {
    return `${common}\n\nTask: write only the CONCLUSION: summarize the main findings of all sections, answer the research question, and end with a brief recommendation. Do not introduce new topics.`;
  }
  if (b.part === "expand") {
    const i = parseInt(b.index, 10) || 0;
    return `${common}\n\nTask: write ADDITIONAL deeper content for the section: "${angles[i] || b.topic}". It will be appended after the text below, so continue with NEW points, examples and analysis only; do not repeat anything from it.\n\nExisting beginning of the section:\n${b.existingSummary || ""}`;
  }
  const i = parseInt(b.index, 10) || 0;
  return `${common}\n\nTask: write the full body of THIS section only: "${angles[i] || b.topic}". Stay strictly within this angle (the other angles are covered by other students). Do not write an introduction or a conclusion for the whole research.`;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    return res.status(500).json({ error: "مفتاح GEMINI_API_KEY مش متظبط على السيرفر." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (e) { body = null; }
  }
  if (!body || !body.topic || !body.part) {
    return res.status(400).json({ error: "طلب غير صالح." });
  }

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: buildPrompt(body) }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 4096 }
        })
      }
    );
    const j = await r.json().catch(() => ({}));
    if (r.status === 429) {
      return res.status(429).json({ error: "تم الوصول لحد الاستخدام المجاني لـ Gemini، جرّب بعد دقيقة." });
    }
    if (!r.ok) {
      const msg = (j.error && j.error.message) || ("Gemini error " + r.status);
      return res.status(502).json({ error: msg });
    }
    const text = (((j.candidates || [])[0] || {}).content || {}).parts;
    const out = Array.isArray(text) ? text.map(p => p.text || "").join("").trim() : "";
    if (!out) return res.status(502).json({ error: "Gemini رجّع رد فاضي، جرّب تاني." });
    return res.status(200).json({ text: out });
  } catch (e) {
    return res.status(500).json({ error: "حصل خطأ في الاتصال بـ Gemini." });
  }
};
