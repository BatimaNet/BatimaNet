import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

const BG = "https://static.prod-images.emergentagent.com/jobs/5cbc53f3-c71e-4cd2-a4d1-5870588c6afe/images/4d1672fe7a4063f95246b6dec633636e427193e84e8e4fff7294b23e9856a6a5.png";

export default function Login() {
  const { login, formatApiError } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setErr(""); setLoading(true);
    try {
      const u = await login(email, password);
      toast.success(`Bienvenue ${u.name?.split(" ")[0] || ""}`);
      nav(loc.state?.from || "/dashboard");
    } catch (e) {
      setErr(formatApiError(e.response?.data?.detail) || "Erreur de connexion");
    } finally { setLoading(false); }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex items-end p-12 bg-black text-white relative" style={{ backgroundImage: `url(${BG})`, backgroundSize: "cover", backgroundPosition: "center" }}>
        <div className="absolute inset-0 bg-black/60" />
        <div className="relative z-10">
          <Link to="/" data-testid="login-logo" className="font-display text-3xl font-black tracking-tighter">BÂTIMA<span className="text-[#6B8E23]">NET</span></Link>
          <h2 className="mt-12 font-display text-5xl font-black leading-none tracking-tighter max-w-md">
            Le réseau du <br />bâtiment français.
          </h2>
          <p className="mt-6 text-white/70 max-w-sm">Connectez-vous pour accéder à vos projets, devis et messages.</p>
        </div>
      </div>

      <div className="flex items-center justify-center p-8 lg:p-16">
        <div className="w-full max-w-md">
          <Link to="/" className="lg:hidden mb-8 inline-block font-display text-3xl font-black tracking-tighter">BÂTIMA<span className="text-[#6B8E23]">NET</span></Link>
          <div className="overline text-[#6B8E23] mb-3">Connexion</div>
          <h1 className="font-display text-4xl font-black tracking-tighter mb-2">Bon retour.</h1>
          <p className="text-sm text-black/60 mb-8">Pas encore de compte ? <Link to="/inscription" className="text-[#6B8E23] underline">S'inscrire</Link></p>

          <form onSubmit={submit} className="space-y-5">
            <div>
              <Label htmlFor="email" className="overline">Email</Label>
              <Input data-testid="login-email" id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="rounded-none border-black mt-2 h-12" />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="overline">Mot de passe</Label>
                <Link to="/mot-de-passe-oublie" data-testid="login-forgot" className="text-xs text-[#6B8E23] hover:text-black underline">Mot de passe oublié ?</Link>
              </div>
              <Input data-testid="login-password" id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="rounded-none border-black mt-2 h-12" />
            </div>
            {err && <div data-testid="login-error" className="border border-[#6B8E23] bg-[#6B8E23]/5 p-3 text-sm">{err}</div>}
            <Button data-testid="login-submit" type="submit" disabled={loading} className="w-full rounded-none bg-[#6B8E23] hover:bg-black text-white h-12">
              {loading ? "Connexion…" : "Se connecter"}
            </Button>
          </form>

          <div className="mt-8 border-t border-black/10 pt-4 text-xs text-black/40">
            <p>Comptes de démo :</p>
            <p>Client : client@batinet.fr / Client@2026</p>
            <p>Pro : pro@batinet.fr / Pro@2026</p>
          </div>
        </div>
      </div>
    </div>
  );
}
