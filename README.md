<div align="center">
  <br />
  <h1 align="center">SEO Crawler & E-E-A-T Triage Engine</h1>
  <p align="center">
    <strong>An automated pipeline to crawl, analyze (E-E-A-T), and triage URLs for Google Indexing. Built for enterprise growth teams and SEO agencies.</strong>
  </p>

  <p align="center">
    <img src="https://img.shields.io/badge/Next.js-black?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js" />
    <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
    <img src="https://img.shields.io/badge/PostgreSQL-316192?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
    <img src="https://img.shields.io/badge/Redis-DC382D?style=for-the-badge&logo=redis&logoColor=white" alt="Redis" />
    <img src="https://img.shields.io/badge/AI-Groq%20%7C%20Ollama-blue?style=for-the-badge" alt="AI Powered" />
    <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="License MIT" />
  </p>

  <br />
  <img src="assets/LiveOps.png" alt="Live Ops Dashboard" width="800" style="border-radius: 8px; border: 1px solid #44474a;" />
  <br />

</div>

<br />

> **⚠️ RESPONSIBLE USE DISCLAIMER:** This software is an automated web scraping tool. Users are solely responsible for ensuring that their use complies with the Terms of Service and `robots.txt` directives of any target websites. Do not use this tool for malicious purposes or to overwhelm third-party servers.

## Executive Summary

**SEO Crawler & E-E-A-T Triage Engine** is a professional-grade, self-hosted web scraper designed to help you solve the hardest part of modern SEO: preparing high-quality pages for Google indexing. It operates as an automated background pipeline that fetches URLs, parses DOM content, runs technical SEO audits via Google PageSpeed Insights, and utilizes Large Language Models to extract meaning, category, and value from every page.

Instead of blindly submitting thousands of URLs to Google, teams provide a list of URLs to this engine. The built-in AI (powered by Groq or local Ollama) categorizes the content, deduces the user's Search Intent, and evaluates the page against Google's E-E-A-T (Experience, Expertise, Authoritativeness, Trustworthiness) guidelines. 

Every scraped page is then converted into dense vector embeddings locally and stored in PostgreSQL (`pgvector`), turning your entire crawl history into a queryable Semantic Search Engine.

---

## Core Value Proposition

### 1. Pre-Indexing E-E-A-T Triage
**Use Case:** Preventing "Crawled - Currently Not Indexed" errors in Google Search Console.
Google often refuses to index low-quality pages. The built-in AI engine reads the extracted content and instantly provides an AI-assisted E-E-A-T score, categorizes the niche, and explicitly labels the Search Intent. **Note:** *This AI-generated score does not guarantee indexing outcomes, but acts as a powerful triage tool to help you prioritize which pages are actually worth submitting, and flag thin pages that need fixing first.*

<img src="assets/SEO.png" alt="E-E-A-T Triage Analysis" width="800" style="border-radius: 8px; border: 1px solid #44474a; margin-top: 10px; margin-bottom: 20px;" />

### 2. Semantic Search via Vector Database
**Use Case:** Content teams mapping topical authority.
Using `@xenova/transformers`, the system generates dense vector embeddings for every crawled page locally, requiring zero API costs. Using `pgvector`, you can search your database for concepts and meanings (e.g., "articles about sustainable finance") rather than relying on exact keyword matching.

<img src="assets/SemanticSearch.png" alt="Semantic Vector Search" width="800" style="border-radius: 8px; border: 1px solid #44474a; margin-top: 10px; margin-bottom: 20px;" />

### 3. AI-Driven Error Troubleshooting
**Use Case:** Data engineering teams managing large-scale crawls.
Web scraping is notoriously fragile. When a URL fails due to timeouts, bot blocks, or insufficient content, the system intercepts the raw stack trace. The AI analyzes the failure and renders a human-readable explanation and an actionable solution directly on the dashboard.

### 4. Granular Real-Time Streaming
**Use Case:** Technical SEOs monitoring active jobs.
The dashboard utilizes Server-Sent Events (SSE) to stream millisecond-level progress. Users can visually monitor batches moving through Fetching, DOM Audit, AI Scan, and Database Storage phases in real-time.

### 5. Polite Crawling (Domain Throttling)
**Use Case:** High-volume enterprise scraping.
Our background worker utilizes Redis-backed domain throttling. It continuously processes URLs in parallel but strictly limits requests to the same domain to a polite interval. This ensures maximum throughput across multiple domains while preventing IP bans.

### 6. Agency-Ready Workspaces
**Use Case:** B2B SEO workflows.
Manage data cleanly by grouping crawls into isolated "Client Workspaces". View dedicated analytics dashboards for each client, and export the AI-enriched data to CSV with a single click for immediate stakeholder delivery.

---

## AI Engine Comparison: Groq vs Ollama

This tool supports both cloud-based (Groq) and local (Ollama) AI engines for E-E-A-T and Search Intent analysis.

| Feature | ⚡ Groq (Cloud - Recommended) | 🖥 Ollama (Local) |
| :--- | :--- | :--- |
| **Cost** | Free Tier Available | 100% Free |
| **Speed** | Near-instant (~800 tokens/sec) | Dependent on local hardware |
| **Hardware Required** | None | Min 8GB RAM (16GB+ or GPU recommended) |
| **Rate Limits** | **30 RPM, 14.4k RPD, 30k TPM** (Free Tier) | Unlimited (Hardware constrained) |
| **Setup Complexity**| Very Low (Just add API key) | Medium (Requires installing Ollama) |
| **Best For** | Fast, high-volume audits within rate limits | Unlimited processing with strict data privacy |

---

## Installation & Deployment

The easiest way to initialize the application is using the provided Docker Compose configuration, which builds and networks the entire stack automatically.

### Prerequisites
* [Docker Desktop](https://www.docker.com/products/docker-desktop/) or Docker Engine installed on the host machine.

### Local Setup (Docker - Recommended)

1. **Clone the repository:**
   ```bash
   git clone https://github.com/devdaim6/seo-crawler-triage-engine.git
   cd seo-crawler-triage-engine
   ```

2. **Configure the environment:**
   ```bash
   cp .env.example .env
   ```
   Open the `.env` file and add your [Groq API Key](https://console.groq.com/keys) to enable E-E-A-T analysis.

3. **Initialize the stack:**
   ```bash
   docker-compose up -d --build
   ```

4. **Access the Dashboard:**
   Navigate to **http://localhost:3000** in your web browser. The backend API is exposed on port `3001`.

### Manual Setup (Without Docker)

If you prefer to run the application manually without Docker, you will need Node.js (v20+), PostgreSQL (with the `pgvector` extension installed), and a running Redis instance.

1. **Clone the repository & configure environment:**
   ```bash
   git clone https://github.com/devdaim6/seo-crawler-triage-engine.git
   cd seo-crawler-triage-engine
   cp .env.example .env
   ```
   *Edit `.env` to point `DATABASE_URL` and `REDIS_URL` to your local instances.*

2. **Start the Backend:**
   ```bash
   cd backend
   npm install
   npm start
   ```
   *Note: The backend runs on port `3001` and automatically applies database schemas on startup.*

3. **Start the Frontend:**
   ```bash
   cd ../frontend
   npm install
   npm run dev
   ```
   *The frontend will be accessible at **http://localhost:3000**.*

---

## Security Configuration

> **🚨 CRITICAL WARNING:** If you deploy this tool to a public cloud provider (AWS, DigitalOcean, Heroku) **without** setting an `ADMIN_PASSWORD`, your dashboard will be completely open to the internet. Anyone who finds your IP address can submit thousands of URLs, which will rapidly consume your Groq API quota and bloat your database. **Always set an `ADMIN_PASSWORD` in production.**

Set the `ADMIN_PASSWORD` variable in the `.env` file prior to deployment. When this variable is detected, the backend API restricts access, and the frontend dashboard will prompt for authentication upon initial load. For local, isolated development, this variable can remain unset.

---

## Contributing

Contributions are welcomed and encouraged. 

1. Fork the Project
2. Create your Feature Branch (`git checkout -b feature/OptimizationFeature`)
3. Commit your Changes (`git commit -m 'Implement OptimizationFeature'`)
4. Push to the Branch (`git push origin feature/OptimizationFeature`)
5. Open a Pull Request

## License

Distributed under the MIT License. See `LICENSE` for more information.
