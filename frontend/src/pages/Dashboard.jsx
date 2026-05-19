import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Plus, Inbox, Briefcase, Star, ArrowRight, Crown, ShieldCheck, AlertTriangle } from "lucide-react";

const StatCard = ({ label, value, accent }) => (
  <div className={`border border-black/10 p-6 ${accent ? "bg-black text-white" : "bg-white"}`}>
    <div className="overline opacity-60 mb-2">{label}</div>
    <div className="font-display text-4xl font-black tracking-tighter">{value}</div>
  </div>
);

export default function Dashboard() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [allProjects, setAllProjects] = useState([]);
  const [commission, setCommission] = useState(null);
  const [myStats, setMyStats] = useState(null);

  useEffect(() => {
    if (!user) return;
    if (user.role === "client" || user.role === "admin") {
      api.get("/projects", { params: { mine: true } }).then((r) => setProjects(r.data));
    }
    if (user.role === "professional") {
      api.get("/proposals/mine").then((r) => setProposals(r.data));
      api.get("/projects").then((r) => setAllProjects(r.data.slice(0, 6)));
      api.get("/commissions/mine").then((r) => setCommission(r.data)).catch(() => {});
      api.get(`/users/${user.id}/stats`).then((r) => setMyStats(r.data)).catch(() => {});
    }
  }, [user]);

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-7xl px-6 py-12">
        <div className="overline text-[#6B8E23] mb-3">Tableau de bord</div>
        <h1 className="font-display text-4xl lg:text-5xl font-black tracking-tighter mb-2" data-testid="dashboard-title">
          Bonjour, {user?.name?.split(" ")[0]}.
        </h1>
        <p className="text-sm text-black/60 mb-10">{user?.role === "client" ? "Gérez vos appels d'offres et choisissez les meilleurs pros." : user?.role === "professional" ? "Trouvez des chantiers et suivez vos devis." : "Console d'administration."}</p>

        {user?.role === "client" && (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
              <StatCard label="Mes projets" value={projects.length} accent />
              <StatCard label="Devis reçus" value={projects.reduce((s, p) => s + (p.proposals?.length || 0), 0)} />
              <StatCard label="Actifs" value={projects.filter(p => p.status === "open").length} />
              <StatCard label="Statut" value="Premium" />
            </div>

            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-3xl font-bold tracking-tighter">Mes appels d'offres</h2>
              <Link to="/projets/nouveau">
                <Button data-testid="new-project-btn" className="rounded-none bg-[#6B8E23] hover:bg-black text-white">
                  <Plus className="mr-2 h-4 w-4" /> Nouveau projet
                </Button>
              </Link>
            </div>

            <div className="border border-black/10">
              {projects.length === 0 && (
                <div className="p-12 text-center">
                  <Briefcase className="mx-auto h-10 w-10 text-black/30 mb-3" />
                  <p className="text-sm text-black/60 mb-4">Vous n'avez pas encore publié de projet.</p>
                  <Link to="/projets/nouveau"><Button className="rounded-none bg-black hover:bg-[#6B8E23] text-white">Publier maintenant</Button></Link>
                </div>
              )}
              {projects.map((p) => (
                <Link key={p.id} to={`/projets/${p.id}`} data-testid={`proj-${p.id}`} className="flex justify-between items-center p-6 border-b border-black/10 hover:bg-black/5 transition-colors">
                  <div>
                    <div className="font-display text-xl font-bold">{p.title}</div>
                    <div className="text-xs text-black/60 mt-1">{p.category} · {p.location}</div>
                  </div>
                  <div className="text-right">
                    <div className="overline text-[#6B8E23]">{p.proposals?.length || 0} devis</div>
                    <ArrowRight className="ml-auto mt-2 h-4 w-4" />
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}

        {user?.role === "professional" && (
          <>
            {!user.is_verified && (
              <Link to="/verification" data-testid="verif-banner" className="block mb-6 border border-[#6B8E23] bg-[#6B8E23] text-white p-6 hover:bg-black transition-colors">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="h-8 w-8 text-white" />
                    <div>
                      <div className="overline text-white/80">Action requise</div>
                      <div className="font-display text-xl font-bold">Vérifiez votre identité pour activer votre compte</div>
                      <div className="text-xs opacity-80 mt-1">Sans vérification, votre profil n'apparaît pas dans l'annuaire.</div>
                    </div>
                  </div>
                  <ArrowRight className="h-5 w-5" />
                </div>
              </Link>
            )}
            {user.is_verified && (
              <div className="mb-6 border border-[#FFCC00] bg-[#FFCC00]/10 p-4 flex items-center gap-3">
                <ShieldCheck className="h-6 w-6 text-[#FFCC00]" />
                <div className="text-sm">Identité vérifiée — votre profil est public.</div>
              </div>
            )}
            {!user.is_premium && (
              <Link to="/premium" data-testid="premium-banner" className="block mb-8 border border-black bg-black text-white p-6 hover:bg-[#6B8E23] transition-colors">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex items-center gap-3">
                    <Crown className="h-8 w-8 text-[#FFCC00]" />
                    <div>
                      <div className="overline text-[#FFCC00]">Boostez votre activité</div>
                      <div className="font-display text-xl font-bold">Passez Premium pour 9,99 €/mois</div>
                    </div>
                  </div>
                  <ArrowRight className="h-5 w-5" />
                </div>
              </Link>
            )}
            {user.is_premium && (
              <div className="mb-8 border border-[#FFCC00] bg-[#FFCC00]/10 p-6 flex items-center gap-3">
                <Crown className="h-8 w-8 text-[#FFCC00]" />
                <div>
                  <div className="overline text-black">Pro Premium actif</div>
                  <div className="text-sm">Jusqu'au {user.premium_until ? new Date(user.premium_until).toLocaleDateString("fr-FR") : ""}</div>
                </div>
              </div>
            )}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-10">
              <StatCard label="Mes devis" value={proposals.length} accent />
              <StatCard label="En attente" value={proposals.filter(p => p.status === "pending").length} />
              <StatCard label="Métier" value={user.profession || "—"} />
              <StatCard label="Ville" value={user.location || "—"} />
            </div>

            <h2 className="font-display text-3xl font-bold tracking-tighter mb-6">Appels d'offres récents</h2>
            <div className="grid md:grid-cols-2 gap-4 mb-12">
              {allProjects.map((p) => (
                <Link key={p.id} to={`/projets/${p.id}`} className="border border-black/10 p-6 hover:bg-black hover:text-white transition-colors group">
                  <div className="overline text-[#6B8E23] mb-2 group-hover:text-[#FFCC00]">{p.category}</div>
                  <div className="font-display text-xl font-bold mb-2">{p.title}</div>
                  <p className="text-sm opacity-70 line-clamp-2">{p.description}</p>
                  <div className="mt-4 text-xs opacity-60">{p.location}</div>
                </Link>
              ))}
            </div>

            {myStats && (
              <>
                <h2 className="font-display text-3xl font-bold tracking-tighter mb-2 flex items-center gap-2 flex-wrap">
                  Mes statistiques
                  {user.is_premium ? (
                    <span className="text-[10px] bg-[#FFCC00] text-black px-2 py-0.5 overline">Visible publiquement</span>
                  ) : (
                    <span className="text-[10px] border border-black text-black px-2 py-0.5 overline">Privé</span>
                  )}
                </h2>
                <p className="text-xs text-black/50 mb-6">
                  {user.is_premium
                    ? "Ces données apparaissent sur votre fiche publique pour rassurer les clients."
                    : "Passez Premium pour afficher ces statistiques sur votre profil public."}
                </p>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-12">
                  <StatCard label="Projets livrés" value={myStats.projects_delivered} accent />
                  <StatCard label="Taux d'acceptation" value={`${myStats.acceptance_rate}%`} />
                  <StatCard label="Délai moyen" value={myStats.avg_response_hours !== null ? `${myStats.avg_response_hours}h` : "—"} />
                  <StatCard label="Devis envoyés" value={myStats.total_quoted} />
                </div>
              </>
            )}

            <h2 className="font-display text-3xl font-bold tracking-tighter mb-6">Mes devis envoyés</h2>
            <div className="border border-black/10 mb-12">
              {proposals.length === 0 && <div className="p-8 text-center text-sm text-black/60"><Inbox className="mx-auto h-8 w-8 text-black/30 mb-2" />Aucun devis envoyé pour le moment.</div>}
              {proposals.map((pr) => (
                <div key={pr.id} className="flex justify-between items-center p-6 border-b border-black/10">
                  <div>
                    <div className="font-display text-lg font-bold">{pr.price.toLocaleString()} €</div>
                    <div className="text-xs text-black/60 mt-1">{pr.duration_days ? `${pr.duration_days} jours · ` : ""}{new Date(pr.created_at).toLocaleDateString("fr-FR")}</div>
                  </div>
                  <div className={`overline ${pr.status === "accepted" ? "text-[#FFCC00]" : pr.status === "rejected" ? "text-black/40" : "text-[#6B8E23]"}`}>
                    {pr.status === "accepted" ? "Accepté" : pr.status === "rejected" ? "Refusé" : "En attente"}
                  </div>
                </div>
              ))}
            </div>

            {commission && commission.summary.count > 0 && (
              <>
                <h2 className="font-display text-3xl font-bold tracking-tighter mb-6">Mes commissions</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                  <StatCard label="Devis acceptés" value={commission.summary.count} accent />
                  <StatCard label="CA total" value={`${commission.summary.total_billed.toLocaleString()} €`} />
                  <StatCard label="Commission" value={`${commission.summary.total_commission.toLocaleString()} €`} />
                  <StatCard label="Net pour vous" value={`${commission.summary.total_net.toLocaleString()} €`} />
                </div>
                {commission.summary.saved_by_premium > 0 && (
                  <div className="border border-[#FFCC00] bg-[#FFCC00]/10 p-4 mb-6 text-sm flex items-center gap-2">
                    <Crown className="h-4 w-4 text-[#FFCC00]" />
                    Vous avez économisé <strong>{commission.summary.saved_by_premium.toLocaleString()} €</strong> de commission grâce à Premium.
                  </div>
                )}
                <div className="border border-black/10">
                  {commission.items.map((c) => (
                    <div key={c.id} className="flex justify-between items-center p-5 border-b border-black/10 text-sm">
                      <div>
                        <div className="font-display font-bold">{c.price.toLocaleString()} €</div>
                        <div className="text-xs text-black/60 mt-1">{new Date(c.created_at).toLocaleDateString("fr-FR")} · {c.pro_was_premium ? "Premium (0%)" : "Standard (2%)"}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-black/50">Commission</div>
                        <div className="font-bold text-[#6B8E23]">- {c.commission_amount.toLocaleString()} €</div>
                        <div className="text-xs text-black/50 mt-1">Net : {c.net_amount.toLocaleString()} €</div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
