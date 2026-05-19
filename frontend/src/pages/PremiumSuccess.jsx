import { useEffect, useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Crown, Loader2, XCircle, CheckCircle2 } from "lucide-react";

export default function PremiumSuccess() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const { refreshMe } = useAuth();
  const nav = useNavigate();
  const [state, setState] = useState({ status: "polling", payment_status: null, message: "Vérification du paiement…" });

  useEffect(() => {
    if (!sessionId) { setState({ status: "error", message: "Identifiant de session manquant." }); return; }
    let attempts = 0;
    const maxAttempts = 8;
    const poll = async () => {
      try {
        const { data } = await api.get(`/billing/status/${sessionId}`);
        if (data.payment_status === "paid") {
          await refreshMe();
          setState({ status: "success", payment_status: "paid", message: "Paiement confirmé !" });
          return;
        }
        if (data.status === "expired") {
          setState({ status: "expired", message: "La session de paiement a expiré." });
          return;
        }
        attempts += 1;
        if (attempts >= maxAttempts) {
          setState({ status: "timeout", message: "Vérification en cours… Vous pouvez actualiser cette page dans quelques instants." });
          return;
        }
        setTimeout(poll, 2000);
      } catch (e) {
        attempts += 1;
        if (attempts >= maxAttempts) {
          setState({ status: "error", message: "Erreur lors de la vérification." });
          return;
        }
        setTimeout(poll, 2000);
      }
    };
    poll();
  }, [sessionId, refreshMe]);

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <div className="border border-black p-12 max-w-lg w-full text-center">
          {state.status === "polling" && (
            <>
              <Loader2 className="mx-auto h-12 w-12 text-[#6B8E23] animate-spin" />
              <div className="overline mt-6 text-[#6B8E23]">Patientez</div>
              <h1 className="font-display text-3xl font-black tracking-tighter mt-2">Vérification du paiement</h1>
              <p className="text-sm text-black/60 mt-3">{state.message}</p>
            </>
          )}
          {state.status === "success" && (
            <>
              <Crown className="mx-auto h-14 w-14 text-[#FFCC00]" />
              <div className="overline mt-6 text-[#6B8E23]">Bienvenue</div>
              <h1 data-testid="premium-success" className="font-display text-4xl font-black tracking-tighter mt-2">Vous êtes Premium</h1>
              <p className="text-sm text-black/60 mt-3">Votre abonnement BâtimaNet Premium est activé pour 30 jours.</p>
              <div className="mt-8 flex flex-col gap-3">
                <Button onClick={() => nav("/dashboard")} className="rounded-none bg-[#6B8E23] hover:bg-black text-white h-12">
                  Aller au tableau de bord
                </Button>
                <Button onClick={() => nav("/profil")} variant="outline" className="rounded-none border-black hover:bg-black hover:text-white h-12">
                  Compléter mon profil
                </Button>
              </div>
            </>
          )}
          {(state.status === "expired" || state.status === "error") && (
            <>
              <XCircle className="mx-auto h-12 w-12 text-[#6B8E23]" />
              <h1 className="font-display text-3xl font-black tracking-tighter mt-6">Échec</h1>
              <p className="text-sm text-black/60 mt-3">{state.message}</p>
              <Link to="/premium"><Button className="mt-6 rounded-none bg-black hover:bg-[#6B8E23] text-white">Réessayer</Button></Link>
            </>
          )}
          {state.status === "timeout" && (
            <>
              <CheckCircle2 className="mx-auto h-12 w-12 text-[#FFCC00]" />
              <h1 className="font-display text-3xl font-black tracking-tighter mt-6">En traitement</h1>
              <p className="text-sm text-black/60 mt-3">{state.message}</p>
              <Button onClick={() => window.location.reload()} className="mt-6 rounded-none bg-black hover:bg-[#6B8E23] text-white">Actualiser</Button>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
