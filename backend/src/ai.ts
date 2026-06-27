import { Groq } from 'groq-sdk';
import dotenv from 'dotenv';

dotenv.config();

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const USE_LOCAL_AI = process.env.USE_LOCAL_AI === 'true';

let extractor: any = null;
async function getExtractor() {
  if (!extractor) {
    const { pipeline } = await import('@xenova/transformers');
    extractor = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
  }
  return extractor;
}

export async function getEmbeddings(text: string): Promise<number[]> {
  if (!USE_LOCAL_AI && process.env.OPENAI_API_KEY && process.env.OPENAI_API_KEY !== 'your_openai_api_key_here') {
    const res = await fetch('https://api.openai.com/v1/embeddings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        input: text,
        model: 'text-embedding-3-small'
      })
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message || 'OpenAI API error');
    if (!data.data || !data.data[0]) throw new Error('Invalid OpenAI embeddings response');
    return data.data[0].embedding;
  } else {
    try {
      const res = await fetch(`${OLLAMA_URL}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'nomic-embed-text',
          prompt: text
        })
      });
      const data = await res.json();
      if (!data.error && data.embedding) return data.embedding;
    } catch (e) {
      // Fallback to local JS transformers if Ollama is unreachable
    }
  }

  // Fallback to local JS transformers (384 dimensions)
  const extract = await getExtractor();
  const output = await extract(text, { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}

export interface AIAnalysis {
  category: string;
  summary: string;
  quality_score: number;
  search_intent: string;
  eeat_score: number;
  ai_recommendations: string[];
}

export async function categorizeAndSummarize(text: string): Promise<AIAnalysis> {
  const prompt = `You are an expert SEO and AI analyst for a link indexing system. Analyze the following webpage text.

Return exactly this JSON format:
{
  "category": "Tech" (choose best fit: Tech, Business, Health, Sports, Politics, Entertainment, Other),
  "summary": "2-3 sentences max.",
  "quality_score": 0.0 to 1.0 (overall content quality),
  "search_intent": "Informational", (choose: Informational, Transactional, Navigational, Commercial),
  "eeat_score": 0 to 100 (evaluate Experience, Expertise, Authoritativeness, Trustworthiness),
  "ai_recommendations": ["Recommendation 1", "Recommendation 2", "Recommendation 3"] (specific content gaps or improvements)
}

Text:
${text.slice(0, 4000)}
`;

  try {
    let jsonResponse = '';
    
    if (USE_LOCAL_AI) {
      const res = await fetch(`${OLLAMA_URL}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen2.5',
          prompt: prompt,
          stream: false,
          format: 'json'
        })
      });
      const data = await res.json();
      jsonResponse = data.response;
    } else {
      const completion = await groq.chat.completions.create({
        messages: [{ role: 'user', content: prompt }],
        model: 'llama-3.1-8b-instant',
        response_format: { type: 'json_object' }
      });
      jsonResponse = completion.choices[0]?.message?.content || '{}';
    }

    return JSON.parse(jsonResponse);
  } catch (error) {
    console.error('Error in categorizeAndSummarize:', error);
    return { 
      category: 'Other', 
      summary: 'Error generating summary.', 
      quality_score: 0.5,
      search_intent: 'Unknown',
      eeat_score: 50,
      ai_recommendations: ['AI analysis failed']
    };
  }
}

export async function explainError(url: string, errorString: string): Promise<{ friendly_name: string; suggested_solution: string }> {
  const prompt = `You are an expert web scraping and SEO debugging assistant.
A background worker encountered an error while trying to process the following URL:
URL: ${url}
Raw Error: ${errorString}

Your task is to analyze the error and provide:
1. "friendly_name": A short, human-readable name for the error (e.g., "Content Too Short", "Website Timeout", "Access Denied (403)"). Max 5 words.
2. "suggested_solution": A single, actionable sentence suggesting how the user can fix or avoid this issue (e.g., "Try pointing the indexer to a blog post with more text." or "Check if the target website is blocking automated bots.").

Provide the response strictly as a JSON object with keys: friendly_name, suggested_solution.`;

  try {
    let jsonResponse = '';
    
    if (USE_LOCAL_AI) {
      const res = await fetch(`${OLLAMA_URL}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'qwen2.5',
          prompt: prompt,
          stream: false,
          format: 'json'
        })
      });
      const data = await res.json();
      jsonResponse = data.response;
    } else {
      const completion = await groq.chat.completions.create({
        messages: [{ role: 'user', content: prompt }],
        model: 'llama-3.1-8b-instant',
        response_format: { type: 'json_object' }
      });
      jsonResponse = completion.choices[0]?.message?.content || '{}';
    }

    return JSON.parse(jsonResponse);
  } catch (error) {
    console.error('Error in explainError:', error);
    return {
      friendly_name: errorString || 'Unknown Error',
      suggested_solution: 'No AI solution could be generated.'
    };
  }
}
