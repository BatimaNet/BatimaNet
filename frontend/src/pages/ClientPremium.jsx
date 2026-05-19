import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/context/AuthContext";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Check, Eye, Zap, ArrowRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

const FEATURES = [
  "Accès aux coordonnées légales des pros (SIRET, Kbis, raison sociale)",
  "Statistiques détaillées (CA, montants des devis, taux de réussite)",
  "Accès anticipé aux nouveaux pros vérifiés (24h en avance)",
  "Filtres avancés sur l'annuaire",
  "Support prioritaire",
];

export default function ClientPremium() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(false);
  const [pkg, setPkg] = useState(null);

  useEffect(() => {
    api.get("/billing/packages").then((r) => setPkg(r.data.client_monthly));
  }, []);

  const subscribe = async () => {
    if (!user) { nav("/connexion"); return; }
    if (user.role !== "client") {
      toast.error("L'abonnement Client Premium est réservé aux clients");
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/billing/checkout", {
        package_id: "client_monthly",
        origin_url: window.location.origin,
      });
      window.location.href = data.url;
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
      setLoading(false);
    }
  };

  const isCP = user?.is_client_premium;

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-6xl px-6 py-16">
        <div className="overline text-[#6B8E23] mb-3">BâtimaNet Client Premium</div>
        <h1 className="font-display text-5xl lg:text-7xl font-black tracking-tighter leading-none mb-6">
          Voyez tout. <span className="text-[#6B8E23]">Décidez mieux.</span>
        </h1>
        <p className="text-lg text-black/70 max-w-2xl mb-16">
          Accédez aux <strong>coordonnées légales</strong> et aux <strong>statistiques complètes</strong> des professionnels du bâtiment. Choisissez votre artisan en toute transparence.
        </p>

        <div className="grid lg:grid-cols-12 gap-0 border border-black">
          {/* Free Client */}
          <div className="lg:col-span-5 p-10 border-r border-black/10">
            <div className="overline text-black/50 mb-3">Standard</div>
            <div className="font-display text-2xl font-bold mb-2">Gratuit</div>
            <div className="font-display text-5xl font-black tracking-tighter mb-8">0 €<span className="text-base font-normal text-black/60">/mois</span></div>
            <ul className="space-y-3 text-sm">
              <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-black/40" /> Publication d'appels d'offres illimitée</li>
              <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-black/40" /> Recherche dans l'annuaire</li>
              <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-black/40" /> Messagerie avec les pros</li>
              <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-black/40" /> Badge "Identité vérifiée" visible sur les pros</li>
              <li className="flex gap-2 text-black/40"><span className="h-4 w-4 mt-0.5">✕</span> Coordonnées légales détaillées masquées</li>
            </ul>
          </div>

          {/* Client Premium */}
          <div className="lg:col-span-7 p-10 bg-black text-white relative">
            <div className="absolute top-4 right-4 bg-[#FFCC00] text-black px-3 py-1 overline">Recommandé</div>
            <div className="flex items-center gap-2 overline text-[#FFCC00] mb-3">
              <Eye className="h-4 w-4" /> Client Premium
            </div>
            <div className="font-display text-2xl font-bold mb-2">Transparence totale</div>
            <div className="font-display text-7xl font-black tracking-tighter mb-2">
              {pkg ? pkg.amount.toFixed(2).replace(".", ",") : "4,99"} €
              <span className="text-base font-normal text-white/60 ml-2">/mois</span>
            </div>
            <p className="text-sm text-white/60 mb-8">Sans engagement. Annulable à tout moment.</p>

            <ul className="space-y-3 text-sm mb-10">
              {FEATURES.map((f, i) => (
                <li key={i} className="flex gap-2">
                  <Zap className="h-4 w-4 mt-0.5 text-[#FFCC00] shrink-0" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            {isCP ? (
              <div className="border border-[#FFCC00] p-4 text-sm">
                <div className="overline text-[#FFCC00] mb-1">Statut actif</div>
                Votre abonnement Client Premium est actif jusqu'au{" "}
                {user.client_premium_until ? new Date(user.client_premium_until).toLocaleDateString("fr-FR") : ""}.
                <Button onClick={subscribe} disabled={loading} className="mt-4 w-full rounded-none bg-[#FFCC00] hover:bg-white text-black">
                  Prolonger d'un mois
                </Button>
              </div>
            ) : (
              <Button
                data-testid="client-subscribe-btn"
                onClick={subscribe}
                disabled={loading || (user && user.role !== "client")}
                className="w-full rounded-none bg-[#6B8E23] hover:bg-[#FFCC00] hover:text-black text-white h-14 text-base"
              >
                {loading ? "Redirection vers Stripe…" : <>S'abonner — 4,99 €/mois <ArrowRight className="ml-2 h-4 w-4" /></>}
              </Button>
            )}
            {user && user.role !== "client" && (
              <p className="text-xs text-white/50 mt-3">Réservé aux clients.</p>
            )}
            {!user && (
              <p className="text-xs text-white/50 mt-3">
                <Link to="/connexion" className="underline text-[#FFCC00]">Connectez-vous</Link> pour vous abonner.
              </p>
            )}
          </div>
        </div>

        <div className="mt-12 border border-black p-6 flex items-start gap-3">
          <ShieldCheck className="h-6 w-6 text-[#6B8E23] shrink-0 mt-1" />
          <div>
            <div className="font-display font-bold mb-1">Tous les pros BâtimaNet sont vérifiés</div>
            <p className="text-sm text-black/70">SIRET, Kbis et raison sociale sont contrôlés avant l'activation du compte. Avec Client Premium, vous accédez à l'ensemble de ces données pour valider votre choix en toute confiance.</p>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
