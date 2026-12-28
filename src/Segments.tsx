/** Choix côte à côte. `titre` est toujours lu à voix haute, et affiché si `visible`. */
export function Segments<T extends string>(p: {
  titre: string;
  visible?: boolean;
  discret?: boolean;
  options: readonly { valeur: T; texte: string }[];
  valeur: T | '';
  changer: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend class={p.visible ? '' : 'invisible'}>{p.titre}</legend>
      <div class={p.discret ? 'segments discrets' : 'segments'}>
        {p.options.map((o) => (
          <label key={o.valeur}>
            <input type="radio" name={p.titre} checked={p.valeur === o.valeur} onChange={() => p.changer(o.valeur)} />
            <span>{o.texte}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
