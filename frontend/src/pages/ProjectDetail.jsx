import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/context/AuthContext";
import { MapPin, Calendar, Wallet, MessageCircle, Trash2, CheckCircle2, XCircle, Crown } from "lucide-react";
import { toast } from "sonner";

export default function ProjectDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [p, setP] = useState(null);
  const [message, setMessage] = useState("");
  const [price, setPrice] = useState("");
  const [duration, setDuration] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = () => api.get(`/projects/${id}`).then((r) => setP(r.data)).catch(() => setP(false));
  useEffect(() => { load(); }, [id]);

  if (p === null) return <div className="p-12 text-center overline">Chargement…</div>;
  if (p === false) return <div className="p-12 text-center">Projet introuvable.</div>;

  const isOwner = user?.id === p.owner_id;
  const canPropose = user?.role === "professional";

  const submitProposal = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post("/proposals", {
        project_id: p.id, message, price: parseFloat(price),
        duration_days: duration ? parseInt(duration) : null,
      });
      toast.success("Devis envoyé !");
      setMessage(""); setPrice(""); setDuration("");
      load();
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setSubmitting(false); }
  };

  const deleteProject = async () => {
    if (!confirm("Supprimer ce projet ?")) return;
    try { await api.delete(`/projects/${p.id}`); toast.success("Supprimé"); nav("/dashboard"); }
    catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  const acceptProposal = async (propId) => {
    if (!confirm("Accepter ce devis ? Les autres devis seront refusés et le projet sera marqué comme attribué.")) return;
    try {
      await api.post(`/proposals/${propId}/accept`);
      toast.success("Devis accepté !");
      load();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  const rejectProposal = async (propId) => {
    try {
      await api.post(`/proposals/${propId}/reject`);
      toast.success("Devis refusé");
      load();
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
  };

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-7xl px-6 py-12 grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8">
          <Link to="/projets" className="overline text-black/50 hover:text-[#6B8E23]">← Retour aux projets</Link>
          <div className="overline text-[#6B8E23] mt-6 mb-2">{p.category}</div>
          <h1 data-testid="project-title" className="font-display text-4xl lg:text-5xl font-black tracking-tighter">{p.title}</h1>

          <div className="flex flex-wrap gap-6 mt-6 text-sm">
            <span className="flex items-center gap-2"><MapPin className="h-4 w-4 text-[#6B8E23]" />{p.location}</span>
            {p.deadline && <span className="flex items-center gap-2"><Calendar className="h-4 w-4 text-[#6B8E23]" />{p.deadline}</span>}
            {(p.budget_min || p.budget_max) && (
              <span className="flex items-center gap-2"><Wallet className="h-4 w-4 text-[#6B8E23]" />
                {p.budget_min ? `${p.budget_min.toLocaleString()} €` : ""} {p.budget_max ? `- ${p.budget_max.toLocaleString()} €` : ""}
              </span>
            )}
          </div>

          <div className="mt-10 border border-black/10 p-8">
            <div className="overline mb-3">Description</div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{p.description}</p>
          </div>

          <div className="mt-10">
            <h2 className="font-display text-3xl font-bold tracking-tighter mb-6">Devis reçus ({p.proposals?.length || 0})</h2>
            {p.status === "awarded" && (
              <div className="mb-4 border border-[#FFCC00] bg-[#FFCC00]/10 px-4 py-3 flex items-center gap-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-[#FFCC00]" /> Ce projet a été attribué.
              </div>
            )}
            <div className="border border-black/10">
              {(p.proposals || []).map((pr) => (
                <div key={pr.id} data-testid={`prop-row-${pr.id}`} className={`p-6 border-b border-black/10 flex justify-between gap-4 ${pr.status === "accepted" ? "bg-[#FFCC00]/10" : pr.status === "rejected" ? "opacity-50" : ""}`}>
                  <div className="flex-1">
                    <Link to={`/professionnels/${pr.professional_id}`} className="font-display text-xl font-bold hover:text-[#6B8E23]">
                      {pr.professional_name}
                    </Link>
                    {pr.professional_company && <div className="text-xs text-black/60">{pr.professional_company}</div>}
                    <p className="text-sm mt-3 whitespace-pre-wrap">{pr.message}</p>
                    {pr.status === "accepted" && (
                      <div className="mt-3 inline-flex items-center gap-1 bg-[#FFCC00] text-black px-2 py-0.5 overline text-[10px]">
                        <CheckCircle2 className="h-3 w-3" /> Devis accepté
                      </div>
                    )}
                    {pr.status === "rejected" && (
                      <div className="mt-3 inline-flex items-center gap-1 border border-black/30 text-black/50 px-2 py-0.5 overline text-[10px]">
                        Refusé
                      </div>
                    )}
                  </div>
                  <div className="text-right shrink-0 min-w-[180px]">
                    <div className="font-display text-2xl font-black text-[#6B8E23]">{pr.price.toLocaleString()} €</div>
                    {pr.duration_days && <div className="text-xs text-black/60">{pr.duration_days} jours</div>}
                    {isOwner && pr.status === "pending" && p.status !== "awarded" && (
                      <div className="flex flex-col gap-2 mt-3">
                        <Button data-testid={`accept-${pr.id}`} size="sm" onClick={() => acceptProposal(pr.id)} className="rounded-none bg-[#6B8E23] hover:bg-black text-white">
                          <CheckCircle2 className="mr-1 h-3 w-3" /> Accepter
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => rejectProposal(pr.id)} className="rounded-none border-black hover:bg-black hover:text-white">
                          <XCircle className="mr-1 h-3 w-3" /> Refuser
                        </Button>
                      </div>
                    )}
                    {isOwner && (
                      <Button size="sm" variant="outline" className="rounded-none mt-2 border-black hover:bg-black hover:text-white" onClick={() => nav(`/messages/${pr.professional_id}`)}>
                        <MessageCircle className="mr-2 h-3 w-3" /> Contacter
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {(!p.proposals || p.proposals.length === 0) && (
                <div className="p-8 text-sm text-center text-black/60">Aucun devis pour le moment.</div>
              )}
            </div>
          </div>
        </div>

        <aside className="lg:col-span-4">
          <div className="border border-black p-6 sticky top-24">
            <div className="overline mb-3">Publié par</div>
            <div className="font-display text-xl font-bold">{p.owner_name}</div>
            <div className="text-xs text-black/60 mt-1">Le {new Date(p.created_at).toLocaleDateString("fr-FR")}</div>

            {isOwner && (
              <Button onClick={deleteProject} variant="outline" className="mt-6 w-full rounded-none border-black hover:bg-[#6B8E23] hover:text-white hover:border-[#6B8E23]">
                <Trash2 className="mr-2 h-4 w-4" /> Supprimer
              </Button>
            )}

            {canPropose && !isOwner && (
              <form onSubmit={submitProposal} className="mt-6 space-y-4 pt-6 border-t border-black/10">
                <div className="overline">Soumettre un devis</div>
                <div>
                  <Label className="overline text-[10px]">Prix (€)</Label>
                  <Input data-testid="prop-price" required type="number" min="0" step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} className="rounded-none border-black mt-1 h-10" />
                </div>
                <div>
                  <Label className="overline text-[10px]">Durée (jours)</Label>
                  <Input data-testid="prop-duration" type="number" value={duration} onChange={(e) => setDuration(e.target.value)} className="rounded-none border-black mt-1 h-10" />
                </div>
                <div>
                  <Label className="overline text-[10px]">Message</Label>
                  <Textarea data-testid="prop-message" required value={message} onChange={(e) => setMessage(e.target.value)} className="rounded-none border-black mt-1" rows={4} placeholder="Détaillez votre proposition…" />
                </div>
                <Button data-testid="prop-submit" type="submit" disabled={submitting} className="w-full rounded-none bg-[#6B8E23] hover:bg-black text-white">
                  {submitting ? "Envoi…" : "Envoyer le devis"}
                </Button>
              </form>
            )}
            {!user && (
              <Link to="/connexion" className="block mt-6"><Button className="w-full rounded-none bg-black hover:bg-[#6B8E23] text-white">Se connecter pour répondre</Button></Link>
            )}
          </div>
        </aside>
      </main>
      <Footer />
    </div>
  );
}
