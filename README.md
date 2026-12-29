# AFRIBET — MVP football avec fournisseurs gratuits

Stack : Next.js 15 App Router, TypeScript, Supabase Auth/Postgres, Vercel.

## Fournisseurs de données

### API-Football / API-Sports (source principale)
- Le plan gratuit annoncé est limité à 100 requêtes par jour ; vérifier les limites affichées dans le tableau de bord.
- Utilisé pour les rencontres à venir et en cours, statuts, scores, calendriers et les cotes pré-match effectivement disponibles pour le compte.
- Les rencontres terminées, annulées ou reportées sont exclues de la liste proposée aux utilisateurs.
- Les cotes sont récupérées sur `/odds`, avec cache serveur de trois heures pour limiter la consommation du quota.
- Les rencontres sont mises en cache une heure.
- La disponibilité des cotes dépend de la compétition, du match, du bookmaker, du marché et du plan.

### Football-Data.org (source complémentaire / secours)
- Le plan gratuit couvre un ensemble limité de compétitions.
- Utilisé pour calendriers, résultats, scores et classements selon la couverture.
- Les statuts terminés, annulés et reportés ne sont pas proposés comme rencontres jouables.
- Football-Data.org n'est pas une source de cotes bookmaker dans cette intégration : aucune cote n'est fabriquée à partir de cette API.
- Les réponses sont mises en cache six heures.

## Installation

Node.js 20.9+ recommandé.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Sous PowerShell :

```powershell
Copy-Item .env.example .env.local
```

Renseigner les clés côté serveur dans `.env.local`. `API_FOOTBALL_KEY` est nécessaire pour la source principale ; `FOOTBALL_DATA_TOKEN` est facultatif et sert de source complémentaire/secours. Ne jamais mettre ces clés dans une variable `NEXT_PUBLIC_*`.

## Route de données

`GET /api/football/fixtures`

La route appelle API-Football puis utilise Football-Data.org comme secours si la source principale ne retourne aucune rencontre ou est indisponible. Les clés restent côté serveur. Si les fournisseurs ne répondent pas, la route renvoie une liste vide et un message d'indisponibilité : l'interface n'affiche pas de matchs ni de cotes fictifs.

## Cotes et actualisation

- L'endpoint `/odds` d'API-Football récupère les marchés pré-match 1X2 disponibles.
- Les cotes sont associées aux identifiants de rencontres API-Football et indiquent le bookmaker source lorsqu'il est fourni.
- Cache serveur des cotes : trois heures ; cache des rencontres : une heure.
- L'interface propose une actualisation manuelle et recharge automatiquement les données toutes les heures. Cette actualisation ne contourne pas les caches serveur.
- Ce plan gratuit ne garantit pas un flux seconde par seconde. Les cotes live et statistiques live ne doivent être affichées que si un endpoint, un marché et un droit d'accès adéquats sont réellement disponibles.
- Football-Data.org ne remplace pas API-Football pour les cotes.

## Supabase

1. Créer un projet Supabase.
2. Copier Project URL et anon/public key dans `.env.local`.
3. Exécuter `supabase/migrations/0001_schema.sql` dans SQL Editor.
4. Configurer les URLs de redirection Auth.
5. Ne jamais exposer la clé `service_role` dans le navigateur.

## Vercel

Pousser le projet sur GitHub, importer dans Vercel et ajouter :
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `API_FOOTBALL_KEY`
- `FOOTBALL_DATA_TOKEN` (si utilisé)

Redéployer après toute modification des variables.

## Limites fonctionnelles et exploitation

- Ce MVP affiche les données sportives disponibles et permet de composer un aperçu de ticket.
- Il ne contient pas de portefeuille réel, dépôt, retrait, acceptation de mise ni règlement financier.
- Les fournisseurs de données sportives ne valident pas les paris et ne gèrent pas les fonds.
- Avant toute exploitation en argent réel, l'acceptation des tickets, les paiements et règlements doivent être intégrés selon la documentation et l'autorisation de l'opérateur partenaire, ainsi que le cadre légal applicable au Togo.
