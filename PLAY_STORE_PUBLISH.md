# Publier BâtimaNet sur Google Play Store (via PWA)

L'application est désormais une **PWA installable** (manifest + service worker + icônes). Vous pouvez la convertir en fichier Android `.aab` (App Bundle) pour le Play Store en **15 minutes**, sans coder, via **PWA Builder** (gratuit, par Microsoft).

## Pré-requis
- L'app doit être déployée et accessible en HTTPS — ✅ déjà fait : `https://construction-connect-23.emergent.host`
- Un compte développeur Google Play (frais d'inscription unique : ~25 $)

---

## Étape 1 — Vérifier la PWA
1. Ouvrez votre app dans Chrome desktop : `https://construction-connect-23.emergent.host`
2. Ouvrez les DevTools (F12) → onglet **Application** → **Manifest**
3. Vérifiez qu'il n'y a aucune erreur et que les icônes 192/512 s'affichent
4. Sur mobile Android (Chrome), vous devriez voir la bannière "Installer l'application"

## Étape 2 — Générer l'AAB via PWA Builder
1. Allez sur **https://www.pwabuilder.com**
2. Collez l'URL : `https://construction-connect-23.emergent.host`
3. Cliquez sur **Start** → PWA Builder analyse votre app (vous devriez avoir un score ≥ 80)
4. Cliquez sur **Package For Stores** → **Android**
5. Renseignez :
   - **Package ID** : `fr.batinet.app` (irréversible — choisissez bien)
   - **App name** : `BâtimaNet`
   - **Launcher name** : `BâtimaNet`
   - **Version** : `1.0.0` (code `1`)
   - **Signing key** : *Generate new* (PWA Builder vous le crée, **téléchargez et gardez précieusement le .keystore** + mot de passe — vous en aurez besoin pour chaque mise à jour)
6. Cliquez **Download** → vous obtenez un `.zip` contenant :
   - `app-release-signed.aab` ← **le fichier à uploader sur Play Store**
   - `assetlinks.json` ← à uploader sur votre serveur (voir étape 3)
   - `signing.keystore` + `signing-key-info.txt` ← À CONSERVER précieusement

## Étape 3 — Lier le domaine à l'app (Digital Asset Links)
Pour que Android reconnaisse votre app comme la version officielle de votre site :
1. Récupérez `assetlinks.json` du zip
2. Demandez-moi de le déposer dans `/app/frontend/public/.well-known/assetlinks.json` (je peux le faire dès que vous me le fournissez)
3. Redéployez : il doit être accessible à `https://construction-connect-23.emergent.host/.well-known/assetlinks.json`

## Étape 4 — Publier sur Google Play Console
1. Connectez-vous sur **https://play.google.com/console**
2. Créez une nouvelle application :
   - Nom : `BâtimaNet`
   - Langue par défaut : Français (France)
   - Type : Application
   - Paiements : Gratuite
3. Remplissez :
   - Description courte (80 caractères) et longue
   - Captures d'écran (2 minimum, 1080×1920 recommandé)
   - Icône haute résolution : `/app/frontend/public/icons/icon-512.png`
   - Image principale (feature graphic) : 1024×500
   - Catégorie : Économie & Entreprise
   - Politique de confidentialité (URL obligatoire)
4. Uploadez le `.aab` dans **Production → Créer une nouvelle release**
5. Soumettez pour examen (1–7 jours)

---

## Alternative : APK direct (test interne uniquement)
PWA Builder peut aussi générer un `.apk` non signé pour tests internes — mais le Play Store exige un `.aab` signé.

## Mise à jour de l'app
À chaque déploiement web, l'app installée se met à jour automatiquement (PWA). Vous ne devez régénérer un AAB que pour modifier :
- le nom, l'icône, la version Android,
- les permissions natives,
- l'écran de démarrage.

Dans ce cas, incrémentez `versionCode` dans PWA Builder et utilisez **la même keystore** pour signer.

---

## Ressources
- PWA Builder : https://www.pwabuilder.com
- Play Console : https://play.google.com/console
- Digital Asset Links : https://developers.google.com/digital-asset-links

Bonne publication ! 🚀
