import { useState, useEffect } from "react";
import { CsvUploader } from "../components/CsvUploader";
import { LeadsTable } from "../components/LeadsTable";
import { ManualLeadForm } from "../components/ManualLeadForm";
import { EmailPreviewModal } from "../components/EmailPreviewModal";
import { Target, Zap, Phone, XCircle, Copy } from "lucide-react";
import { Toaster, toast } from "sonner";
import { GoogleGenAI, Type } from "@google/genai";
import { auth, db } from "../firebase";
import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, User } from "firebase/auth";
import { collection, getDocs, doc, setDoc, updateDoc } from "firebase/firestore";

export function Dashboard() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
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

  const [scriptPromptModal, setScriptPromptModal] = useState<{isOpen: boolean, lead: any | null}>({isOpen: false, lead: null});

  const generatePrompt = (lead: any) => {
    return `Act as an elite high-ticket sales closer for an AI automation agency called Solarsis. I am about to get on a discovery call with a prospect. 

Company: ${lead.companyName}
Website: ${lead.websiteUrl}
Industry: ${lead.audit?.industry || 'Unknown'}
Estimated Monthly Revenue Leak: $${lead.audit?.estimatedLostRevenue?.toLocaleString() || 'Unknown'}

Our AI audit found the following critical conversion bottlenecks on their website:
${lead.audit?.leaks?.map((l: any, i: number) => `${i+1}. ${l.title} - Fix: ${l.fix}`)?.join('\n') || 'No specific leaks found.'}

Write a punchy, conversational, and authoritative cold-call/discovery-call script. Focus on the pain of the lost revenue and position our AI receptionist and funnel fixes as the ultimate solution. Include objection handling for "we already have a website" and "we don't have budget".`;
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
      
      if (currentUser && db) {
        getDocs(collection(db, `users/${currentUser.uid}/leads`))
          .then((snapshot) => {
            const fetchedLeads = snapshot.docs.map(doc => doc.data());
            setLeads(fetchedLeads);
            setLoading(false);
          })
          .catch((err) => {
            console.error("Failed to fetch leads", err);
            toast.error(`Failed to fetch leads: ${err instanceof Error ? err.message : String(err)}`);
            setLoading(false);
          });
      } else {
        setLeads([]);
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login failed:", error);
      toast.error("Failed to log in");
    }
  };

  if (authLoading) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50">Loading...</div>;
  }

  if (!user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gray-50">
        <Target className="w-16 h-16 text-blue-600 mb-4" />
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Outreach Sniper</h1>
        <p className="text-gray-600 mb-8">Sign in to manage your leads and campaigns</p>
        <button
          onClick={handleLogin}
          className="px-6 py-3 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  const handleUploadSuccess = async (newLeads: any[]) => {
    if (!user || !db) return;
    
    // Save to Firestore
    try {
      for (const lead of newLeads) {
        await setDoc(doc(db, `users/${user.uid}/leads`, lead.id), lead);
      }
      setLeads((prev) => [...prev, ...newLeads]);
      toast.success("Leads uploaded and saved");
    } catch (err) {
      console.error("Failed to save leads:", err);
      toast.error("Failed to save leads to database");
    }
  };

  const handleLeadAdded = async (newLead: any) => {
    if (!user || !db) return;
    
    try {
      await setDoc(doc(db, `users/${user.uid}/leads`, newLead.id), newLead);
      setLeads((prev) => [...prev, newLead]);
      toast.success("Lead added successfully");
    } catch (err) {
      console.error("Failed to add lead:", err);
      toast.error("Failed to add lead to database");
    }
  };

  const handleAnalyze = async (id: string) => {
    const leadToAnalyze = leads.find(l => l.id === id);
    if (!leadToAnalyze) return;

    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Analyzing" } : l)));

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead: leadToAnalyze, provider }),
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
            
            Find 3 specific "Revenue Bottlenecks" based on their website copy and performance.
            Also, estimate their monthly lost revenue based on their industry and size.
            
            Tone: Brutally honest, high-end, conversion-focused.

            CRITICAL INSTRUCTION: If the "Mobile PageSpeed Score" is below 80, you MUST make one of the 3 leaks about their slow mobile load time, citing that Amazon found every 1 second of delay costs 7% in conversions.
            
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
                  estimatedLostRevenue: {
                    type: Type.NUMBER,
                    description: "Estimated monthly lost revenue in dollars (e.g., 14000)",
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
                required: ["industry", "estimatedLostRevenue", "leaks"],
              },
            },
          });

          const auditData = JSON.parse(aiResponse.text || "{}");

          // Save the analysis back to Firestore
          const updatedLead = {
            ...leadToAnalyze,
            status: "Analyzed",
            audit: auditData,
            draft: "Draft generated via template"
          };
          
          if (db && user) {
            await updateDoc(doc(db, `users/${user.uid}/leads`, id), {
              status: updatedLead.status,
              audit: updatedLead.audit,
              draft: updatedLead.draft
            });
          }
          
          setLeads((prev) => prev.map((l) => (l.id === id ? updatedLead : l)));
          toast.success("Analysis complete");
        } catch (aiError) {
          console.error("AI Error:", aiError);
          toast.error(`AI Analysis failed: ${aiError instanceof Error ? aiError.message : String(aiError)}`);
          setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Error" } : l)));
        }
      } else {
        // Backend provider (e.g. Groq)
        if (db && user) {
          await updateDoc(doc(db, `users/${user.uid}/leads`, id), {
            status: data.lead.status,
            audit: data.lead.audit,
            draft: data.lead.draft
          });
        }
        setLeads((prev) => prev.map((l) => (l.id === id ? data.lead : l)));
        toast.success("Analysis complete");
      }
    } catch (err) {
      console.error(err);
      toast.error(`Analysis failed: ${err instanceof Error ? err.message : String(err)}`);
      setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, status: "Error" } : l)));
    }
  };

  const getPublicOrigin = () => {
    const origin = window.location.origin;
    // AI Studio uses 'ais-dev-' for private developer URLs. 
    // We must use 'ais-pre-' for public shared URLs so prospects can view the page.
    if (origin.includes('ais-dev-')) {
      return origin.replace('ais-dev-', 'ais-pre-');
    }
    return origin;
  };

  const handlePreview = async (id: string, followUpStage: number = 0) => {
    const leadToPreview = leads.find(l => l.id === id);
    if (!leadToPreview) return;

    try {
      const res = await fetch("/api/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead: leadToPreview, userId: user?.uid, origin: getPublicOrigin(), followUpStage }),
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
          followUpStage,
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
    const leadToSend = leads.find(l => l.id === previewState.leadId);
    if (!leadToSend) return;

    setPreviewState((prev) => ({ ...prev, sending: true }));
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lead: leadToSend, userId: user?.uid, origin: getPublicOrigin(), followUpStage: previewState.followUpStage }),
      });
      const data = await res.json();
      if (res.ok) {
        if (db && user) {
          const updateData: any = { status: "Sent" };
          if (previewState.followUpStage > 0) {
            updateData.followUpStage = previewState.followUpStage;
          }
          await updateDoc(doc(db, `users/${user.uid}/leads`, previewState.leadId), updateData);
        }
        setLeads((prev) => prev.map((l) => {
          if (l.id === previewState.leadId) {
            return { ...l, status: "Sent", followUpStage: previewState.followUpStage > 0 ? previewState.followUpStage : l.followUpStage };
          }
          return l;
        }));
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
            <CsvUploader onUploadSuccess={handleUploadSuccess} userId={user.uid} />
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
              <LeadsTable leads={leads} onAnalyze={handleAnalyze} onSend={handlePreview} onGeneratePrompt={(lead) => setScriptPromptModal({isOpen: true, lead})} />
            )}
          </section>
        </main>
      </div>

      <ManualLeadForm onLeadAdded={handleLeadAdded} userId={user.uid} />

      <EmailPreviewModal
        isOpen={previewState.isOpen}
        onClose={() => setPreviewState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={confirmSend}
        htmlContent={previewState.html}
        subject={previewState.subject}
        to={previewState.to}
        loading={previewState.sending}
      />

      {scriptPromptModal.isOpen && scriptPromptModal.lead && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-[#1a1a1a] border border-white/10 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl animate-in zoom-in-95 duration-200">
            <div className="p-4 border-b border-white/10 flex items-center justify-between bg-white/5">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Phone className="w-5 h-5 text-blue-400" /> Call Script Prompt
              </h2>
              <button
                onClick={() => setScriptPromptModal({isOpen: false, lead: null})}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>
            
            <div className="p-6 flex-1 overflow-auto bg-black/40">
              <p className="text-gray-300 mb-4 text-sm">
                Copy and paste this prompt into ChatGPT, Claude, or Gemini to generate a custom calling script tailored to <strong className="text-white">{scriptPromptModal.lead.companyName}</strong>'s specific bottlenecks.
              </p>
              <div className="relative group">
                <pre className="bg-[#111] border border-white/10 rounded-xl p-4 text-sm text-gray-300 font-mono whitespace-pre-wrap overflow-x-auto">
                  {generatePrompt(scriptPromptModal.lead)}
                </pre>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(generatePrompt(scriptPromptModal.lead));
                    toast.success("Prompt copied to clipboard!");
                  }}
                  className="absolute top-3 right-3 p-2 bg-white/10 hover:bg-white/20 rounded-lg text-white opacity-0 group-hover:opacity-100 transition-all backdrop-blur-sm"
                  title="Copy to clipboard"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 border-t border-white/10 bg-white/5 flex justify-end gap-3 rounded-b-2xl">
              <button
                onClick={() => setScriptPromptModal({isOpen: false, lead: null})}
                className="px-4 py-2 text-sm font-medium text-gray-300 hover:text-white transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(generatePrompt(scriptPromptModal.lead));
                  toast.success("Prompt copied to clipboard!");
                }}
                className="flex items-center gap-2 px-6 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors"
              >
                <Copy className="w-4 h-4" /> Copy Prompt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
