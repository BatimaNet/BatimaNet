import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { api } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, MapPin, Briefcase, ArrowRight, Crown, ShieldCheck } from "lucide-react";

const AVATAR_FALLBACK = "https://images.unsplash.com/photo-1720501828093-c792c10e3f0b?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjAzNDR8MHwxfHNlYXJjaHwyfHxhcmNoaXRlY3QlMjBwb3J0cmFpdCUyMHNtaWxpbmd8ZW58MHx8fHwxNzc5MDU4NjQ4fDA&ixlib=rb-4.1.0&q=85";

export default function ProfessionalsList() {
  const [q, setQ] = useState("");
  const [profession, setProfession] = useState("");
  const [location, setLocation] = useState("");
  const [items, setItems] = useState([]);

  const load = () => {
    api.get("/professionals", { params: { q: q || undefined, profession: profession || undefined, location: location || undefined } })
      .then((r) => setItems(r.data));
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-7xl px-6 py-12">
        <div className="overline text-[#6B8E23] mb-3">Annuaire</div>
        <h1 className="font-display text-5xl font-black tracking-tighter mb-2">Professionnels</h1>
        <p className="text-sm text-black/60 mb-10">{items.length} pros disponibles</p>

        <div className="border border-black p-4 grid md:grid-cols-4 gap-3 mb-10">
          <Input data-testid="pro-q" placeholder="Nom, entreprise…" value={q} onChange={(e) => setQ(e.target.value)} className="rounded-none border-black h-12" />
          <Input data-testid="pro-profession" placeholder="Métier (architecte…)" value={profession} onChange={(e) => setProfession(e.target.value)} className="rounded-none border-black h-12" />
          <Input data-testid="pro-location" placeholder="Ville" value={location} onChange={(e) => setLocation(e.target.value)} className="rounded-none border-black h-12" />
          <Button data-testid="pro-search-btn" onClick={load} className="rounded-none bg-black hover:bg-[#6B8E23] text-white h-12">
            <Search className="mr-2 h-4 w-4" /> Filtrer
          </Button>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-0 border border-black/10">
          {items.map((u) => (
            <Link key={u.id} to={`/professionnels/${u.id}`} data-testid={`pro-${u.id}`} className={`relative border-r border-b border-black/10 p-6 hover:bg-black hover:text-white transition-colors group ${u.is_premium ? "ring-2 ring-[#FFCC00] ring-inset" : ""}`}>
              {u.is_premium && (
                <div className="absolute top-0 right-0 bg-[#FFCC00] text-black px-2 py-1 overline flex items-center gap-1">
                  <Crown className="h-3 w-3" /> Premium
                </div>
              )}
              <div className="flex gap-4">
                <img src={u.avatar_url || AVATAR_FALLBACK} alt={u.name} className="h-16 w-16 object-cover border border-black/10" />
                <div className="flex-1">
                  <div className="overline text-[#6B8E23] group-hover:text-[#FFCC00]">{u.profession || "Pro"}</div>
                  <div className="font-display text-xl font-bold tracking-tight mt-1 flex items-center gap-2">
                    {u.name}
                    {u.is_verified && <ShieldCheck className="h-4 w-4 text-[#FFCC00]" title="Identité vérifiée" />}
                  </div>
                  {u.company && <div className="text-xs opacity-60 mt-0.5">{u.company}</div>}
                </div>
              </div>
              {u.bio && <p className="mt-4 text-sm opacity-70 line-clamp-2">{u.bio}</p>}
              <div className="mt-4 pt-4 border-t border-black/10 group-hover:border-white/20 flex justify-between text-xs">
                <span className="flex items-center gap-1 opacity-60"><MapPin className="h-3 w-3" />{u.location || "—"}</span>
                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          ))}
        </div>

        {items.length === 0 && (
          <div className="border border-black/10 p-16 text-center text-black/60">
            <Briefcase className="mx-auto h-8 w-8 mb-3 text-black/30" />
            Aucun professionnel ne correspond à votre recherche.
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
