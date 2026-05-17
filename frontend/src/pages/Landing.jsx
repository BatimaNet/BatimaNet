import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { ArrowRight, Hammer, Compass, HardHat, Building2, Ruler, Wrench } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

const HERO_IMG = "https://images.unsplash.com/photo-1487958449943-2429e8be8625?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA0MTJ8MHwxfHNlYXJjaHwyfHxtb2Rlcm4lMjBhcmNoaXRlY3R1cmUlMjBidWlsZGluZ3xlbnwwfHx8fDE3NzkwNTg2NDh8MA&ixlib=rb-4.1.0&q=85";
const PROJ_IMG_1 = "https://images.unsplash.com/photo-1488972685288-c3fd157d7c7a?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA0MTJ8MHwxfHNlYXJjaHwxfHxtb2Rlcm4lMjBhcmNoaXRlY3R1cmUlMjBidWlsZGluZ3xlbnwwfHx8fDE3NzkwNTg2NDh8MA&ixlib=rb-4.1.0&q=85";
const PROJ_IMG_2 = "https://images.unsplash.com/photo-1628745277862-bc0b2d68c50c?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NDk1Nzd8MHwxfHNlYXJjaHwzfHxtb2Rlcm4lMjBpbnRlcmlvciUyMHJlbm92YXRpb258ZW58MHx8fHwxNzc5MDU4NjQ4fDA&ixlib=rb-4.1.0&q=85";

const TRADES = ["Architectes", "Bureaux d'études", "Maçons", "Charpentiers", "Électriciens", "Plombiers", "Couvreurs", "Carreleurs", "Peintres", "Menuisiers", "Façadiers", "Chauffagistes"];

export default function Landing() {
  const [stats, setStats] = useState({ professionals: 0, clients: 0, projects: 0, proposals: 0 });
  useEffect(() => {
    api.get("/stats").then((r) => setStats(r.data)).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-white">
      <Navbar />

      {/* HERO */}
      <section className="relative border-b border-black/10">
        <div className="mx-auto max-w-7xl px-6 py-20 lg:py-32 grid gap-12 lg:grid-cols-12 items-end">
          <div className="lg:col-span-7">
            <div className="overline mb-6 text-[#FF3300]" data-testid="hero-overline">Le réseau du bâtiment / 2026</div>
            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-black leading-[0.95] tracking-tighter">
              Construire <span className="italic font-light">ensemble.</span><br />
              Du projet <br />à la <span className="text-[#FF3300]">livraison.</span>
            </h1>
            <p className="mt-8 max-w-xl text-lg text-black/70 leading-relaxed">
              La première plateforme française qui connecte architectes, bureaux d'études, entreprises de travaux et artisans aux propriétaires et organisations en quête d'expertise.
            </p>
            <div className="mt-10 flex gap-4 flex-wrap">
              <Link to="/inscription">
                <Button data-testid="cta-join" size="lg" className="rounded-none bg-[#FF3300] hover:bg-black text-white px-8 py-6 text-base">
                  Rejoindre le réseau <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/projets">
                <Button data-testid="cta-projects" size="lg" variant="outline" className="rounded-none border-black hover:bg-black hover:text-white px-8 py-6 text-base">
                  Voir les appels d'offres
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="relative border border-black/10">
              <img src={HERO_IMG} alt="Architecture moderne" className="w-full h-[480px] object-cover" />
              <div className="absolute bottom-0 left-0 right-0 bg-white p-6 border-t border-black/10">
                <div className="overline mb-2">En direct</div>
                <div className="font-display text-2xl font-bold">{stats.projects} projets actifs</div>
                <div className="text-sm text-black/60">{stats.professionals} professionnels référencés</div>
              </div>
              <div className="absolute -left-4 -top-4 w-16 h-16 bg-[#FFCC00] flex items-center justify-center">
                <span className="font-display text-2xl font-black">01</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* MARQUEE */}
      <section className="border-b border-black/10 bg-black text-white overflow-hidden">
        <div className="marquee py-6">
          {[...TRADES, ...TRADES].map((t, i) => (
            <span key={i} className="font-display text-3xl font-bold tracking-tight px-8 whitespace-nowrap">
              {t} <span className="text-[#FF3300]">/</span>
            </span>
          ))}
        </div>
      </section>

      {/* BENTO STATS */}
      <section className="border-b border-black/10">
        <div className="mx-auto max-w-7xl px-6 py-20 grid grid-cols-1 md:grid-cols-12 gap-6">
          <div className="md:col-span-4 border border-black/10 p-8">
            <div className="overline mb-3 text-black/50">01 / Pour les clients</div>
            <h3 className="font-display text-3xl font-bold mb-3">Publiez votre projet</h3>
            <p className="text-sm text-black/70">Décrivez vos besoins. Recevez des devis qualifiés en quelques heures.</p>
            <Building2 className="mt-8 h-12 w-12 text-[#FF3300]" />
          </div>
          <div className="md:col-span-4 border border-black/10 p-8 bg-black text-white">
            <div className="overline mb-3 text-white/60">02 / Pour les pros</div>
            <h3 className="font-display text-3xl font-bold mb-3">Trouvez des chantiers</h3>
            <p className="text-sm text-white/70">Accédez à des appels d'offres ciblés. Soumissionnez en un clic.</p>
            <HardHat className="mt-8 h-12 w-12 text-[#FFCC00]" />
          </div>
          <div className="md:col-span-4 border border-black/10 p-8">
            <div className="overline mb-3 text-black/50">03 / Pour tous</div>
            <h3 className="font-display text-3xl font-bold mb-3">Échangez & évaluez</h3>
            <p className="text-sm text-black/70">Messagerie intégrée et système d'avis vérifiés.</p>
            <Compass className="mt-8 h-12 w-12 text-[#FF3300]" />
          </div>

          <div className="md:col-span-7 border border-black/10 p-0 overflow-hidden">
            <img src={PROJ_IMG_1} alt="Projet d'architecture" className="w-full h-72 object-cover" />
          </div>
          <div className="md:col-span-5 border border-black/10 p-8 flex flex-col justify-between">
            <div>
              <div className="overline text-[#FF3300] mb-3">Réalisations</div>
              <h3 className="font-display text-3xl font-bold leading-tight">Du gros œuvre au second œuvre.</h3>
              <p className="mt-4 text-sm text-black/70">Construction neuve, rénovation, extension, aménagement : tous les corps de métier réunis sur une seule plateforme.</p>
            </div>
            <div className="grid grid-cols-3 gap-4 mt-6 pt-6 border-t border-black/10">
              <div><div className="font-display text-3xl font-black">{stats.professionals}+</div><div className="overline text-black/50">Pros</div></div>
              <div><div className="font-display text-3xl font-black">{stats.projects}+</div><div className="overline text-black/50">Projets</div></div>
              <div><div className="font-display text-3xl font-black">{stats.proposals}+</div><div className="overline text-black/50">Devis</div></div>
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-b border-black/10">
        <div className="mx-auto max-w-7xl px-6 py-24">
          <div className="overline text-[#FF3300] mb-4">Méthode</div>
          <h2 className="font-display text-4xl lg:text-5xl font-black tracking-tighter mb-16">Comment ça marche ?</h2>

          <div className="grid md:grid-cols-3 gap-0 border border-black/10">
            {[
              { n: "01", title: "Créez votre compte", desc: "En tant que client ou professionnel. Gratuit et rapide.", icon: Ruler },
              { n: "02", title: "Publiez ou répondez", desc: "Clients : décrivez votre projet. Pros : envoyez vos devis.", icon: Hammer },
              { n: "03", title: "Démarrez le chantier", desc: "Échangez, négociez, contractualisez et livrez.", icon: Wrench },
            ].map((s, i) => (
              <div key={i} className={`p-10 ${i < 2 ? "border-r border-black/10" : ""}`}>
                <div className="font-display text-6xl font-black text-[#FF3300] mb-6">{s.n}</div>
                <s.icon className="h-8 w-8 mb-4" />
                <h3 className="font-display text-2xl font-bold mb-2">{s.title}</h3>
                <p className="text-sm text-black/60">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-black text-white">
        <div className="mx-auto max-w-7xl px-6 py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7">
            <div className="overline text-[#FFCC00] mb-4">Rejoignez la communauté</div>
            <h2 className="font-display text-4xl lg:text-6xl font-black leading-none tracking-tighter">
              Votre prochain chantier <br /><span className="text-[#FF3300]">commence ici.</span>
            </h2>
          </div>
          <div className="lg:col-span-5 flex flex-col gap-4">
            <Link to="/inscription?role=client">
              <Button data-testid="cta-client" size="lg" className="w-full rounded-none bg-white text-black hover:bg-[#FF3300] hover:text-white py-7">
                Je suis client — Publier un projet
              </Button>
            </Link>
            <Link to="/inscription?role=professional">
              <Button data-testid="cta-pro" size="lg" variant="outline" className="w-full rounded-none border-white text-white hover:bg-white hover:text-black py-7">
                Je suis pro — Rejoindre le réseau
              </Button>
            </Link>
            <img src={PROJ_IMG_2} alt="Rénovation intérieure" className="mt-4 w-full h-48 object-cover" />
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
