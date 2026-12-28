import type { ComponentChildren } from 'preact';

/** Titre à toucher pour ouvrir ou refermer ce qu'il contient. */
export function Repli(p: { titre: string; valeur: string; ouvert: boolean; basculer: () => void; classe: string; children: ComponentChildren }) {
  return (
    <>
      <button class={p.classe} aria-expanded={p.ouvert} onClick={p.basculer}>
        <span>{p.titre}</span>
        <strong>{p.valeur}</strong>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </button>
      {p.ouvert && p.children}
    </>
  );
}
