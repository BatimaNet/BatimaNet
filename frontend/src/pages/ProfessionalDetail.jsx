import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { api, formatApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Star, MapPin, MessageCircle, Building, Crown, BarChart3, Clock, Award, TrendingUp, ShieldCheck, Lock, ArrowRight } from "lucide-react";
import { toast } from "sonner";

const AVATAR_FALLBACK = "https://images.unsplash.com/photo-1720501828093-c792c10e3f0b?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzNDR8MHwxfHNlYXJjaHwyfHxhcmNoaXRlY3QlMjBwb3J0cmFpdCUyMHNtaWxpbmd8ZW58MHx8fHwxNzc5MDU4NjQ4fDA&ixlib=rb-4.1.0&q=85";

export default function ProfessionalDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [pro, setPro] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [stats, setStats] = useState(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");

  const load = async () => {
    const a = await api.get(`/users/${id}`);
    setPro(a.data);
    const b = await api.get(`/reviews/${id}`);
    setReviews(b.data);
    if (a.data?.is_premium) {
      try {
        const s = await api.get(`/users/${id}/stats`);
        setStats(s.data);
      } catch {}
    }
  };
  useEffect(() => { load(); }, [id]);

  if (!pro) return <div className="p-12 text-center overline">Chargement…</div>;

  const submitReview = async (e) => {
    e.preventDefault();
    try {
      await api.post("/reviews", { professional_id: id, rating, comment });
      toast.success("Avis publié");
      setComment(""); load();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-7xl px-6 py-12 grid lg:grid-cols-12 gap-10">
        <div className="lg:col-span-4">
          <img src={pro.avatar_url || AVATAR_FALLBACK} alt={pro.name} className="w-full aspect-square object-cover border border-black" />
          <div className="border border-black border-t-0 p-6">
            {pro.is_premium && (
              <div className="bg-[#FFCC00] text-black px-3 py-1 overline inline-flex items-center gap-1 mb-3">
                <Crown className="h-3 w-3" /> Pro Premium
              </div>
            )}
            <div className="overline text-[#6B8E23] mb-2">{pro.profession || "Professionnel"}</div>
            <h1 data-testid="pro-name" className="font-display text-3xl font-black tracking-tighter">{pro.name}</h1>
            {pro.company && <div className="text-sm mt-1 flex items-center gap-2"><Building className="h-3 w-3" />{pro.company}</div>}
            {pro.location && <div className="text-sm mt-1 flex items-center gap-2 text-black/60"><MapPin className="h-3 w-3" />{pro.location}</div>}
            {pro.avg_rating && (
              <div className="flex items-center gap-1 mt-4">
                {[1,2,3,4,5].map(i => <Star key={i} className={`h-4 w-4 ${i <= Math.round(pro.avg_rating) ? "fill-[#FFCC00] text-[#FFCC00]" : "text-black/20"}`} />)}
                <span className="ml-2 font-bold text-sm">{pro.avg_rating} ({pro.review_count})</span>
              </div>
            )}
            {user && user.id !== pro.id && (
              <Button data-testid="contact-btn" onClick={() => nav(`/messages/${pro.id}`)} className="mt-6 w-full rounded-none bg-[#6B8E23] hover:bg-black text-white">
                <MessageCircle className="mr-2 h-4 w-4" /> Contacter
              </Button>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-10">
          {pro.bio && (
            <section>
              <div className="overline mb-3">À propos</div>
              <p className="text-sm leading-relaxed whitespace-pre-wrap">{pro.bio}</p>
            </section>
          )}

          {pro.specialties?.length > 0 && (
            <section>
              <div className="overline mb-3">Spécialités</div>
              <div className="flex flex-wrap gap-2">
                {pro.specialties.map((s, i) => (
                  <span key={i} className="border border-black px-3 py-1 text-sm">{s}</span>
                ))}
              </div>
            </section>
          )}

          {pro.is_premium && stats && (
            <section data-testid="public-stats">
              <div className="flex items-center gap-2 mb-3">
                <Crown className="h-4 w-4 text-[#FFCC00]" />
                <div className="overline text-[#FFCC00]">Statistiques certifiées — Pro Premium</div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-0 border border-black">
                <div className="p-5 border-r border-b md:border-b-0 border-black/10">
                  <Award className="h-5 w-5 text-[#6B8E23] mb-2" />
                  <div className="font-display text-3xl font-black tracking-tighter">{stats.projects_delivered}</div>
                  <div className="overline text-black/50 mt-1">Projets livrés</div>
                </div>
                <div className="p-5 border-r border-b md:border-b-0 border-black/10">
                  <TrendingUp className="h-5 w-5 text-[#6B8E23] mb-2" />
                  <div className="font-display text-3xl font-black tracking-tighter">{stats.acceptance_rate}%</div>
                  <div className="overline text-black/50 mt-1">Taux d'acceptation</div>
                </div>
                <div className="p-5 border-r border-black/10">
                  <Clock className="h-5 w-5 text-[#6B8E23] mb-2" />
                  <div className="font-display text-3xl font-black tracking-tighter">
                    {stats.avg_response_hours !== null ? `${stats.avg_response_hours}h` : "—"}
                  </div>
                  <div className="overline text-black/50 mt-1">Délai de réponse</div>
                </div>
                <div className="p-5">
                  <BarChart3 className="h-5 w-5 text-[#6B8E23] mb-2" />
                  <div className="font-display text-3xl font-black tracking-tighter">{stats.total_quoted}</div>
                  <div className="overline text-black/50 mt-1">Devis envoyés</div>
                </div>
              </div>
              <p className="text-xs text-black/50 mt-2">
                Données vérifiées par BâtimaNet · Membre depuis {stats.member_since ? new Date(stats.member_since).toLocaleDateString("fr-FR", { month: "long", year: "numeric" }) : "—"}
              </p>
            </section>
          )}

          {pro.is_verified && (
            <section data-testid="legal-section">
              <div className="flex items-center gap-2 mb-3">
                <ShieldCheck className="h-4 w-4 text-[#FFCC00]" />
                <div className="overline text-[#FFCC00]">Identité vérifiée par BâtimaNet</div>
              </div>
              {pro.siret ? (
                <div className="border border-black p-6 grid sm:grid-cols-3 gap-4 text-sm">
                  <div>
                    <div className="overline text-black/50 text-[10px] mb-1">Raison sociale</div>
                    <div className="font-display font-bold">{pro.legal_name}</div>
                  </div>
                  <div>
                    <div className="overline text-black/50 text-[10px] mb-1">SIRET</div>
                    <div className="font-mono">{pro.siret}</div>
                  </div>
                  <div>
                    <div className="overline text-black/50 text-[10px] mb-1">N° Kbis</div>
                    <div className="font-mono">{pro.kbis_number}</div>
                  </div>
                  {pro.kbis_doc_url && (
                    <div className="sm:col-span-3 pt-3 border-t border-black/10">
                      <a href={pro.kbis_doc_url} target="_blank" rel="noopener" className="text-[#6B8E23] underline text-xs">Télécharger l'extrait Kbis (PDF)</a>
                    </div>
                  )}
                </div>
              ) : (
                <div data-testid="legal-locked" className="border border-black p-6 bg-black text-white">
                  <div className="flex items-start gap-3">
                    <Lock className="h-6 w-6 text-[#FFCC00] mt-1 shrink-0" />
                    <div className="flex-1">
                      <div className="font-display text-xl font-bold mb-2">Coordonnées légales masquées</div>
                      <p className="text-sm text-white/70 mb-4">
                        Raison sociale, SIRET et numéro Kbis sont accessibles aux abonnés <strong>Client Premium</strong> (4,99 €/mois). BâtimaNet certifie que ce professionnel est légalement enregistré.
                      </p>
                      <Link to="/client-premium">
                        <Button data-testid="unlock-legal-btn" className="rounded-none bg-[#6B8E23] hover:bg-[#FFCC00] hover:text-black text-white">
                          Débloquer — 4,99 €/mois <ArrowRight className="ml-2 h-3 w-3" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </section>
          )}

          {pro.portfolio?.length > 0 && (
            <section>
              <div className="overline mb-3">Réalisations</div>
              <div className="grid md:grid-cols-2 gap-4">
                {pro.portfolio.map((p, i) => (
                  <div key={i} className="border border-black/10">
                    {p.image_url && <img src={p.image_url} alt={p.title} className="w-full h-48 object-cover" />}
                    <div className="p-4">
                      <div className="font-display font-bold">{p.title}</div>
                      <p className="text-sm text-black/60 mt-1">{p.description}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="font-display text-3xl font-bold tracking-tighter mb-4">Avis ({reviews.length})</h2>
            {user?.role === "client" && (
              <form onSubmit={submitReview} className="border border-black p-6 mb-6">
                <div className="overline mb-3">Laisser un avis</div>
                <div className="flex gap-1 mb-3">
                  {[1,2,3,4,5].map(i => (
                    <button data-testid={`star-${i}`} key={i} type="button" onClick={() => setRating(i)}>
                      <Star className={`h-6 w-6 ${i <= rating ? "fill-[#FFCC00] text-[#FFCC00]" : "text-black/20"}`} />
                    </button>
                  ))}
                </div>
                <Textarea data-testid="review-comment" required value={comment} onChange={(e) => setComment(e.target.value)} className="rounded-none border-black" rows={3} placeholder="Votre expérience…" />
                <Button data-testid="review-submit" type="submit" className="mt-3 rounded-none bg-[#6B8E23] hover:bg-black text-white">Publier l'avis</Button>
              </form>
            )}
            <div className="border border-black/10">
              {reviews.map((r) => (
                <div key={r.id} className="p-5 border-b border-black/10">
                  <div className="flex items-center justify-between">
                    <div className="font-display font-bold">{r.author_name}</div>
                    <div className="flex gap-0.5">
                      {[1,2,3,4,5].map(i => <Star key={i} className={`h-3 w-3 ${i <= r.rating ? "fill-[#FFCC00] text-[#FFCC00]" : "text-black/20"}`} />)}
                    </div>
                  </div>
                  <p className="text-sm mt-2 text-black/80">{r.comment}</p>
                </div>
              ))}
              {reviews.length === 0 && <div className="p-6 text-sm text-center text-black/60">Aucun avis pour le moment.</div>}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </div>
  );
}
