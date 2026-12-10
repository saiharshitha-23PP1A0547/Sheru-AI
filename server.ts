import express from 'express';
import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure PWA icons are copied from generated assets if available
try {
  const iconSrc = path.resolve(__dirname, 'src/assets/images/sheru_ai_icon_1796909667392.jpg');
  const icon192 = path.resolve(__dirname, 'public/icon-192.png');
  const icon512 = path.resolve(__dirname, 'public/icon-512.png');

  if (fs.existsSync(iconSrc)) {
    if (!fs.existsSync(icon192)) fs.copyFileSync(iconSrc, icon192);
    if (!fs.existsSync(icon512)) fs.copyFileSync(iconSrc, icon512);
  }
} catch (e) {
  console.warn('PWA icon sync warning:', e);
}

const app = express();
app.use(express.json({ limit: '10mb' }));

const apiKey = process.env.GEMINI_API_KEY || '';
const ai = new GoogleGenAI({ apiKey });

app.post('/api/chat', async (req, res) => {
  try {
    const { messages, systemInstruction, model, audioBase64, mimeType } = req.body;
    const selectedModel = model || 'gemini-3.5-flash-lite';

    let contents: any[] = [];

    if (audioBase64) {
      contents = [
        {
          role: 'user',
          parts: [
            { text: "Listen to this audio voice message from the user and respond conversationally and concisely." },
            {
              inlineData: {
                mimeType: mimeType || 'audio/webm',
                data: audioBase64
              }
            }
          ]
        }
      ];
    } else {
      contents = (messages || []).map((m: any) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }]
      }));
    }

    const response = await ai.models.generateContent({
      model: selectedModel,
      contents,
      config: {
        systemInstruction: systemInstruction || 'You are Sheru AI, a helpful, futuristic, friendly Android voice assistant with a concise and conversational tone.',
        temperature: 0.7,
      }
    });

    const replyText = response.text || "I'm here, but I couldn't generate a response.";
    res.json({ text: replyText });
  } catch (error: any) {
    console.error('Gemini API Error:', error);
    res.status(500).json({ error: error.message || 'Failed to generate response' });
  }
});

// Vite middleware integration in development
if (process.env.NODE_ENV !== 'production') {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' }
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
