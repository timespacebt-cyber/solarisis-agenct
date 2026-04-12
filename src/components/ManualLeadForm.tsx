import React, { useState } from "react";
import { MessageSquare, X, Send } from "lucide-react";
import { toast } from "sonner";

export function ManualLeadForm({ onLeadAdded, userId }: { onLeadAdded: (lead: any) => void, userId: string }) {
  const [isOpen, setIsOpen] = useState(false);
  const [website, setWebsite] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!website || !email) return;

    setLoading(true);
    try {
      const res = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ websiteUrl: website, email, userId }),
      });
      const data = await res.json();
      if (res.ok) {
        onLeadAdded(data.lead);
        setWebsite("");
        setEmail("");
        setIsOpen(false);
        toast.success("Lead added successfully!");
      } else {
        toast.error(data.error || "Failed to add lead");
      }
    } catch (err) {
      toast.error("Failed to add lead");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50">
      {isOpen ? (
        <div className="w-80 bg-[#1a1a1a] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in slide-in-from-bottom-5 fade-in duration-200">
          <div className="p-4 bg-white/5 border-b border-white/10 flex items-center justify-between">
            <h3 className="font-medium text-white">Quick Add Lead</h3>
            <button onClick={() => setIsOpen(false)} className="text-gray-400 hover:text-white transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="p-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1">Website URL</label>
              <input
                type="text"
                required
                placeholder="e.g. stripe.com"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="w-full bg-black/50 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-400 mb-1">Email Address</label>
              <input
                type="email"
                required
                placeholder="founder@stripe.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-black/50 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 transition-colors"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white py-2 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
            >
              {loading ? "Adding..." : (
                <>
                  <Send className="w-4 h-4" /> Add to Queue
                </>
              )}
            </button>
          </form>
        </div>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          className="w-14 h-14 bg-blue-600 hover:bg-blue-500 text-white rounded-full flex items-center justify-center shadow-[0_0_20px_rgba(37,99,235,0.4)] hover:shadow-[0_0_30px_rgba(37,99,235,0.6)] transition-all hover:scale-105 animate-in zoom-in duration-200"
        >
          <MessageSquare className="w-6 h-6" />
        </button>
      )}
    </div>
  );
}
