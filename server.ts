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
import fs from "fs";
import nodemailer from "nodemailer";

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

app.post("/api/upload", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file uploaded" });
  }
  
  const userId = req.body.userId;
  if (!userId) {
    return res.status(400).json({ error: "User ID is required" });
  }

  try {
    const records = parse(req.file.buffer, {
      columns: true,
      skip_empty_lines: true,
      bom: true,
      trim: true,
    });

    const newLeads = [];
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      
      // Normalize keys to lowercase and trim spaces for robust matching
      const normalizedRecord: Record<string, string> = {};
      for (const key in record) {
        normalizedRecord[key.toLowerCase().trim()] = record[key];
      }

      const websiteUrl = normalizedRecord["website url"] || normalizedRecord["website"] || normalizedRecord["url"] || "";
      const email = normalizedRecord["email"] || "";
      const companyName = normalizedRecord["company name"] || normalizedRecord["company"] || normalizedRecord["name"] || "Unknown";
      
      if (!websiteUrl || !email) continue; // Skip invalid rows

      const leadId = Date.now().toString() + i;
      const newLead = {
        id: leadId,
        companyName,
        websiteUrl,
        email,
        status: "Ready",
        audit: null,
        draft: null,
        userId: userId,
        createdAt: Date.now()
      };
      
      newLeads.push(newLead);
    }

    res.json({ leads: newLeads });
  } catch (error) {
    console.error("CSV parsing error:", error);
    res.status(500).json({ error: "Failed to parse CSV" });
  }
});

app.post("/api/lead", async (req, res) => {
  const { websiteUrl, email, companyName, userId } = req.body;
  
  if (!websiteUrl || !email || !userId) {
    return res.status(400).json({ error: "Website URL, Email, and User ID are required" });
  }

  const leadId = Date.now().toString() + Math.floor(Math.random() * 1000);
  const newLead = {
    id: leadId,
    companyName: companyName || websiteUrl.replace(/^https?:\/\//, '').split('/')[0],
    websiteUrl,
    email,
    status: "Ready",
    audit: null,
    draft: null,
    userId,
    createdAt: Date.now()
  };

  res.json({ lead: newLead });
});

app.post("/api/analyze", async (req, res) => {
  const { lead, provider = "gemini" } = req.body;
  
  if (!lead) {
    return res.status(400).json({ error: "Lead data is required" });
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

    // 1.5. The X-Ray: Google PageSpeed Insights
    let pageSpeedScore: number | null = null;
    try {
      const targetUrl = lead.websiteUrl.startsWith("http") ? lead.websiteUrl : `https://${lead.websiteUrl}`;
      const psResponse = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(targetUrl)}&strategy=mobile`);
      if (psResponse.ok) {
        const psData = await psResponse.json();
        const score = psData.lighthouseResult?.categories?.performance?.score;
        if (score !== undefined) {
          pageSpeedScore = Math.round(score * 100);
        }
      }
    } catch (psError) {
      console.error("PageSpeed error:", psError);
    }

    const scrapedContent = `
      H1s: ${h1s}
      Meta Description: ${metaDesc}
      Content: ${paragraphs}
      Mobile PageSpeed Score: ${pageSpeedScore !== null ? pageSpeedScore + '/100' : 'Unknown'}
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
        
        Find 3 specific "Revenue Bottlenecks" based on their website copy and performance.
        Also, estimate their monthly lost revenue based on their industry and size.
        
        Tone: Brutally honest, high-end, conversion-focused.
        
        CRITICAL INSTRUCTION: If the "Mobile PageSpeed Score" is below 80, you MUST make one of the 3 leaks about their slow mobile load time, citing that Amazon found every 1 second of delay costs 7% in conversions.
        
        Website Content:
        ${scrapedContent}
        
        You MUST output your response in JSON format matching this exact schema:
        {
          "industry": "Guessed industry of the company (e.g., 'real estate', 'SaaS', 'ecommerce')",
          "estimatedLostRevenue": 14000,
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
        companyName: lead.companyName,
        pageSpeedScore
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

import { render } from "@react-email/render";
import { OutreachEmail } from "./src/emails/OutreachEmail.js";
import { FollowUp1Email } from "./src/emails/FollowUp1Email.js";
import { FollowUp2Email } from "./src/emails/FollowUp2Email.js";
import React from "react";

app.post("/api/preview", async (req, res) => {
  const { lead, userId, origin, followUpStage } = req.body;
  
  if (!lead) {
    return res.status(400).json({ error: "Lead data is required" });
  }

  if (!lead.email || !lead.draft) {
    return res.status(400).json({ error: "Lead missing email or draft" });
  }

  try {
    let emailComponent;
    let subject;

    if (followUpStage === 1) {
      emailComponent = React.createElement(FollowUp1Email, {
        contactName: lead.companyName,
        businessUrl: lead.websiteUrl,
        leadId: lead.id,
        userId: userId || lead.userId || "demo",
        origin: origin || "https://solarsis-agency-app.netlify.app",
        businessName: lead.companyName,
      });
      subject = `Quick question about ${lead.companyName}`;
    } else if (followUpStage === 2) {
      emailComponent = React.createElement(FollowUp2Email, {
        contactName: lead.companyName,
        businessUrl: lead.websiteUrl,
        leadId: lead.id,
        userId: userId || lead.userId || "demo",
        origin: origin || "https://solarsis-agency-app.netlify.app",
        businessName: lead.companyName,
      });
      subject = `Closing the loop on ${lead.companyName}`;
    } else {
      emailComponent = React.createElement(OutreachEmail, {
        contactName: lead.companyName,
        businessUrl: lead.websiteUrl,
        industry: lead.audit?.industry || "industry",
        leaks: lead.audit?.leaks || [],
        leadId: lead.id,
        userId: userId || lead.userId || "demo",
        origin: origin || "https://solarsis-agency-app.netlify.app",
        businessName: lead.companyName,
        estimatedLostRevenue: lead.audit?.estimatedLostRevenue,
      });
      subject = lead.audit?.estimatedLostRevenue 
        ? `Is ${lead.companyName} losing $${lead.audit.estimatedLostRevenue.toLocaleString()}/mo from this checkout leak?`
        : `Critical conversion leaks found on ${lead.websiteUrl}`;
    }

    const htmlContent = await render(emailComponent);

    res.json({
      html: htmlContent,
      subject,
      to: lead.email,
    });
  } catch (error) {
    console.error("Preview generation error:", error);
    res.status(500).json({ error: "Failed to generate preview" });
  }
});

app.post("/api/send", async (req, res) => {
  const { lead, userId, origin, followUpStage } = req.body;
  
  if (!lead) {
    return res.status(400).json({ error: "Lead data is required" });
  }

  if (!lead.email || !lead.draft) {
    return res.status(400).json({ error: "Lead missing email or draft" });
  }

  try {
    let emailComponent;
    let subject;

    if (followUpStage === 1) {
      emailComponent = React.createElement(FollowUp1Email, {
        contactName: lead.companyName,
        businessUrl: lead.websiteUrl,
        leadId: lead.id,
        userId: userId || lead.userId || "demo",
        origin: origin || "https://solarsis-agency-app.netlify.app",
        businessName: lead.companyName,
      });
      subject = `Quick question about ${lead.companyName}`;
    } else if (followUpStage === 2) {
      emailComponent = React.createElement(FollowUp2Email, {
        contactName: lead.companyName,
        businessUrl: lead.websiteUrl,
        leadId: lead.id,
        userId: userId || lead.userId || "demo",
        origin: origin || "https://solarsis-agency-app.netlify.app",
        businessName: lead.companyName,
      });
      subject = `Closing the loop on ${lead.companyName}`;
    } else {
      emailComponent = React.createElement(OutreachEmail, {
        contactName: lead.companyName,
        businessUrl: lead.websiteUrl,
        industry: lead.audit?.industry || "industry",
        leaks: lead.audit?.leaks || [],
        leadId: lead.id,
        userId: userId || lead.userId || "demo",
        origin: origin || "https://solarsis-agency-app.netlify.app",
        businessName: lead.companyName,
        estimatedLostRevenue: lead.audit?.estimatedLostRevenue,
      });
      subject = lead.audit?.estimatedLostRevenue 
        ? `Is ${lead.companyName} losing $${lead.audit.estimatedLostRevenue.toLocaleString()}/mo from this checkout leak?`
        : `Critical conversion leaks found on ${lead.websiteUrl}`;
    }

    const htmlContent = await render(emailComponent);

    const smtpHost = process.env.SMTP_HOST || "smtp.gmail.com";
    const smtpPort = parseInt(process.env.SMTP_PORT || "465");
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;

    if (!smtpUser || !smtpPass) {
      return res.status(500).json({ error: "SMTP_USER or SMTP_PASS environment variables are not set" });
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465, // true for 465, false for other ports
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    try {
      await transporter.sendMail({
        from: smtpUser,
        to: lead.email,
        subject: subject,
        html: htmlContent,
      });
      
      lead.status = "Sent";
      if (followUpStage === 1) lead.followUpStage = 1;
      if (followUpStage === 2) lead.followUpStage = 2;
      
      res.json({ success: true, lead });
    } catch (sendError) {
      console.error("Nodemailer error:", sendError);
      return res.status(500).json({ error: `Email Error: ${sendError instanceof Error ? sendError.message : String(sendError)}` });
    }

  } catch (error) {
    console.error("Email sending error:", error);
    res.status(500).json({ error: "Failed to process email sending request" });
  }
});

app.post("/api/notify-booking", async (req, res) => {
  const { lead } = req.body;
  
  if (!lead) {
    return res.status(400).json({ error: "Lead data is required" });
  }

  const smtpHost = process.env.SMTP_HOST || "smtp.gmail.com";
  const smtpPort = parseInt(process.env.SMTP_PORT || "465");
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (!smtpUser || !smtpPass) {
    return res.status(500).json({ error: "SMTP_USER or SMTP_PASS environment variables are not set" });
  }

  const prompt = `Act as an elite high-ticket sales closer for an AI automation agency called Solarsis. I am about to get on a discovery call with a prospect. 

Company: ${lead.companyName}
Website: ${lead.websiteUrl}
Industry: ${lead.audit?.industry || 'Unknown'}
Estimated Monthly Revenue Leak: $${lead.audit?.estimatedLostRevenue?.toLocaleString() || 'Unknown'}

Our AI audit found the following critical conversion bottlenecks on their website:
${lead.audit?.leaks?.map((l: any, i: number) => `${i+1}. ${l.title} - Fix: ${l.fix}`)?.join('\n') || 'No specific leaks found.'}

Write a punchy, conversational, and authoritative cold-call/discovery-call script. Focus on the pain of the lost revenue and position our AI receptionist and funnel fixes as the ultimate solution. Include objection handling for "we already have a website" and "we don't have budget".`;

  const htmlContent = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto;">
      <h2 style="color: #ff4d4d;">🚨 Hot Lead Alert: ${lead.companyName} clicked "Book Strategy Call"!</h2>
      <p><strong>Website:</strong> <a href="${lead.websiteUrl}">${lead.websiteUrl}</a></p>
      <p><strong>Email:</strong> ${lead.email}</p>
      <hr style="border: 1px solid #eee; margin: 20px 0;" />
      <h3>🤖 Your Custom AI Prompt</h3>
      <p>Copy and paste the prompt below into ChatGPT, Claude, or Gemini to generate your perfect calling script before you reach out:</p>
      <div style="background: #f4f4f4; padding: 15px; border-radius: 5px; font-family: monospace; white-space: pre-wrap; font-size: 14px; border: 1px solid #ddd; color: #333;">${prompt}</div>
    </div>
  `;

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  try {
    await transporter.sendMail({
      from: smtpUser,
      to: smtpUser, // Send to the agency owner themselves
      subject: `🚨 HOT LEAD: ${lead.companyName} wants a strategy call!`,
      html: htmlContent,
    });
    
    res.json({ success: true });
  } catch (sendError) {
    console.error("Notification email error:", sendError);
    return res.status(500).json({ error: `Email Error: ${sendError instanceof Error ? sendError.message : String(sendError)}` });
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

    // Explicit SPA fallback for development
    app.use('*', async (req, res, next) => {
      const url = req.originalUrl;
      if (url.startsWith('/api/')) return next();
      
      try {
        let template = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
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
