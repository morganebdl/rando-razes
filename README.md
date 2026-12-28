# Site des guides : Les Randonneurs du Razès et du Limouxin

Le site (dossier `src/`) est publié sur GitHub Pages. Il parle à un Apps Script (`apps-script/`), qui lit et écrit dans le Google Sheet du club. Les règles communes (noms, nombres, km, reprise) sont dans `shared/`.

**Ce dépôt est public.** N'y mettez jamais de donnée réelle : ni nom, ni mail, ni capture. Les adhérents des tests sont fictifs.

## Essayer sur son ordinateur

```sh
npm install
npm run dev
```

La démo s'ouvre directement, avec un club et des randos fictifs. Rien n'est relié à Google et aucun mail n'est envoyé : son texte s'affiche dans le terminal. Les données reviennent à zéro à chaque lancement. L'adresse « Network » s'ouvre aussi depuis un téléphone sur le même Wi-Fi.

Vérifications : `npm run typecheck`, `npm test`, `npm run build`.

## Installer l'API sur une copie du Sheet

1. Dans Google Sheets : Fichier > Créer une copie. Google peut aussi copier le formulaire : ne le diffusez pas.
2. Dans **la copie** : Extensions > Apps Script > Paramètres du projet, puis copiez l'ID du script.
3. Activez l'API Apps Script sur <https://script.google.com/home/usersettings>.
4. Créez `.clasp.json` à la racine (il est ignoré par git) :

   ```json
   { "scriptId": "ID_DU_SCRIPT_DE_LA_COPIE", "rootDir": "apps-script/dist" }
   ```

5. Envoyez le code. **Cette commande remplace le script existant : vérifiez que l'ID est bien celui de la copie.**

   ```sh
   npx clasp login
   npm run api:push
   ```

6. Rechargez la copie du Sheet. Dans le menu « Rando », lancez les installations 1, 2 et 3. Google demande une autorisation la première fois.
7. Créez le déploiement, une seule fois :

   ```sh
   npx clasp create-deployment -d "Site des guides"
   ```

   L'adresse de l'API est `https://script.google.com/macros/s/ID_DU_DEPLOIEMENT/exec`.

L'application s'exécute avec le compte qui la déploie : c'est lui qui envoie les mails.

### Mettre à jour l'API

Mettez à jour le déploiement existant. En créer un autre changerait l'adresse.

```sh
npm run api:push
npx clasp update-deployment ID_DU_DEPLOIEMENT -d "Description"
```

## Publier le site

1. Créez un dépôt GitHub public.
2. Settings > Pages > Source : « GitHub Actions ».
3. Settings > Secrets and variables > Actions > Variables : ajoutez `VITE_API_URL` avec l'adresse de l'API. Elle n'est pas secrète : le serveur vérifie la session à chaque action.
4. Chaque envoi sur `main` lance les tests, puis publie le site.

## Reprise de l'historique

« Rapport de reprise (à blanc) » n'écrit que dans les onglets `Reprise - à vérifier` et `Reprise - km`. Remplissez « Votre décision » (`ok`, `ignorer`, `invité`, un nom ou un nombre), puis relancez : les décisions sont conservées et les km recalculés.
