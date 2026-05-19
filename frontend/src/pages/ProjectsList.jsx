import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { api } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { Search, Plus, ArrowRight, MapPin } from "lucide-react";

export default function ProjectsList() {
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [location, setLocation] = useState("");
  const [items, setItems] = useState([]);

  const load = () => {
    api.get("/projects", { params: { q: q || undefined, location: location || undefined } }).then((r) => setItems(r.data));
  };
  useEffect(() => { load(); }, []);

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-7xl px-6 py-12">
        <div className="flex items-end justify-between mb-10 flex-wrap gap-4">
          <div>
            <div className="overline text-[#6B8E23] mb-2">Marketplace</div>
            <h1 className="font-display text-5xl font-black tracking-tighter">Appels d'offres</h1>
            <p className="text-sm text-black/60 mt-2">{items.length} projets ouverts à candidature</p>
          </div>
          {user?.role === "client" && (
            <Link to="/projets/nouveau">
              <Button data-testid="list-new-btn" className="rounded-none bg-[#6B8E23] hover:bg-black text-white">
                <Plus className="mr-2 h-4 w-4" /> Publier un projet
              </Button>
            </Link>
          )}
        </div>

        <div className="border border-black p-4 grid md:grid-cols-[1fr_1fr_auto] gap-3 mb-8">
          <Input data-testid="search-q" placeholder="Rechercher un projet…" value={q} onChange={(e) => setQ(e.target.value)} className="rounded-none border-black h-12" />
          <Input data-testid="search-location" placeholder="Ville / Région" value={location} onChange={(e) => setLocation(e.target.value)} className="rounded-none border-black h-12" />
          <Button data-testid="search-btn" onClick={load} className="rounded-none bg-black hover:bg-[#6B8E23] text-white h-12 px-8">
            <Search className="mr-2 h-4 w-4" /> Filtrer
          </Button>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-0 border border-black/10">
          {items.map((p, i) => (
            <Link key={p.id} to={`/projets/${p.id}`} data-testid={`projcard-${p.id}`} className="group p-8 border-r border-b border-black/10 hover:bg-black hover:text-white transition-colors">
              <div className="overline text-[#6B8E23] group-hover:text-[#FFCC00] mb-3">{p.category}</div>
              <h3 className="font-display text-2xl font-bold tracking-tight mb-3 leading-tight">{p.title}</h3>
              <p className="text-sm opacity-70 line-clamp-3 mb-4">{p.description}</p>
              <div className="flex justify-between items-end pt-4 border-t border-black/10 group-hover:border-white/20">
                <div className="text-xs opacity-60 flex items-center gap-1"><MapPin className="h-3 w-3" />{p.location}</div>
                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </div>
            </Link>
          ))}
        </div>

        {items.length === 0 && (
          <div className="border border-black/10 p-16 text-center text-black/60">
            Aucun projet ne correspond à vos critères.
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
