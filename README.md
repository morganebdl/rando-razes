# Site des guides : Les Randonneurs du Razès et du Limouxin

Le site (dossier `src/`) est publié sur GitHub Pages. Il parle à un Apps Script (`apps-script/`), qui lit et écrit dans le Google Sheet du club. Les règles communes (noms, nombres, km, droits) sont dans `shared/`.

**Ce dépôt est public.** N'y mettez jamais de donnée réelle : ni nom, ni mail, ni capture. Les adhérents des tests sont fictifs.

## Essayer sur son ordinateur

```sh
npm install
npm run dev
```

La démo s'ouvre directement, avec un club et des randos fictifs. Rien n'est relié à Google et aucun mail n'est envoyé : son texte s'affiche dans le terminal. Les données reviennent à zéro à chaque lancement. L'adresse « Network » s'ouvre aussi depuis un téléphone sur le même Wi-Fi.

Vérifications : `npm run typecheck`, `npm test`, `npm run build`.

## Installer l'API

Le Sheet doit contenir les onglets `Adhérents`, `Randos`, `Présences`, `Paramètres` et `Journal`. Leurs colonnes sont listées dans `apps-script/src/onglets.ts` ; leur ordre est libre. Les autres onglets ne sont ni lus ni modifiés.

Tout se fait avec le compte Google du club : l'application s'exécute avec le compte qui la déploie, et c'est lui qui envoie les mails.

1. Activez l'API Apps Script sur <https://script.google.com/home/usersettings>.
2. Connectez-vous : `npx clasp --user club login`.
3. Créez un script lié au Sheet, à part des scripts qui existent déjà. `.clasp.json` est ignoré par git.

   ```sh
   npx clasp --user club create-script --title "Site des guides" --parentId ID_DU_SHEET --rootDir apps-script/dist
   npm run build:api
   npx clasp --user club push --force
   ```

4. Rechargez le Sheet, puis lancez Rando > Vérifier les réglages. Google demande une autorisation la première fois.
5. Créez le déploiement, une seule fois :

   ```sh
   npx clasp --user club create-deployment -d "Site des guides"
   ```

   L'adresse de l'API est `https://script.google.com/macros/s/ID_DU_DEPLOIEMENT/exec`.

### Mettre à jour l'API

Mettez à jour le déploiement existant. En créer un autre changerait l'adresse.

```sh
npm run api:push
npx clasp --user club update-deployment ID_DU_DEPLOIEMENT -d "Description"
```

## Publier le site

1. Créez un dépôt GitHub public.
2. Settings > Pages > Source : « GitHub Actions ».
3. Settings > Secrets and variables > Actions > Variables : ajoutez `VITE_API_URL` avec l'adresse de l'API. Elle n'est pas secrète : le serveur vérifie la session à chaque action.
4. Chaque envoi sur `main` lance les tests, puis publie le site.
