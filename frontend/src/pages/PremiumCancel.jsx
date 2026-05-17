import { Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { XCircle } from "lucide-react";

export default function PremiumCancel() {
  return (
    <div className="min-h-screen bg-white flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <div className="border border-black p-12 max-w-lg w-full text-center">
          <XCircle className="mx-auto h-12 w-12 text-black/40" />
          <div className="overline mt-6 text-black/50">Annulé</div>
          <h1 className="font-display text-4xl font-black tracking-tighter mt-2">Paiement annulé</h1>
          <p className="text-sm text-black/60 mt-3">Aucun montant n'a été débité. Vous pouvez réessayer à tout moment.</p>
          <Link to="/premium"><Button className="mt-8 w-full rounded-none bg-[#FF3300] hover:bg-black text-white h-12">Retour à l'offre Premium</Button></Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
