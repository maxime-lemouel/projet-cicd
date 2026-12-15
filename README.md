# projet-cicd

Petite application Node.js (`cicd-demo`) servant de support à une chaîne CI/CD complète avec GitHub Actions : tests, publication d'une image Docker sur GHCR, puis déploiement automatique sur un serveur.

**Application déployée : https://cicd.axiome-industries.duckdns.org**

## L'application

Le code est dans `app/`. Le serveur HTTP expose deux routes :

| Route | Réponse |
|---|---|
| `/` | `{ "app": "cicd-demo", "version": "<version>" }` |
| `/health` | `{ "status": "ok", "version": "<version>" }` |

Variables d'environnement :

- `PORT` : port d'écoute (`3000` par défaut)
- `APP_VERSION` : version affichée (`dev` par défaut ; elle reçoit le tag Git au moment du build de l'image)

Lancer les tests en local :

```bash
cd app
node --test test.mjs
```

Lancer l'application dans Docker en local :

```bash
docker build --build-arg APP_VERSION=dev -t cicd-demo ./app
docker run --rm -p 3000:3000 cicd-demo
```

Puis ouvrir http://localhost:3000.

## Pipeline CI/CD

Les workflows sont dans `.github/workflows/` :

| Fichier | Rôle | Déclenchement |
|---|---|---|
| `ci.yml` | Tests et build de l'image (bloquant) | Push sur une branche, pull request, et appelé par `publish.yml` |
| `publish.yml` | Construit et publie l'image sur GHCR, puis lance le déploiement | Push d'un tag `v*` |
| `deploy.yml` | Déploie un tag sur le serveur en SSH | Appelé par `publish.yml`, ou à la main (rollback) |

Enchaînement lors d'une release :

```
tag v* poussé → ci → publish (image GHCR) → deploy (serveur)
                 └─ si rouge : rien n'est publié ni déployé
```

Rien n'est publié si la CI échoue, et rien n'est déployé tant que l'image n'existe pas.

L'image est publiée sous le nom :

```
ghcr.io/maxime-lemouel/projet-cicd:<tag>
```

## Faire une release

1. Vérifier que tout est commité et poussé sur `main` :

```bash
git status
git push
```

2. Créer et pousser un tag de version (format `vX.Y.Z`) :

```bash
git tag v0.0.2
git push origin v0.0.2
```

3. Suivre le déroulement dans l'onglet **Actions** de GitHub : `ci`, puis `publish`, puis `deploy`.

4. Vérifier que la bonne version tourne :

```bash
curl https://cicd.axiome-industries.duckdns.org/health
# {"status":"ok","version":"v0.0.2"}
```

## Rollback

### Retour manuel

Pour revenir à une version précédente déjà publiée :

1. Aller dans **Actions → Deploy → Run workflow**.
2. Saisir le tag à redéployer (par exemple `v0.0.1`) et lancer.
3. Vérifier avec `/health` que le champ `version` correspond au tag choisi.

Seul le tag d'une image déjà présente sur GHCR peut être redéployé. Aucune reconstruction n'est nécessaire : le serveur retélécharge l'image existante.

### Retour automatique en cas d'échec

Si une nouvelle version démarre mais ne devient pas saine (healthcheck en échec), le script de déploiement remet automatiquement la version précédente et fait échouer le job. Si le tag demandé n'existe pas dans le registry, rien n'est modifié sur le serveur.

## Comment fonctionne le déploiement

Le serveur ne contient aucun code source et ne construit rien : il télécharge l'image versionnée depuis le registry.

1. `deploy.yml` se connecte en SSH avec un compte dédié (`deploy`).
2. La clé SSH de ce compte est **restreinte à un seul script** (`command=` dans `authorized_keys`) : elle ne permet ni d'ouvrir un terminal ni de lancer une autre commande.
3. Ce script valide le tag reçu (lettres, chiffres, `.`, `_`, `-`), télécharge l'image, démarre le conteneur derrière Traefik (HTTPS Let's Encrypt) et attend que son healthcheck soit sain.

Les fichiers présents sur le serveur (`compose.yaml` et `deploy.sh`) sont copiés dans le dossier `deploy/` de ce dépôt.

## Configuration

### Secrets GitHub

Aucun secret n'est stocké dans le dépôt. Ils sont à définir dans **Settings → Secrets and variables → Actions** :

| Secret | Rôle |
|---|---|
| `SSH_KEY` | clé privée SSH dédiée au CI, utilisée pour se connecter au serveur |
| `SSH_KNOWN_HOSTS` | empreinte du serveur (protection contre l'usurpation) |
| `SSH_USER` | utilisateur SSH (`deploy`) |
| `SSH_HOST` | adresse du serveur |

La publication sur GHCR utilise le `GITHUB_TOKEN` fourni automatiquement par GitHub.

### Serveur

Le fichier `.env` du serveur définit :

- `IMAGE` : image à déployer (`ghcr.io/maxime-lemouel/projet-cicd`)
- `APP_PORT` : port interne de l'application (`3000`)

### Visibilité du package

Le package GHCR doit être **Public** pour que le serveur puisse télécharger l'image : GitHub → Packages → `projet-cicd` → Package settings → Change visibility.