import type { Express } from 'express';
import { requireFirebaseAuth, verifyAppCheck } from '../middleware/auth.ts';
import { getAudioGenAI } from '../lib/inference.ts';
import { normalizeVoiceName } from '../../src/lib/personaIdentity.ts';

export function registerTtsRoutes(app: Express) {
  // Text-to-Speech Route using Gemini 3.8 Flash Lite TTS via Interactions API (v1beta)
  app.post('/api/gemini/tts', requireFirebaseAuth, verifyAppCheck, async (req, res) => {
    try {
      const { text, voiceName = 'Aoede', voiceStyle } = req.body as {
        text?: string;
        voiceName?: string;
        voiceStyle?: string;
      };
      if (!text || !String(text).trim()) {
        return res.status(400).json({ error: 'Text is required for speech synthesis.' });
      }

      const audioAi = getAudioGenAI();
      if (!audioAi) {
        return res.json({ audio: null, available: false, notice: 'Gemini API key not configured on server.' });
      }

      const safeVoice = normalizeVoiceName(voiceName);
      const cleanText = String(text).trim().slice(0, 1200);
      const style = typeof voiceStyle === 'string' && voiceStyle.trim() ? voiceStyle.trim().slice(0, 240) : undefined;

      const interaction = await (audioAi.interactions as unknown as {
        create: (params: Record<string, unknown>) => Promise<{ output_audio?: string; outputs?: Array<{ type?: string; data?: string; mime_type?: string }> }>;
      }).create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text: cleanText,
            ...(style ? { annotations: [{ type: 'speech_metadata', style }] } : {}),
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [{ language: 'en-US', voice: safeVoice }],
        },
        store: false,
      });

      const audioBase64 =
        interaction.output_audio ||
        interaction.outputs?.find((o) => o.type === 'audio' && typeof o.data === 'string')?.data;

      if (audioBase64) {
        return res.json({
          audio: audioBase64,
          mimeType: 'audio/wav',
          voiceName: safeVoice,
          available: true,
        });
      }

      return res.status(500).json({ error: 'No audio output returned by Gemini TTS' });
    } catch (error) {
      console.error('Error in /api/gemini/tts:', error);
      return res.status(500).json({
        error: error instanceof Error ? error.message : 'TTS generation error',
      });
    }
  });
}
