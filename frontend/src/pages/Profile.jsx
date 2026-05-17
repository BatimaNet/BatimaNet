import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/context/AuthContext";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

export default function Profile() {
  const { user, refreshMe } = useAuth();
  const [form, setForm] = useState(null);
  const [specialty, setSpecialty] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (user) setForm({ ...user, specialties: user.specialties || [], portfolio: user.portfolio || [] }); }, [user]);
  if (!form) return null;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const payload = {
        name: form.name, profession: form.profession, company: form.company,
        location: form.location, phone: form.phone, bio: form.bio,
        specialties: form.specialties, portfolio: form.portfolio, avatar_url: form.avatar_url,
      };
      await api.put("/users/me", payload);
      await refreshMe();
      toast.success("Profil mis à jour");
    } catch (e) { toast.error(formatApiError(e.response?.data?.detail)); }
    finally { setSaving(false); }
  };

  const addSpecialty = () => {
    if (specialty.trim()) {
      set("specialties", [...form.specialties, specialty.trim()]);
      setSpecialty("");
    }
  };
  const removeSpecialty = (i) => set("specialties", form.specialties.filter((_, idx) => idx !== i));

  const addPortfolio = () => set("portfolio", [...form.portfolio, { title: "Nouveau projet", description: "", image_url: "" }]);
  const updatePortfolio = (i, k, v) => set("portfolio", form.portfolio.map((p, idx) => idx === i ? { ...p, [k]: v } : p));
  const removePortfolio = (i) => set("portfolio", form.portfolio.filter((_, idx) => idx !== i));

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-4xl px-6 py-12">
        <div className="overline text-[#FF3300] mb-3">Profil</div>
        <h1 className="font-display text-4xl font-black tracking-tighter mb-10">Mon profil</h1>

        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <Label className="overline">Nom</Label>
              <Input data-testid="prof-name" value={form.name || ""} onChange={(e) => set("name", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
            <div>
              <Label className="overline">Email</Label>
              <Input disabled value={form.email} className="rounded-none border-black mt-2 h-12 bg-black/5" />
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <Label className="overline">Ville</Label>
              <Input value={form.location || ""} onChange={(e) => set("location", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
            <div>
              <Label className="overline">Téléphone</Label>
              <Input value={form.phone || ""} onChange={(e) => set("phone", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
          </div>

          {user.role === "professional" && (
            <>
              <div className="grid md:grid-cols-2 gap-5">
                <div>
                  <Label className="overline">Métier</Label>
                  <Input value={form.profession || ""} onChange={(e) => set("profession", e.target.value)} className="rounded-none border-black mt-2 h-12" />
                </div>
                <div>
                  <Label className="overline">Entreprise</Label>
                  <Input value={form.company || ""} onChange={(e) => set("company", e.target.value)} className="rounded-none border-black mt-2 h-12" />
                </div>
              </div>
              <div>
                <Label className="overline">URL de l'avatar</Label>
                <Input value={form.avatar_url || ""} onChange={(e) => set("avatar_url", e.target.value)} className="rounded-none border-black mt-2 h-12" placeholder="https://…" />
              </div>
            </>
          )}

          <div>
            <Label className="overline">Bio / Présentation</Label>
            <Textarea value={form.bio || ""} onChange={(e) => set("bio", e.target.value)} className="rounded-none border-black mt-2" rows={4} />
          </div>

          {user.role === "professional" && (
            <>
              <div>
                <Label className="overline">Spécialités</Label>
                <div className="flex gap-2 mt-2">
                  <Input value={specialty} onChange={(e) => setSpecialty(e.target.value)} className="rounded-none border-black h-12" placeholder="Ajouter une spécialité…" />
                  <Button type="button" onClick={addSpecialty} className="rounded-none bg-black hover:bg-[#FF3300] text-white h-12 px-6">Ajouter</Button>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {form.specialties.map((s, i) => (
                    <span key={i} className="border border-black px-3 py-1 text-sm flex items-center gap-2">
                      {s}<button onClick={() => removeSpecialty(i)} className="text-[#FF3300]">×</button>
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <Label className="overline">Portfolio</Label>
                  <Button type="button" onClick={addPortfolio} className="rounded-none bg-black hover:bg-[#FF3300] text-white">+ Ajouter</Button>
                </div>
                <div className="space-y-3 mt-3">
                  {form.portfolio.map((p, i) => (
                    <div key={i} className="border border-black/10 p-4 grid md:grid-cols-3 gap-3">
                      <Input value={p.title} onChange={(e) => updatePortfolio(i, "title", e.target.value)} placeholder="Titre" className="rounded-none border-black h-10" />
                      <Input value={p.image_url} onChange={(e) => updatePortfolio(i, "image_url", e.target.value)} placeholder="URL image" className="rounded-none border-black h-10" />
                      <div className="flex gap-2">
                        <Input value={p.description} onChange={(e) => updatePortfolio(i, "description", e.target.value)} placeholder="Description" className="rounded-none border-black h-10" />
                        <Button type="button" onClick={() => removePortfolio(i)} variant="outline" className="rounded-none border-black h-10">×</Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          <Button data-testid="prof-save" onClick={save} disabled={saving} className="rounded-none bg-[#FF3300] hover:bg-black text-white h-12 px-12">
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </main>
      <Footer />
    </div>
  );
}
