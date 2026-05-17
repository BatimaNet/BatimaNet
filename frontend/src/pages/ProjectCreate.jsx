import { useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const CATEGORIES = ["Construction neuve", "Rénovation", "Extension", "Aménagement intérieur", "Gros œuvre", "Second œuvre", "Bureau d'études", "Architecture", "Toiture", "Plomberie", "Électricité", "Façade", "Paysage"];

export default function ProjectCreate() {
  const nav = useNavigate();
  const [form, setForm] = useState({ title: "", description: "", category: "", location: "", budget_min: "", budget_max: "", deadline: "" });
  const [loading, setLoading] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const payload = {
        ...form,
        budget_min: form.budget_min ? parseFloat(form.budget_min) : null,
        budget_max: form.budget_max ? parseFloat(form.budget_max) : null,
        deadline: form.deadline || null,
      };
      const { data } = await api.post("/projects", payload);
      toast.success("Projet publié !");
      nav(`/projets/${data.id}`);
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <div className="overline text-[#FF3300] mb-3">Nouveau projet</div>
        <h1 className="font-display text-4xl font-black tracking-tighter mb-2">Publier un appel d'offres</h1>
        <p className="text-sm text-black/60 mb-10">Décrivez précisément vos besoins pour recevoir les meilleurs devis.</p>

        <form onSubmit={submit} className="space-y-6">
          <div>
            <Label className="overline">Titre du projet</Label>
            <Input data-testid="proj-title" required value={form.title} onChange={(e) => set("title", e.target.value)} className="rounded-none border-black mt-2 h-12" placeholder="Rénovation maison de ville…" />
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <Label className="overline">Catégorie</Label>
              <Select value={form.category} onValueChange={(v) => set("category", v)}>
                <SelectTrigger data-testid="proj-category" className="rounded-none border-black mt-2 h-12"><SelectValue placeholder="Choisir une catégorie" /></SelectTrigger>
                <SelectContent>{CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div>
              <Label className="overline">Ville / Localisation</Label>
              <Input data-testid="proj-location" required value={form.location} onChange={(e) => set("location", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
          </div>
          <div>
            <Label className="overline">Description détaillée</Label>
            <Textarea data-testid="proj-description" required value={form.description} onChange={(e) => set("description", e.target.value)} className="rounded-none border-black mt-2" rows={8} placeholder="Décrivez le projet, les contraintes, les exigences techniques…" />
          </div>
          <div className="grid md:grid-cols-3 gap-5">
            <div>
              <Label className="overline">Budget min. (€)</Label>
              <Input data-testid="proj-bmin" type="number" min="0" value={form.budget_min} onChange={(e) => set("budget_min", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
            <div>
              <Label className="overline">Budget max. (€)</Label>
              <Input data-testid="proj-bmax" type="number" min="0" value={form.budget_max} onChange={(e) => set("budget_max", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
            <div>
              <Label className="overline">Échéance souhaitée</Label>
              <Input data-testid="proj-deadline" type="date" value={form.deadline} onChange={(e) => set("deadline", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
          </div>

          <Button data-testid="proj-submit" type="submit" disabled={loading} className="w-full rounded-none bg-[#FF3300] hover:bg-black text-white h-12">
            {loading ? "Publication…" : "Publier le projet"}
          </Button>
        </form>
      </main>
      <Footer />
    </div>
  );
}
