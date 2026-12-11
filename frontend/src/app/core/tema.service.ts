import { Injectable, signal } from '@angular/core';

export type PreferenciaTema = 'sistema' | 'claro' | 'escuro';
const CHAVE = 'vendasia.tema';

/**
 * Controle de aparência em três estados (Sistema / Claro / Escuro), padrão "Sistema".
 * Preferência por dispositivo (localStorage), nunca sincronizada com a conta. Leitura/escrita
 * protegidas: o app funciona igual se o storage estiver bloqueado.
 */
@Injectable({ providedIn: 'root' })
export class TemaService {
  readonly preferencia = signal<PreferenciaTema>(this.ler());

  constructor() {
    this.aplicar(this.preferencia());
  }

  definir(p: PreferenciaTema): void {
    this.preferencia.set(p);
    try {
      localStorage.setItem(CHAVE, p);
    } catch {
      /* storage indisponível: mantém só em memória */
    }
    this.aplicar(p);
  }

  private aplicar(p: PreferenciaTema): void {
    const raiz = document.documentElement;
    if (p === 'sistema') raiz.removeAttribute('data-theme');
    else raiz.setAttribute('data-theme', p === 'escuro' ? 'dark' : 'light');
  }

  private ler(): PreferenciaTema {
    try {
      const v = localStorage.getItem(CHAVE);
      return v === 'claro' || v === 'escuro' ? v : 'sistema';
    } catch {
      return 'sistema';
    }
  }
}
