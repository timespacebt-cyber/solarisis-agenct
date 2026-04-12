import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { Target, AlertTriangle, TrendingUp, CheckCircle2, ArrowRight, Zap, Phone } from "lucide-react";

export function AuditPage() {
  const { userId, leadId } = useParams();
  const [lead, setLead] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bookingState, setBookingState] = useState<'idle' | 'loading' | 'success'>('idle');

  useEffect(() => {
    const fetchLead = async () => {
      if (!userId || !leadId || !db) return;
      try {
        const leadDoc = await getDoc(doc(db, `users/${userId}/leads`, leadId));
        if (leadDoc.exists()) {
          setLead(leadDoc.data());
        } else {
          setError("Audit not found.");
        }
      } catch (err) {
        console.error(err);
        setError("Failed to load audit.");
      } finally {
        setLoading(false);
      }
    };
    fetchLead();
  }, [userId, leadId]);

  const handleBookCall = async () => {
    setBookingState('loading');
    try {
      const res = await fetch('/api/notify-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lead })
      });
      if (res.ok) {
        setBookingState('success');
      } else {
        setBookingState('idle');
        alert('Something went wrong. Please try again.');
      }
    } catch (e) {
      setBookingState('idle');
      alert('Something went wrong. Please try again.');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center">
        <div className="animate-pulse text-blue-500 flex flex-col items-center gap-4">
          <Zap className="w-8 h-8 animate-bounce" />
          <p className="tracking-widest uppercase text-sm font-medium">Decrypting Audit...</p>
        </div>
      </div>
    );
  }

  if (error || !lead) {
    return (
      <div className="min-h-screen bg-[#050505] flex items-center justify-center text-white">
        <p className="text-red-400">{error || "Audit not found"}</p>
      </div>
    );
  }

  const { audit } = lead;

  return (
    <div className="min-h-screen bg-[#050505] text-white font-sans selection:bg-blue-500/30">
      {/* Background Effects */}
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-blue-900/20 blur-[150px]" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-red-900/10 blur-[150px]" />
      </div>

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <header className="mb-16 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-500 to-purple-600 shadow-lg shadow-blue-500/20 mb-6">
            <Target className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
            Conversion Audit: <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-400">{lead.companyName}</span>
          </h1>
          <p className="text-xl text-gray-400 max-w-2xl mx-auto">
            We analyzed your digital storefront. Here is exactly why you are losing {audit?.industry || "industry"} leads.
          </p>
        </header>

        {audit?.estimatedLostRevenue && (
          <div className="bg-red-500/10 border border-red-500/20 rounded-2xl p-8 mb-12 text-center backdrop-blur-sm">
            <h2 className="text-red-400 font-semibold tracking-widest uppercase text-sm mb-2">Estimated Monthly Revenue Leak</h2>
            <div className="text-5xl md:text-7xl font-black text-white tracking-tighter">
              ${audit.estimatedLostRevenue.toLocaleString()}
            </div>
            <p className="text-gray-400 mt-4">
              Based on industry benchmarks and identified bottlenecks.
            </p>
          </div>
        )}

        <div className="space-y-6 mb-16">
          <h3 className="text-2xl font-bold mb-6 flex items-center gap-3">
            <AlertTriangle className="text-yellow-500" />
            Critical Bottlenecks Found
          </h3>
          
          {audit?.leaks?.map((leak: any, index: number) => (
            <div key={index} className="bg-[#111] border border-white/10 rounded-2xl p-6 md:p-8 hover:border-white/20 transition-colors">
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-full bg-red-500/10 flex items-center justify-center flex-shrink-0 mt-1">
                  <span className="text-red-500 font-bold">{index + 1}</span>
                </div>
                <div>
                  <h4 className="text-xl font-bold text-gray-200 mb-3">{leak.title}</h4>
                  <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-5 mt-4">
                    <h5 className="text-blue-400 font-semibold text-sm uppercase tracking-wider mb-2 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4" /> The Solarsis Fix
                    </h5>
                    <p className="text-gray-300 leading-relaxed">
                      {leak.fix}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-gradient-to-br from-blue-900/40 to-purple-900/40 border border-blue-500/30 rounded-3xl p-10 text-center backdrop-blur-md">
          <TrendingUp className="w-12 h-12 text-blue-400 mx-auto mb-6" />
          <h2 className="text-3xl font-bold mb-4">Stop the Bleeding.</h2>
          <p className="text-xl text-gray-300 mb-8 max-w-xl mx-auto">
            We build AI-driven funnels that patch these exact leaks and convert traffic into booked calls 24/7.
          </p>
          <button 
            onClick={handleBookCall}
            disabled={bookingState !== 'idle'}
            className="bg-white text-black px-8 py-4 rounded-xl font-bold text-lg hover:bg-gray-200 transition-all hover:scale-105 flex items-center gap-2 mx-auto disabled:opacity-100 disabled:hover:scale-100 disabled:cursor-default"
          >
            {bookingState === 'idle' && <><Phone className="w-5 h-5" /> Book Your Strategy Call <ArrowRight className="w-5 h-5" /></>}
            {bookingState === 'loading' && <>Sending Request...</>}
            {bookingState === 'success' && <><CheckCircle2 className="w-5 h-5 text-green-600" /> Request Sent! We'll be in touch.</>}
          </button>
        </div>
      </div>
    </div>
  );
}
