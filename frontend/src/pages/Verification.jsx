import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useAuth } from "@/context/AuthContext";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ShieldCheck, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

export default function Verification() {
  const { user, refreshMe } = useAuth();
  const nav = useNavigate();
  const [form, setForm] = useState({ siret: "", kbis_number: "", legal_name: "", kbis_doc_url: "" });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    api.get("/verification/me").then((r) => {
      if (r.data) {
        setForm((f) => ({
          siret: r.data.siret || "",
          kbis_number: r.data.kbis_number || "",
          legal_name: r.data.legal_name || "",
          kbis_doc_url: r.data.kbis_doc_url || "",
        }));
      }
    }).catch(() => {});
  }, [user]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/verification/submit", form);
      await refreshMe();
      toast.success("Identité vérifiée ! Votre profil est désormais actif.");
      nav("/dashboard");
    } catch (e) {
      toast.error(formatApiError(e.response?.data?.detail));
    } finally { setLoading(false); }
  };

  const isVerified = user?.is_verified;

  return (
    <div className="min-h-screen bg-white">
      <Navbar />
      <main className="mx-auto max-w-3xl px-6 py-12">
        {isVerified ? (
          <div className="border border-[#FFCC00] bg-[#FFCC00]/10 p-6 flex items-center gap-3 mb-8">
            <ShieldCheck className="h-8 w-8 text-[#FFCC00]" />
            <div>
              <div className="overline">Identité vérifiée</div>
              <div className="text-sm">Votre profil est public et vous pouvez soumettre des devis.</div>
            </div>
          </div>
        ) : (
          <div className="border border-[#6B8E23] bg-[#6B8E23]/5 p-6 flex items-center gap-3 mb-8">
            <AlertTriangle className="h-8 w-8 text-[#6B8E23]" />
            <div>
              <div className="overline text-[#6B8E23]">Vérification obligatoire</div>
              <div className="text-sm">Votre profil n'est pas encore visible dans l'annuaire et vous ne pouvez pas soumettre de devis. Complétez la vérification ci-dessous.</div>
            </div>
          </div>
        )}

        <div className="overline text-[#6B8E23] mb-3">Vérification d'identité</div>
        <h1 className="font-display text-4xl font-black tracking-tighter mb-2">Identité légale</h1>
        <p className="text-sm text-black/60 mb-8">
          Ces informations garantissent la confiance des clients. Elles sont visibles uniquement par les Clients Premium et par BâtimaNet.
        </p>

        <form onSubmit={submit} className="space-y-5">
          <div>
            <Label className="overline">Raison sociale</Label>
            <Input data-testid="verif-legal-name" required value={form.legal_name} onChange={(e) => set("legal_name", e.target.value)} className="rounded-none border-black mt-2 h-12" placeholder="SARL Mon Entreprise" />
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <Label className="overline">N° SIRET (14 chiffres)</Label>
              <Input data-testid="verif-siret" required value={form.siret} onChange={(e) => set("siret", e.target.value)} className="rounded-none border-black mt-2 h-12" placeholder="82394765400023" />
            </div>
            <div>
              <Label className="overline">N° Kbis</Label>
              <Input data-testid="verif-kbis" required value={form.kbis_number} onChange={(e) => set("kbis_number", e.target.value)} className="rounded-none border-black mt-2 h-12" placeholder="B 823 947 654" />
            </div>
          </div>
          <div>
            <Label className="overline">URL du Kbis (PDF) — optionnel</Label>
            <Input data-testid="verif-doc-url" value={form.kbis_doc_url} onChange={(e) => set("kbis_doc_url", e.target.value)} className="rounded-none border-black mt-2 h-12" placeholder="https://…/mon-kbis.pdf" />
          </div>
          <Button data-testid="verif-submit" type="submit" disabled={loading} className="w-full rounded-none bg-[#6B8E23] hover:bg-black text-white h-12">
            {loading ? "Vérification…" : isVerified ? "Mettre à jour" : "Soumettre pour vérification"}
          </Button>
          <p className="text-xs text-black/40 text-center">
            La vérification est instantanée en mode démo (simulation d'approbation automatique).
          </p>
        </form>
      </main>
      <Footer />
    </div>
  );
}
