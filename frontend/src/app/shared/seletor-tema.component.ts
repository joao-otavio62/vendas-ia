import { Component, inject } from '@angular/core';
import { PreferenciaTema, TemaService } from '../core/tema.service';

@Component({
  selector: 'app-seletor-tema',
  template: `
    <div role="radiogroup" aria-label="Aparência" class="inline-flex rounded-xl border border-borda bg-superficie p-1">
      @for (o of opcoes; track o.valor) {
        <button type="button" role="radio" [attr.aria-checked]="tema.preferencia() === o.valor"
          (click)="tema.definir(o.valor)" [attr.title]="o.rotulo"
          class="flex min-h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm transition"
          [class.bg-marca]="tema.preferencia() === o.valor" [class.text-sobre-marca]="tema.preferencia() === o.valor"
          [class.text-suave]="tema.preferencia() !== o.valor">
          <span aria-hidden="true">{{ o.icone }}</span><span class="sr-only">{{ o.rotulo }}</span>
        </button>
      }
    </div>
  `,
})
export class SeletorTemaComponent {
  protected readonly tema = inject(TemaService);
  protected readonly opcoes: { valor: PreferenciaTema; rotulo: string; icone: string }[] = [
    { valor: 'sistema', rotulo: 'Seguir o sistema', icone: '◐' },
    { valor: 'claro', rotulo: 'Tema claro', icone: '☀' },
    { valor: 'escuro', rotulo: 'Tema escuro', icone: '☾' },
  ];
}
