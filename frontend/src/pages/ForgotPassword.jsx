import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, formatApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Mail, KeyRound, ShieldCheck, ArrowLeft } from "lucide-react";

export default function ForgotPassword() {
  const nav = useNavigate();
  const [step, setStep] = useState(1); // 1 = email, 2 = code+new password, 3 = success
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [emailDelivered, setEmailDelivered] = useState(true);

  const requestCode = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      const { data } = await api.post("/auth/forgot-password", { email });
      setEmailDelivered(Boolean(data.email_sent));
      setStep(2);
      toast.success("Si cet email existe, un code à 6 chiffres a été envoyé.");
    } catch (e) {
      setErr(formatApiError(e.response?.data?.detail));
    } finally { setLoading(false); }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      setErr("Les deux mots de passe ne correspondent pas.");
      return;
    }
    if (newPassword.length < 6) {
      setErr("Le mot de passe doit contenir au moins 6 caractères.");
      return;
    }
    setErr(""); setLoading(true);
    try {
      await api.post("/auth/reset-password", { email, code, new_password: newPassword });
      setStep(3);
      toast.success("Mot de passe réinitialisé. Connectez-vous avec votre nouveau mot de passe.");
    } catch (e) {
      setErr(formatApiError(e.response?.data?.detail));
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-white px-6">
      <div className="w-full max-w-md">
        <Link to="/" className="font-display text-3xl font-black tracking-tighter">BÂTIMA<span className="text-[#6B8E23]">NET</span></Link>

        {step === 1 && (
          <>
            <div className="overline text-[#6B8E23] mt-10 mb-3">Mot de passe oublié</div>
            <h1 className="font-display text-4xl font-black tracking-tighter mb-2">Réinitialiser.</h1>
            <p className="text-sm text-black/60 mb-8">Saisissez votre email — vous recevrez un code à 6 chiffres pour réinitialiser votre mot de passe.</p>

            <form onSubmit={requestCode} className="space-y-5">
              <div>
                <Label className="overline">Email</Label>
                <Input data-testid="fp-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-none border-black mt-2 h-12" />
              </div>
              {err && <div data-testid="fp-error" className="border border-[#6B8E23] bg-[#6B8E23]/5 p-3 text-sm">{err}</div>}
              <Button data-testid="fp-submit" type="submit" disabled={loading} className="w-full rounded-none bg-[#6B8E23] hover:bg-black text-white h-12">
                <Mail className="mr-2 h-4 w-4" /> {loading ? "Envoi…" : "Envoyer le code"}
              </Button>
              <Link to="/connexion" className="block text-center text-sm text-black/60 hover:text-[#6B8E23] underline">
                <ArrowLeft className="inline h-3 w-3 mr-1" /> Retour à la connexion
              </Link>
            </form>
          </>
        )}

        {step === 2 && (
          <>
            <div className="overline text-[#6B8E23] mt-10 mb-3">Étape 2 sur 2</div>
            <h1 className="font-display text-4xl font-black tracking-tighter mb-2">Code reçu ?</h1>
            <p className="text-sm text-black/60 mb-2">
              Un code à 6 chiffres a été envoyé à <strong>{email}</strong>. Saisissez-le ci-dessous avec votre nouveau mot de passe.
            </p>
            {!emailDelivered && (
              <div data-testid="fp-warning" className="text-xs border border-[#6B8E23] bg-[#6B8E23]/10 p-2 mb-4">
                ⚠️ L'envoi d'email est en mode démo : si vous ne recevez rien, vérifiez les logs du serveur ou demandez à l'admin.
              </div>
            )}

            <form onSubmit={resetPassword} className="space-y-5 mt-8">
              <div>
                <Label className="overline">Code à 6 chiffres</Label>
                <Input
                  data-testid="fp-code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                  className="rounded-none border-black mt-2 h-14 text-2xl tracking-[0.5em] text-center font-mono"
                  placeholder="000000"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                />
              </div>
              <div>
                <Label className="overline">Nouveau mot de passe</Label>
                <Input data-testid="fp-newpass" type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="rounded-none border-black mt-2 h-12" />
              </div>
              <div>
                <Label className="overline">Confirmer le mot de passe</Label>
                <Input data-testid="fp-confirm" type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="rounded-none border-black mt-2 h-12" />
              </div>
              {err && <div className="border border-[#6B8E23] bg-[#6B8E23]/5 p-3 text-sm">{err}</div>}
              <Button data-testid="fp-reset" type="submit" disabled={loading || code.length !== 6} className="w-full rounded-none bg-[#6B8E23] hover:bg-black text-white h-12">
                <KeyRound className="mr-2 h-4 w-4" /> {loading ? "Réinitialisation…" : "Réinitialiser le mot de passe"}
              </Button>
              <button type="button" onClick={() => { setStep(1); setCode(""); setErr(""); }} className="block w-full text-center text-sm text-black/60 hover:text-[#6B8E23] underline">
                <ArrowLeft className="inline h-3 w-3 mr-1" /> Renvoyer un code
              </button>
            </form>
          </>
        )}

        {step === 3 && (
          <div className="text-center mt-16">
            <ShieldCheck className="mx-auto h-14 w-14 text-[#6B8E23]" />
            <h1 data-testid="fp-success" className="font-display text-4xl font-black tracking-tighter mt-6">Mot de passe mis à jour</h1>
            <p className="text-sm text-black/60 mt-3 mb-8">Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
            <Button onClick={() => nav("/connexion")} className="rounded-none bg-[#6B8E23] hover:bg-black text-white h-12 px-12">
              Aller à la connexion
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
