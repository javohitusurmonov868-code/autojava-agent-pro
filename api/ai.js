
const providers = {
  openai: {
    url: "https://api.openai.com/v1/chat/completions",
    key: process.env.OPENAI_API_KEY,
    body: (message) => ({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: message }]
    }),
    read: (data) => data.choices?.[0]?.message?.content
  },
  claude: {
    url: "https://api.anthropic.com/v1/messages",
    key: process.env.ANTHROPIC_API_KEY,
    body: (message) => ({
      model: "claude-3-5-haiku-latest",
      max_tokens: 2000,
      messages: [{ role: "user", content: message }]
    }),
    read: (data) => data.content?.[0]?.text,
    headers: {
      "anthropic-version": "2023-06-01"
    }
  },
  gemini: {
    url: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    key: process.env.GEMINI_API_KEY,
    body: (message) => ({
      contents: [{ parts: [{ text: message }] }]
    }),
    read: (data) =>
      data.candidates?.[0]?.content?.parts?.[0]?.text
  },
  deepseek: {
    url: "https://api.deepseek.com/chat/completions",
    key: process.env.DEEPSEEK_API_KEY,
    body: (message) => ({
      model: "deepseek-chat",
      messages: [{ role: "user", content: message }]
    }),
    read: (data) => data.choices?.[0]?.message?.content
  }
};

function chooseProviders(task = "general") {
  if (task === "code") return ["deepseek", "claude", "openai", "gemini"];
  if (task === "creative") return ["gemini", "openai", "claude", "deepseek"];
  if (task === "analysis") return ["claude", "openai", "deepseek", "gemini"];
  return ["openai", "claude", "gemini", "deepseek"];
}

async function askAI(providerName, message) {
  const p = providers[providerName];
  if (!p?.key) throw new Error("API key missing: " + providerName);

  const headers = {
    "Content-Type": "application/json",
    "Authorization": "Bearer " + p.key,
    ...p.headers
  };

  let url = p.url;

  if (providerName === "gemini") {
    url += "?key=" + encodeURIComponent(p.key);
    delete headers.Authorization;
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(p.body(message))
  });

  if (!response.ok) {
    throw new Error(providerName + " returned HTTP " + response.status);
  }

  const data = await response.json();
  const answer = p.read(data);
  if (!answer) throw new Error("Empty AI response: " + providerName);

  return answer;
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "POST only" });
  }

  const { message, task = "general" } = req.body || {};

  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "Message is required" });
  }

  for (const provider of chooseProviders(task)) {
    try {
      const answer = await askAI(provider, message);
      return res.status(200).json({
        success: true,
        provider,
        answer
      });
    } catch (error) {
      console.error(provider, error.message);
    }
  }

  return res.status(503).json({
    success: false,
    error: "No AI provider is available. Check API keys."
  });
}
