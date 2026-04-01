import { useState } from "react";
import { Loader2, Send, Search, CheckCircle2, AlertCircle } from "lucide-react";
import { cn } from "../lib/utils";

export function LeadsTable({ leads, onAnalyze, onSend }: { leads: any[], onAnalyze: (id: string) => void, onSend: (id: string) => void }) {
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  const handleAnalyze = async (id: string) => {
    setAnalyzingId(id);
    await onAnalyze(id);
    setAnalyzingId(null);
  };

  const handleSend = async (id: string) => {
    setSendingId(id);
    await onSend(id);
    setSendingId(null);
  };

  return (
    <div className="w-full overflow-hidden rounded-xl bg-white/5 backdrop-blur-md border border-white/10 shadow-2xl">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm text-gray-300">
          <thead className="text-xs uppercase bg-white/5 text-gray-400 border-b border-white/10">
            <tr>
              <th scope="col" className="px-6 py-4 font-medium tracking-wider">Company</th>
              <th scope="col" className="px-6 py-4 font-medium tracking-wider">Website</th>
              <th scope="col" className="px-6 py-4 font-medium tracking-wider">Email</th>
              <th scope="col" className="px-6 py-4 font-medium tracking-wider">Status</th>
              <th scope="col" className="px-6 py-4 font-medium tracking-wider text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {leads.map((lead) => (
              <tr key={lead.id} className="hover:bg-white/5 transition-colors group">
                <td className="px-6 py-4 font-medium text-white">{lead.companyName}</td>
                <td className="px-6 py-4 text-blue-400 hover:text-blue-300">
                  <a href={lead.websiteUrl.startsWith('http') ? lead.websiteUrl : `https://${lead.websiteUrl}`} target="_blank" rel="noreferrer">
                    {lead.websiteUrl}
                  </a>
                </td>
                <td className="px-6 py-4">{lead.email}</td>
                <td className="px-6 py-4">
                  <span className={cn(
                    "px-2.5 py-1 rounded-full text-xs font-medium inline-flex items-center gap-1.5",
                    lead.status === "Ready" && "bg-gray-500/20 text-gray-300 border border-gray-500/30",
                    lead.status === "Analyzed" && "bg-blue-500/20 text-blue-300 border border-blue-500/30",
                    lead.status === "Sent" && "bg-green-500/20 text-green-300 border border-green-500/30",
                    lead.status === "Error" && "bg-red-500/20 text-red-300 border border-red-500/30"
                  )}>
                    {lead.status === "Ready" && <div className="w-1.5 h-1.5 rounded-full bg-gray-400" />}
                    {lead.status === "Analyzed" && <div className="w-1.5 h-1.5 rounded-full bg-blue-400" />}
                    {lead.status === "Sent" && <CheckCircle2 className="w-3 h-3" />}
                    {lead.status === "Error" && <AlertCircle className="w-3 h-3" />}
                    {lead.status}
                  </span>
                </td>
                <td className="px-6 py-4 text-right">
                  {lead.status === "Ready" && (
                    <button
                      onClick={() => handleAnalyze(lead.id)}
                      disabled={analyzingId === lead.id}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed border border-white/10 hover:border-white/30"
                    >
                      {analyzingId === lead.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
                      Analyze
                    </button>
                  )}
                  {lead.status === "Analyzed" && (
                    <button
                      onClick={() => handleSend(lead.id)}
                      disabled={sendingId === lead.id}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(37,99,235,0.5)] hover:shadow-[0_0_25px_rgba(37,99,235,0.7)]"
                    >
                      {sendingId === lead.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                      One-Click Send
                    </button>
                  )}
                  {lead.status === "Sent" && (
                    <span className="inline-flex items-center gap-2 px-4 py-2 text-green-400 font-medium">
                      <CheckCircle2 className="w-4 h-4" /> Delivered
                    </span>
                  )}
                </td>
              </tr>
            ))}
            {leads.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-gray-500">
                  No leads uploaded yet. Drop a CSV to get started.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
