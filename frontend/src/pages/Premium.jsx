import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/context/AuthContext";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Check, Zap, Crown, ArrowRight } from "lucide-react";
import { toast } from "sonner";

const FEATURES = [
  "0 % de commission sur les devis acceptés (au lieu de 2 %)",
  "Badge Premium visible sur votre profil",
  "Mise en avant en tête de l'annuaire",
  "Statistiques publiques certifiées sur votre fiche (taux d'acceptation, délai de réponse…)",
  "Accès anticipé aux nouveaux appels d'offres",
  "Devis illimités",
  "Support prioritaire",
];

export default function Premium() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [loading, setLoading] = useState(false);
  const [pkg, setPkg] = useState(null);

  useEffect(() => {
    api.get("/billing/packages").then((r) => setPkg(r.data.monthly));
  }, []);

  const subscribe = async () => {
    if (!user) { nav("/connexion"); return; }
    if (user.role !== "professional") {
      toast.error("L'abonnement Premium est réservé aux professionnels");
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.post("/billing/checkout", {
        package_id: "monthly",
        origin_url: window.location.origin,
      });
      window.location.href = data.url;
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
      setLoading(false);
    }
  };

  const isPremium = user?.is_premium;

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-6xl px-6 py-16">
        <div className="overline text-[#6B8E23] mb-3">BâtimaNet Premium</div>
        <h1 className="font-display text-5xl lg:text-7xl font-black tracking-tighter leading-none mb-6">
          Passez en <span className="text-[#6B8E23]">Premium.</span>
        </h1>
        <p className="text-lg text-black/70 max-w-2xl mb-16">
          Décrochez plus de chantiers. Démarquez-vous des autres professionnels. Recevez les meilleurs appels d'offres en priorité.
        </p>

        <div className="grid lg:grid-cols-12 gap-0 border border-black">
          {/* Free */}
          <div className="lg:col-span-5 p-10 border-r border-black/10">
            <div className="overline text-black/50 mb-3">Standard</div>
            <div className="font-display text-2xl font-bold mb-2">Gratuit</div>
            <div className="font-display text-5xl font-black tracking-tighter mb-8">0 €<span className="text-base font-normal text-black/60">/mois</span></div>
            <ul className="space-y-3 text-sm">
              <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-black/40" /> Profil professionnel</li>
              <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-black/40" /> Accès à l'annuaire</li>
              <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-black/40" /> Soumission de devis</li>
              <li className="flex gap-2"><Check className="h-4 w-4 mt-0.5 text-black/40" /> Messagerie</li>
              <li className="flex gap-2 text-[#6B8E23]"><Check className="h-4 w-4 mt-0.5" /> <strong>2 % de commission</strong> sur les devis acceptés</li>
            </ul>
          </div>

          {/* Premium */}
          <div className="lg:col-span-7 p-10 bg-black text-white relative">
            <div className="absolute top-4 right-4 bg-[#FFCC00] text-black px-3 py-1 overline">Recommandé</div>
            <div className="flex items-center gap-2 overline text-[#FFCC00] mb-3">
              <Crown className="h-4 w-4" /> Premium
            </div>
            <div className="font-display text-2xl font-bold mb-2">L'avantage compétitif</div>
            <div className="font-display text-7xl font-black tracking-tighter mb-2">
              {pkg ? pkg.amount.toFixed(2).replace(".", ",") : "9,99"} €
              <span className="text-base font-normal text-white/60 ml-2">/mois</span>
            </div>
            <p className="text-sm text-white/60 mb-8">Sans engagement. Renouvelable mensuellement.</p>

            <ul className="space-y-3 text-sm mb-10">
              {FEATURES.map((f, i) => (
                <li key={i} className="flex gap-2">
                  <Zap className="h-4 w-4 mt-0.5 text-[#FFCC00] shrink-0" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>

            {isPremium ? (
              <div className="border border-[#FFCC00] p-4 text-sm">
                <div className="overline text-[#FFCC00] mb-1">Statut actif</div>
                Votre abonnement Premium est actif jusqu'au{" "}
                {user.premium_until ? new Date(user.premium_until).toLocaleDateString("fr-FR") : ""}.
                <Button onClick={subscribe} disabled={loading} className="mt-4 w-full rounded-none bg-[#FFCC00] hover:bg-white text-black">
                  Prolonger d'un mois
                </Button>
              </div>
            ) : (
              <Button
                data-testid="subscribe-btn"
                onClick={subscribe}
                disabled={loading || (user && user.role !== "professional")}
                className="w-full rounded-none bg-[#6B8E23] hover:bg-[#FFCC00] hover:text-black text-white h-14 text-base"
              >
                {loading ? "Redirection vers Stripe…" : <>S'abonner — 9,99 €/mois <ArrowRight className="ml-2 h-4 w-4" /></>}
              </Button>
            )}

            {user && user.role !== "professional" && (
              <p className="text-xs text-white/50 mt-3">Réservé aux professionnels. Créez un compte pro pour vous abonner.</p>
            )}
            {!user && (
              <p className="text-xs text-white/50 mt-3">
                <Link to="/connexion" className="underline text-[#FFCC00]">Connectez-vous</Link> pour vous abonner.
              </p>
            )}
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-0 border border-black border-t-0">
          {[
            { n: "+3×", l: "Plus de visibilité dans l'annuaire" },
            { n: "24h", l: "Accès anticipé aux nouveaux projets" },
            { n: "0€", l: "Frais cachés. Annulation libre." },
          ].map((s, i) => (
            <div key={i} className={`p-8 ${i < 2 ? "border-r border-black/10" : ""}`}>
              <div className="font-display text-4xl font-black text-[#6B8E23] tracking-tighter">{s.n}</div>
              <div className="text-sm text-black/60 mt-2">{s.l}</div>
            </div>
          ))}
        </div>
      </main>
      <Footer />
    </div>
  );
}
