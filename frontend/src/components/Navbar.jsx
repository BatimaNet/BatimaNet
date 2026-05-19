import React from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext";
import { Button } from "@/components/ui/button";
import { LogOut, User, Menu } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";

const NavLink = ({ to, children }) => {
  const loc = useLocation();
  const active = loc.pathname === to;
  return (
    <Link
      to={to}
      data-testid={`nav-${to.replace("/", "") || "home"}`}
      className={`text-sm font-medium tracking-wide transition-colors ${active ? "text-[#6B8E23]" : "text-black hover:text-[#6B8E23]"}`}
    >
      {children}
    </Link>
  );
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const nav = useNavigate();

  return (
    <header className="sticky top-0 z-50 border-b border-black/10 bg-white/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link to="/" data-testid="nav-logo" className="flex items-baseline gap-2">
          <span className="font-display text-2xl font-black tracking-tighter">BÂTIMA<span className="text-[#6B8E23]">NET</span></span>
          <span className="overline text-black/40 hidden sm:inline">/ Réseau pro</span>
        </Link>

        <nav className="hidden md:flex items-center gap-8">
          <NavLink to="/projets">Appels d'offres</NavLink>
          <NavLink to="/professionnels">Professionnels</NavLink>
          {user && <NavLink to="/messages">Messagerie</NavLink>}
          {user && <NavLink to="/dashboard">Tableau de bord</NavLink>}
          {(!user || user.role === "professional") && <NavLink to="/premium">Pro Premium</NavLink>}
          {(!user || user.role === "client") && <NavLink to="/client-premium">Client Premium</NavLink>}
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button data-testid="user-menu-btn" variant="outline" className="rounded-none border-black hover:bg-black hover:text-white">
                  <User className="mr-2 h-4 w-4" />
                  {user.name?.split(" ")[0] || "Compte"}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-none border border-black">
                <DropdownMenuItem data-testid="menu-profile" onClick={() => nav("/profil")}>Mon profil</DropdownMenuItem>
                <DropdownMenuItem data-testid="menu-dashboard" onClick={() => nav("/dashboard")}>Tableau de bord</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem data-testid="menu-logout" onClick={async () => { await logout(); nav("/"); }}>
                  <LogOut className="mr-2 h-4 w-4" /> Déconnexion
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <>
              <Link to="/connexion">
                <Button data-testid="nav-login" variant="ghost" className="rounded-none">Connexion</Button>
              </Link>
              <Link to="/inscription">
                <Button data-testid="nav-register" className="rounded-none bg-[#6B8E23] text-white hover:bg-black">
                  Rejoindre
                </Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
