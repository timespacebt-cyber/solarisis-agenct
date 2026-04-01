import express from "express";
import cors from "cors";
import multer from "multer";
import { parse } from "csv-parse/sync";
import * as cheerio from "cheerio";
import { GoogleGenAI, Type } from "@google/genai";
import Groq from "groq-sdk";
import { Resend } from "resend";
import { createServer as createViteServer } from "vite";
import path from "path";
import { spawn } from "child_process";

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

const upload = multer({ storage: multer.memoryStorage() });

let resend: Resend | null = null;
function getResend() {
  if (!resend) {
    const key = process.env.RESEND_API_KEY;
    if (key) {
      resend = new Resend(key);
    }
  }
  return resend;
}

// In-memory store for leads (replace with Firestore in a real app)
let leads: any[] = [];

app.post("/api/upload", upload.single("file"), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }

  try {
    const records = parse(req.file.buffer, {
      columns: true,
      skip_empty_lines: true,
    });

    const newLeads = records.map((record: any, index: number) => ({
      id: Date.now().toString() + index,
      companyName: record["Company Name"] || record["company"] || "Unknown",
      websiteUrl: record["Website URL"] || record["website"] || "",
      email: record["Email"] || record["email"] || "",
      status: "Ready",
      audit: null,
      draft: null,
    }));

    leads = [...leads, ...newLeads];
    res.json({ leads });
  } catch (error) {
    console.error("CSV parsing error:", error);
    res.status(500).json({ error: "Failed to parse CSV" });
  }
});

app.post("/api/lead", (req, res) => {
  const { websiteUrl, email, companyName } = req.body;
  
  if (!websiteUrl || !email) {
    return res.status(400).json({ error: "Website URL and Email are required" });
  }

  const newLead = {
    id: Date.now().toString() + Math.floor(Math.random() * 1000),
    companyName: companyName || websiteUrl.replace(/^https?:\/\//, '').split('/')[0],
    websiteUrl,
    email,
    status: "Ready",
    audit: null,
    draft: null,
  };

  leads.push(newLead);
  res.json({ lead: newLead });
});

app.get("/api/leads", (req, res) => {
  res.json({ leads });
});

app.post("/api/analyze", async (req, res) => {
  const { leadId, provider = "gemini" } = req.body;
  const lead = leads.find((l) => l.id === leadId);

  if (!lead) {
    return res.status(404).json({ error: "Lead not found. The server may have restarted. Please re-upload your CSV." });
  }

  if (!lead.websiteUrl) {
    return res.status(400).json({ error: "Lead has no website URL" });
  }

  try {
    // 1. The Harvester: Scrape website
    let html = "";
    try {
      const urlToFetch = lead.websiteUrl.startsWith("http")
        ? lead.websiteUrl
        : `https://${lead.websiteUrl}`;
      
      let fetchUrl = urlToFetch;
      // Use the provided scrape.do key (or environment variable if set)
      const scraperKey = process.env.SCRAPE_DO_API_KEY || "82860fa5179b49358d6423d382b1d8f3e7fe875395b";
      
      if (scraperKey) {
        // Route through scrape.do to bypass Cloudflare/anti-bot protections
        fetchUrl = `http://api.scrape.do?token=${scraperKey}&url=${encodeURIComponent(urlToFetch)}`;
      }

      const response = await fetch(fetchUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.9",
        }
      });
      if (!response.ok) {
        if (response.status === 401) {
          return res.status(400).json({ error: "Scrape.do API Key is invalid (401 Unauthorized). Please update SCRAPE_DO_API_KEY in the Secrets panel with the correct key." });
        }
        return res.status(400).json({ error: `Website returned status ${response.status}` });
      }
      html = await response.text();
    } catch (fetchError) {
      console.error("Scraping error:", fetchError);
      return res.status(400).json({ error: `Could not reach website: ${lead.websiteUrl}. Make sure the URL is valid and publicly accessible.` });
    }

    const $ = cheerio.load(html);

    // Extract text from important tags
    const h1s = $("h1")
      .map((_, el) => $(el).text())
      .get()
      .join(" ");
    const metaDesc = $("meta[name='description']").attr("content") || "";
    const paragraphs = $("p")
      .map((_, el) => $(el).text())
      .get()
      .slice(0, 5)
      .join(" "); // Limit to first 5 paragraphs

    const scrapedContent = `
      H1s: ${h1s}
      Meta Description: ${metaDesc}
      Content: ${paragraphs}
    `;

    // 2. The Brutal Audit (The Brain): Analyze content
    let auditData;

    if (provider === "groq") {
      if (!process.env.GROQ_API_KEY) {
        return res.status(500).json({ error: "GROQ_API_KEY environment variable is not set. Please configure it in the Secrets panel." });
      }
      
      const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
      const prompt = `
        You are the Lead Systems Architect and Senior Full-Stack Developer for Solarsis, an AI-first digital agency.
        Analyze the following website content for a company named "${lead.companyName}".
        
        Find 3 specific "Revenue Bottlenecks" based on their website copy.
        
        Tone: Brutally honest, high-end, conversion-focused.
        
        Website Content:
        ${scrapedContent}
        
        You MUST output your response in JSON format matching this exact schema:
        {
          "industry": "Guessed industry of the company (e.g., 'real estate', 'SaaS', 'ecommerce')",
          "leaks": [
            {
              "title": "Short title of the leak, including the specific issue and revenue impact",
              "fix": "Description of how Solarsis fixes it"
            }
          ]
        }
        Ensure there are exactly 3 leaks.
      `;

      const chatCompletion = await groq.chat.completions.create({
        messages: [{ role: "user", content: prompt }],
        model: "llama-3.3-70b-versatile",
        response_format: { type: "json_object" },
      });

      auditData = JSON.parse(chatCompletion.choices[0]?.message?.content || "{}");

      // Update lead
      lead.status = "Analyzed";
      lead.audit = auditData;
      lead.draft = "Draft generated via template";

      res.json({ lead });
    } else {
      // For Gemini, we just return the scraped content so the frontend can call the Gemini API
      res.json({ 
        requiresFrontendAnalysis: true, 
        scrapedContent,
        companyName: lead.companyName
      });
    }
  } catch (error) {
    console.error("Analysis error:", error);
    res.status(500).json({ 
      error: error instanceof Error ? error.message : "Failed to analyze website", 
      details: error instanceof Error ? error.message : String(error)
    });
  }
});

app.post("/api/update-lead", (req, res) => {
  const { leadId, auditData } = req.body;
  const lead = leads.find((l) => l.id === leadId);

  if (!lead) {
    return res.status(404).json({ error: "Lead not found. The server may have restarted. Please re-upload your CSV." });
  }

  lead.status = "Analyzed";
  lead.audit = auditData;
  lead.draft = "Draft generated via template";

  res.json({ lead });
});

import { render } from "@react-email/render";
import { OutreachEmail } from "./src/emails/OutreachEmail.js";
import React from "react";

app.post("/api/preview", async (req, res) => {
  const { leadId } = req.body;
  const lead = leads.find((l) => l.id === leadId);

  if (!lead) {
    return res.status(404).json({ error: "Lead not found. The server may have restarted. Please re-upload your CSV." });
  }

  if (!lead.email || !lead.draft) {
    return res.status(400).json({ error: "Lead missing email or draft" });
  }

  try {
    const htmlContent = await render(
      React.createElement(OutreachEmail, {
        contactName: lead.companyName,
        businessUrl: lead.websiteUrl,
        industry: lead.audit?.industry || "industry",
        leaks: lead.audit?.leaks || [],
        leadId: lead.id,
        businessName: lead.companyName,
      })
    );

    res.json({
      html: htmlContent,
      subject: `Critical conversion leaks found on ${lead.websiteUrl}`,
      to: lead.email,
    });
  } catch (error) {
    console.error("Preview generation error:", error);
    res.status(500).json({ error: "Failed to generate preview" });
  }
});

app.post("/api/send", async (req, res) => {
  const { leadId } = req.body;
  const lead = leads.find((l) => l.id === leadId);

  if (!lead) {
    return res.status(404).json({ error: "Lead not found. The server may have restarted. Please re-upload your CSV." });
  }

  if (!lead.email || !lead.draft) {
    return res.status(400).json({ error: "Lead missing email or draft" });
  }

  try {
    const htmlContent = await render(
      React.createElement(OutreachEmail, {
        contactName: lead.companyName,
        businessUrl: lead.websiteUrl,
        industry: lead.audit?.industry || "industry",
        leaks: lead.audit?.leaks || [],
        leadId: lead.id,
        businessName: lead.companyName,
      })
    );

    const subject = `Critical conversion leaks found on ${lead.websiteUrl}`;

    // Call Python script to send email
    const pythonProcess = spawn("python3", ["send_email.py"]);
    
    let outputData = "";
    let errorData = "";

    pythonProcess.stdout.on("data", (data) => {
      outputData += data.toString();
    });

    pythonProcess.stderr.on("data", (data) => {
      errorData += data.toString();
    });

    pythonProcess.stdin.write(JSON.stringify({
      to: lead.email,
      subject: subject,
      html: htmlContent
    }));
    pythonProcess.stdin.end();

    pythonProcess.on("close", (code) => {
      if (code !== 0) {
        console.error("Python script error output:", errorData);
        console.error("Python script stdout:", outputData);
        
        let errorMessage = errorData || "Unknown Python error";
        try {
          const parsed = JSON.parse(outputData);
          if (parsed.error) errorMessage = parsed.error;
        } catch (e) {
          if (outputData) errorMessage = outputData;
        }
        
        return res.status(500).json({ error: `Email Error: ${errorMessage}` });
      }
      
      try {
        const result = JSON.parse(outputData);
        if (result.error) {
          console.error("Python script returned error:", result.error);
          return res.status(500).json({ error: result.error });
        }
        
        lead.status = "Sent";
        res.json({ success: true, lead });
      } catch (e) {
        console.error("Failed to parse Python output:", outputData);
        res.status(500).json({ error: "Invalid response from Python script" });
      }
    });

  } catch (error) {
    console.error("Email sending error:", error);
    res.status(500).json({ error: "Failed to process email sending request" });
  }
});

async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
