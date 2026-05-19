export default function Footer() {
  return (
    <footer className="border-t border-black/10 bg-white">
      <div className="mx-auto max-w-7xl px-6 py-16 grid gap-12 md:grid-cols-4">
        <div className="md:col-span-2">
          <div className="font-display text-3xl font-black tracking-tighter">BÂTIMA<span className="text-[#6B8E23]">NET</span></div>
          <p className="mt-4 max-w-md text-sm text-black/60">
            Le réseau professionnel qui connecte les acteurs du bâtiment : architectes, bureaux d'études, entreprises de travaux, artisans et clients.
          </p>
        </div>
        <div>
          <div className="overline mb-4">Plateforme</div>
          <ul className="space-y-2 text-sm">
            <li>Appels d'offres</li>
            <li>Professionnels</li>
            <li>Messagerie</li>
            <li>Avis & notation</li>
          </ul>
        </div>
        <div>
          <div className="overline mb-4">Société</div>
          <ul className="space-y-2 text-sm">
            <li>À propos</li>
            <li>Conditions</li>
            <li>Confidentialité</li>
            <li>Contact</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-black/10 px-6 py-6 text-xs text-black/50 text-center">
        © {new Date().getFullYear()} BâtimaNet — Tous droits réservés
      </div>
    </footer>
  );
}
