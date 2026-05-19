import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

const PROFESSIONS = [
  "Architecte", "Bureau d'études", "Entreprise de travaux", "Maçon", "Charpentier",
  "Électricien", "Plombier", "Couvreur", "Carreleur", "Peintre", "Menuisier",
  "Façadier", "Chauffagiste", "Paysagiste", "Géomètre", "Autre",
];

export default function Register() {
  const { register, formatApiError } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const defaultRole = params.get("role") === "professional" ? "professional" : "client";

  const [form, setForm] = useState({
    role: defaultRole, name: "", email: "", password: "",
    profession: "", company: "", location: "", phone: "", bio: "",
  });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      await register(form);
      toast.success("Compte créé. Bienvenue sur BâtimaNet !");
      nav("/dashboard");
    } catch (e) {
      setErr(formatApiError(e.response?.data?.detail) || "Erreur d'inscription");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen bg-white">
      <div className="mx-auto max-w-2xl px-6 py-12">
        <Link to="/" className="font-display text-3xl font-black tracking-tighter">BÂTIMA<span className="text-[#6B8E23]">NET</span></Link>
        <div className="overline text-[#6B8E23] mt-8 mb-3">Inscription</div>
        <h1 className="font-display text-4xl font-black tracking-tighter mb-2">Rejoignez le réseau.</h1>
        <p className="text-sm text-black/60 mb-10">Déjà inscrit ? <Link to="/connexion" className="text-[#6B8E23] underline">Connexion</Link></p>

        {/* Role switch */}
        <div className="grid grid-cols-2 gap-0 border border-black mb-8">
          {[
            { v: "client", label: "Je suis client", sub: "Propriétaire, organisme" },
            { v: "professional", label: "Je suis pro", sub: "Architecte, artisan, BE" },
          ].map((r) => (
            <button
              key={r.v}
              data-testid={`role-${r.v}`}
              type="button"
              onClick={() => set("role", r.v)}
              className={`p-6 text-left transition-colors ${form.role === r.v ? "bg-black text-white" : "bg-white hover:bg-black/5"}`}
            >
              <div className="overline mb-1">{form.role === r.v ? "Sélectionné" : "Choisir"}</div>
              <div className="font-display text-xl font-bold">{r.label}</div>
              <div className="text-xs opacity-70 mt-1">{r.sub}</div>
            </button>
          ))}
        </div>

        <form onSubmit={submit} className="space-y-5">
          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <Label className="overline">Nom complet</Label>
              <Input data-testid="reg-name" required value={form.name} onChange={(e) => set("name", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
            <div>
              <Label className="overline">Email</Label>
              <Input data-testid="reg-email" type="email" required value={form.email} onChange={(e) => set("email", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <Label className="overline">Mot de passe (6+ caractères)</Label>
              <Input data-testid="reg-password" type="password" required minLength={6} value={form.password} onChange={(e) => set("password", e.target.value)} className="rounded-none border-black mt-2 h-12" />
            </div>
            <div>
              <Label className="overline">Ville / Région</Label>
              <Input data-testid="reg-location" value={form.location} onChange={(e) => set("location", e.target.value)} className="rounded-none border-black mt-2 h-12" placeholder="Paris, Lyon…" />
            </div>
          </div>

          {form.role === "professional" && (
            <>
              <div className="grid md:grid-cols-2 gap-5">
                <div>
                  <Label className="overline">Métier / Profession</Label>
                  <Select value={form.profession} onValueChange={(v) => set("profession", v)}>
                    <SelectTrigger data-testid="reg-profession" className="rounded-none border-black mt-2 h-12"><SelectValue placeholder="Choisir un métier" /></SelectTrigger>
                    <SelectContent>
                      {PROFESSIONS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="overline">Entreprise</Label>
                  <Input data-testid="reg-company" value={form.company} onChange={(e) => set("company", e.target.value)} className="rounded-none border-black mt-2 h-12" />
                </div>
              </div>
              <div>
                <Label className="overline">Présentation</Label>
                <Textarea data-testid="reg-bio" value={form.bio} onChange={(e) => set("bio", e.target.value)} className="rounded-none border-black mt-2" rows={3} placeholder="Décrivez votre expertise…" />
              </div>
            </>
          )}

          <div>
            <Label className="overline">Téléphone (optionnel)</Label>
            <Input data-testid="reg-phone" value={form.phone} onChange={(e) => set("phone", e.target.value)} className="rounded-none border-black mt-2 h-12" />
          </div>

          {err && <div data-testid="reg-error" className="border border-[#6B8E23] bg-[#6B8E23]/5 p-3 text-sm">{err}</div>}

          <Button data-testid="reg-submit" type="submit" disabled={loading} className="w-full rounded-none bg-[#6B8E23] hover:bg-black text-white h-12 text-base">
            {loading ? "Création…" : "Créer mon compte"}
          </Button>
        </form>
      </div>
    </div>
  );
}
