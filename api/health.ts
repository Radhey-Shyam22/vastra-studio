import type { IncomingMessage, ServerResponse } from 'node:http';

interface VercelResponse extends ServerResponse {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
}

export default function handler(_req: IncomingMessage, res: VercelResponse) {
  res.status(200).json({
    ok: true,
    runtime: 'vercel-serverless',
    hasHfToken: Boolean(process.env.HF_TOKEN && process.env.HF_TOKEN.trim().length > 0),
    hasGeminiKey: Boolean(
      process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY.trim().length > 0 &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
    ),
    engines: ['yisol/IDM-VTON', 'franciszzj/Leffa', 'VAST-AI/TripoSG', 'trellis-community/TRELLIS'],
  });
}
