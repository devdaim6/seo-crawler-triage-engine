import * as cheerio from 'cheerio';
import { Readability } from '@mozilla/readability';
import { JSDOM } from 'jsdom';

export interface ParsedData {
  title: string;
  description: string;
  content: string;
  language: string;
  word_count: number;
}

export function parseHtml(html: string, url: string): ParsedData {
  const $ = cheerio.load(html);
  
  // Extract basic metadata
  let title = $('title').text() || $('meta[property="og:title"]').attr('content') || '';
  const description = $('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content') || '';
  const language = $('html').attr('lang') || 'en';

  // Use Readability for clean article extraction
  const doc = new JSDOM(html, { url });
  const reader = new Readability(doc.window.document);
  const article = reader.parse();

  const content = article?.textContent ? article.textContent.trim().replace(/\s+/g, ' ') : $('body').text().trim().replace(/\s+/g, ' ');
  const word_count = content.split(' ').length;
  
  if (!title && article?.title) {
    title = article.title;
  }

  return {
    title,
    description,
    content,
    language,
    word_count
  };
}
