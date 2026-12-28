import { defineConfig, type Connect, type Plugin } from 'vite';
import { traiter } from './apps-script/src/api';
import { CLUB, randosDemo } from './tests/demo';
import { fauxEnv } from './tests/faux-env';

/** En développement, la vraie API tourne en local avec des adhérents fictifs. */
function demo(): Plugin {
  const brancher = (serveur: { middlewares: Connect.Server }) => {
    const { env } = fauxEnv(CLUB, randosDemo(Date.now()));
    env.maintenant = () => Date.now();
    env.envoyerMail = (m) => {
      dernierMail = m.objet;
      console.log(`\n[démo] Mail (non envoyé) à ${m.a}\nObjet : ${m.objet}\n${m.corps}\n`);
    };
    let dernierMail = '';
    // La démo s'ouvre sans code, avec une guide fictive. N'existe que sur cet ordinateur.
    serveur.middlewares.use('/api/demo', (_req, res) => {
      const mail = 'odile@exemple.fr';
      for (const cle of env.magasin.cles()) if (cle.startsWith('envois:')) env.magasin.supprimer(cle);
      traiter(env, JSON.stringify({ action: 'demander_code', mail }));
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(traiter(env, JSON.stringify({ action: 'verifier_code', mail, code: dernierMail.slice(0, 6) }))));
    });
    serveur.middlewares.use('/api', (req, res) => {
      let corps = '';
      req.on('data', (d) => (corps += d));
      req.on('end', () => {
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify(traiter(env, corps)));
      });
    });
  };
  return { name: 'api-demo', apply: 'serve', configureServer: brancher, configurePreviewServer: brancher };
}

export default defineConfig({
  base: './',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  plugins: [demo()],
});
