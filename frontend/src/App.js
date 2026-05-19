import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/context/AuthContext";
import { Toaster } from "@/components/ui/sonner";
import "@/App.css";

import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import Dashboard from "@/pages/Dashboard";
import ProjectsList from "@/pages/ProjectsList";
import ProjectDetail from "@/pages/ProjectDetail";
import ProjectCreate from "@/pages/ProjectCreate";
import ProfessionalsList from "@/pages/ProfessionalsList";
import ProfessionalDetail from "@/pages/ProfessionalDetail";
import Profile from "@/pages/Profile";
import Messages from "@/pages/Messages";
import Premium from "@/pages/Premium";
import PremiumSuccess from "@/pages/PremiumSuccess";
import PremiumCancel from "@/pages/PremiumCancel";
import ClientPremium from "@/pages/ClientPremium";
import Verification from "@/pages/Verification";
import ForgotPassword from "@/pages/ForgotPassword";
import ProtectedRoute from "@/components/ProtectedRoute";

export default function App() {
  return (
    <div className="App">
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/connexion" element={<Login />} />
            <Route path="/inscription" element={<Register />} />
            <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
            <Route path="/projets" element={<ProjectsList />} />
            <Route path="/projets/nouveau" element={<ProtectedRoute roles={["client", "admin"]}><ProjectCreate /></ProtectedRoute>} />
            <Route path="/projets/:id" element={<ProjectDetail />} />
            <Route path="/professionnels" element={<ProfessionalsList />} />
            <Route path="/professionnels/:id" element={<ProfessionalDetail />} />
            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/profil" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
            <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
            <Route path="/messages/:otherId" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
            <Route path="/premium" element={<Premium />} />
            <Route path="/premium/succes" element={<ProtectedRoute><PremiumSuccess /></ProtectedRoute>} />
            <Route path="/premium/annule" element={<PremiumCancel />} />
            <Route path="/verification" element={<ProtectedRoute roles={["professional"]}><Verification /></ProtectedRoute>} />
            <Route path="/client-premium" element={<ClientPremium />} />
          </Routes>
        </BrowserRouter>
        <Toaster position="top-right" richColors />
      </AuthProvider>
    </div>
  );
}
