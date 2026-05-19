# BâtimaNet — PRD

## Original problem statement
> Je veux creer une application qui va etre un reseau entre les professionals de batiment (bureau d'etudes, entreprises travaux, architectes, ouvriers....) et les clients (propretaire, organisme...).

## Architecture
- **Backend** : FastAPI + Motor (async MongoDB) + JWT (PyJWT) + bcrypt
- **Frontend** : React 19 + React Router 7 + Shadcn UI + Tailwind + axios + sonner toasts
- **Design** : Swiss / Brutaliste — blanc stark, noir, accent rouge Signal `#FF3300`, jaune `#FFCC00`. Polices : Cabinet Grotesk (titres) + IBM Plex Sans (corps).

## User personas
1. **Client** — propriétaire ou organisme cherchant des pros pour un chantier.
2. **Professionnel** — architecte, bureau d'études, entreprise de travaux, artisan.
3. **Admin** — gestion de la plateforme.

## Core requirements
- Auth JWT (httpOnly cookie + Bearer fallback), rôles `client` / `professional` / `admin`
- Publication d'appels d'offres par les clients
- Soumission de devis (proposals) par les pros
- Annuaire pros + recherche par métier / ville / mot-clé
- Avis & notation 5 étoiles
- Messagerie 1-à-1
- Profils éditables (bio, spécialités, portfolio pour les pros)

## Implemented (Feb 2026)
- Backend endpoints : `/auth/{register,login,logout,me}`, `/users/{id}`, `/users/me` (PUT), `/professionals`, `/projects`, `/projects/{id}`, `/proposals`, `/proposals/mine`, `/proposals/{id}/accept`, `/proposals/{id}/reject`, `/commissions/mine`, `/reviews`, `/reviews/{id}`, `/messages`, `/messages/threads`, `/messages/{id}`, `/stats`, `/billing/packages`, `/billing/checkout`, `/billing/status/{session_id}`, `/webhook/stripe`
- Frontend pages : Landing, Login, Register, Dashboard (vue dual-role + section Commissions), ProjectsList, ProjectDetail (Accepter/Refuser devis), ProjectCreate, ProfessionalsList, ProfessionalDetail, Profile, Messages, Premium, PremiumSuccess, PremiumCancel
- Comptes seed : `client@batinet.fr`, `pro@batinet.fr`, `admin@batinet.fr`
- **Abonnement Premium pour pros (9,99 €/mois via Stripe)** — extension de 30 jours par paiement
- **Commission de mise en relation 2 %** sur devis accepté (0 % pour les Pro Premium) — incite à passer Premium
- **Statistiques publiques certifiées** sur les fiches Pro Premium — montant CA gardé privé sauf pour le pro lui-même
- **Vérification d'identité obligatoire (SIRET + Kbis + raison sociale)** pour les pros — approbation auto en mode démo ; profil masqué de l'annuaire et soumission de devis bloquée tant que non vérifié
- **Abonnement Client Premium (4,99 €/mois)** — débloque les coordonnées légales détaillées des pros + stats financières + accès anticipé
- Tests : 24/24 MVP + 15/15 billing + 11/11 commission + 6/6 stats + 17/17 vérification+client premium = **73 tests** ✅

## Backlog (P1)
- Notifications par email (Resend / SendGrid) sur nouveau devis
- Upload d'images via object storage (portfolio + photos de projet)
- Filtres avancés (budget, échéance, étoiles)
- Géolocalisation / carte des pros
- Abonnement Premium pour les pros (Stripe)

## Backlog (P2)
- Multi-langue (FR/EN)
- Application mobile
- Signature électronique des devis
- Suivi de chantier (étapes + photos)
- Rôle "ouvrier" rattaché à une entreprise

## Hardening (Non-blocking)
- CORS_ORIGINS restreint à l'URL frontend explicite
- Brute-force lockout sur `/api/auth/login`
- Admin seed idempotent (re-hash si ADMIN_PASSWORD change)
- Migrer `on_event` FastAPI vers lifespan
