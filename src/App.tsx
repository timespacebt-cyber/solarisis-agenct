/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from "react";
import { CsvUploader } from "./components/CsvUploader";
import { LeadsTable } from "./components/LeadsTable";
import { ManualLeadForm } from "./components/ManualLeadForm";
import { EmailPreviewModal } from "./components/EmailPreviewModal";
import { Target, Zap } from "lucide-react";
import { Toaster, toast } from "sonner";
import { GoogleGenAI, Type } from "@google/genai";

export default function App() {
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [provider, setProvider] = useState("gemini");
  const [previewState, setPreviewState] = useState({
    isOpen: false,
    leadId: null as string | null,
    html: "",
    subject: "",
    to: "",
    sending: false,
  });

  useEffect(() => {
    fetch("/api/leads")
      .then((res) => res.json())
      .then((data) => {
        setLeads(data.leads || []);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch leads", err);
        setLoading(false);
      });
  }, []);

  const handleUploadSuccess = (newLeads: any[]) => {
    setLeads(newLeads);
  };

  const handleLeadAdded = (newLead: any) => {
    setLeads((prev) => [...prev, newLead]);
  };

  const handleAnalyze = async (id: string) => {
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: id, provider }),
      });
      const data = await res.json();
      
      if (!res.ok) {
        console.error(data.error);
        toast.error(`Analysis failed: ${data.error}`);
        setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Error" } : l)));
        return;
      }

      if (data.requiresFrontendAnalysis) {
        // Do Gemini analysis on frontend
        try {
          const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
          if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
            toast.error("Please open the Settings/Secrets panel and DELETE the GEMINI_API_KEY entry so the platform can auto-inject the free tier key.");
            setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Error" } : l)));
            return;
          }

          const ai = new GoogleGenAI({ apiKey });
          const prompt = `
            You are the Lead Systems Architect and Senior Full-Stack Developer for Solarsis, an AI-first digital agency.
            Analyze the following website content for a company named "${data.companyName}".
            
            Find 3 specific "Revenue Bottlenecks" based on their website copy.
            
            Tone: Brutally honest, high-end, conversion-focused.
            
            Website Content:
            ${data.scrapedContent}
          `;

          const aiResponse = await ai.models.generateContent({
            model: "gemini-3.1-pro-preview",
            contents: prompt,
            config: {
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  industry: {
                    type: Type.STRING,
                    description: "Guessed industry of the company (e.g., 'real estate', 'SaaS', 'ecommerce')",
                  },
                  leaks: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: {
                          type: Type.STRING,
                          description: "Short title of the leak, including the specific issue and revenue impact",
                        },
                        fix: {
                          type: Type.STRING,
                          description: "Description of how Solarsis fixes it",
                        },
                      },
                      required: ["title", "fix"],
                    },
                    description: "Exactly 3 revenue bottlenecks",
                  },
                },
                required: ["industry", "leaks"],
              },
            },
          });

          const auditData = JSON.parse(aiResponse.text || "{}");

          // Save the analysis back to the server
          const updateRes = await fetch("/api/update-lead", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ leadId: id, auditData }),
          });
          
          const updateData = await updateRes.json();
          if (updateRes.ok) {
            setLeads((prev) => prev.map((l) => (l.id === id ? updateData.lead : l)));
            toast.success("Analysis complete");
          } else {
            toast.error(`Failed to save analysis: ${updateData.error}`);
            setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Error" } : l)));
          }
        } catch (aiError) {
          console.error("AI Error:", aiError);
          toast.error(`AI Analysis failed: ${aiError instanceof Error ? aiError.message : String(aiError)}`);
          setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Error" } : l)));
        }
      } else {
        // Backend provider (e.g. Groq)
        setLeads((prev) => prev.map((l) => (l.id === id ? data.lead : l)));
        toast.success("Analysis complete");
      }
    } catch (err) {
      console.error(err);
      toast.error(`Analysis failed: ${err instanceof Error ? err.message : String(err)}`);
      setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Error" } : l)));
    }
  };

  const handlePreview = async (id: string) => {
    try {
      const res = await fetch("/api/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: id }),
      });
      const data = await res.json();
      if (res.ok) {
        setPreviewState({
          isOpen: true,
          leadId: id,
          html: data.html,
          subject: data.subject,
          to: data.to,
          sending: false,
        });
      } else {
        console.error(data.error);
        toast.error(`Failed to generate preview: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
      toast.error(`Failed to generate preview: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const confirmSend = async () => {
    if (!previewState.leadId) return;
    setPreviewState((prev) => ({ ...prev, sending: true }));
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId: previewState.leadId }),
      });
      const data = await res.json();
      if (res.ok) {
        setLeads((prev) => prev.map((l) => (l.id === previewState.leadId ? data.lead : l)));
        toast.success("Email sent successfully!");
        setPreviewState((prev) => ({ ...prev, isOpen: false }));
      } else {
        console.error(data.error);
        toast.error(`Failed to send: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
      toast.error(`Failed to send: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setPreviewState((prev) => ({ ...prev, sending: false }));
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white font-sans selection:bg-blue-500/30">
      <Toaster theme="dark" position="top-right" />
      {/* Background Effects */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-blue-600/20 blur-[120px]" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-purple-600/20 blur-[120px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <header className="mb-12 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <Target className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-gray-400">
                Outreach Sniper
              </h1>
              <p className="text-sm text-gray-400 font-medium tracking-wide uppercase">By Solarsis</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 backdrop-blur-md">
              <span className="text-sm font-medium text-gray-400">AI Engine:</span>
              <select 
                value={provider} 
                onChange={(e) => setProvider(e.target.value)}
                className="bg-transparent text-sm font-medium text-white outline-none cursor-pointer"
              >
                <option value="gemini" className="bg-[#1a1a1a]">Gemini 3.1 Pro</option>
                <option value="groq" className="bg-[#1a1a1a]">Groq (Llama 3 70B)</option>
              </select>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white/5 border border-white/10 backdrop-blur-md">
              <Zap className="w-4 h-4 text-yellow-400" />
              <span className="text-sm font-medium text-gray-300">High-Velocity Mode</span>
            </div>
          </div>
        </header>

        <main className="space-y-8">
          <section>
            <h2 className="text-xl font-semibold mb-4 text-gray-200">1. Data Ingest</h2>
            <CsvUploader onUploadSuccess={handleUploadSuccess} />
          </section>

          <section>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-200">2. The Harvester & Execution</h2>
              <span className="text-sm text-gray-400">{leads.length} Leads Loaded</span>
            </div>
            {loading ? (
              <div className="h-64 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 backdrop-blur-md">
                <div className="animate-pulse text-gray-400">Loading leads...</div>
              </div>
            ) : (
              <LeadsTable leads={leads} onAnalyze={handleAnalyze} onSend={handlePreview} />
            )}
          </section>
        </main>
      </div>

      <ManualLeadForm onLeadAdded={handleLeadAdded} />

      <EmailPreviewModal
        isOpen={previewState.isOpen}
        onClose={() => setPreviewState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmSend}
        htmlContent={previewState.html}
        subject={previewState.subject}
        to={previewState.to}
        loading={previewState.sending}
      />
    </div>
  );
}
