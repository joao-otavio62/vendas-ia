import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Plano } from '../../core/modelos';
import { SeletorTemaComponent } from '../../shared/seletor-tema.component';
import { formatarMoeda } from '../../shared/formato';
import { ResultadoSimulado, simularExtracao } from './simulador';

const EXEMPLOS = [
  'Vendi 3 unidades de camiseta pra Maria Souza, CPF 529.982.247-25, tel (11) 98888-7777',
  'Cliente Loja Bela LTDA, CNPJ 11.222.333/0001-81, levou 12 un de colar. Contato 21 99876-5432',
  'cliente Ana pediu um fone bluetooth',
];

// Planos exibidos se a API não responder (a landing nunca fica vazia).
const PLANOS_PADRAO: Plano[] = [
  { codigo: 'essencial', nome: 'Essencial', precoMensal: 49.9, descricao: 'Para quem está começando a organizar a carteira.', recursos: ['Cadastro por IA no painel web', 'Até 300 clientes', 'Catálogo ilimitado', 'Cards financeiros por cliente'], destaque: false },
  { codigo: 'profissional', nome: 'Profissional', precoMensal: 89.9, descricao: 'Para representantes que vendem pelo WhatsApp o dia todo.', recursos: ['Tudo do Essencial', 'Cadastro por IA via WhatsApp', 'Clientes ilimitados', 'Histórico completo de compras'], destaque: true },
];

@Component({
  selector: 'app-landing',
  imports: [RouterLink, FormsModule, SeletorTemaComponent],
  templateUrl: './landing.component.html',
})
export class LandingComponent {
  private readonly api = inject(ApiService);

  protected readonly exemplos = EXEMPLOS;
  protected readonly texto = signal(EXEMPLOS[0]);
  protected readonly processando = signal(false);
  protected readonly resultado = signal<ResultadoSimulado | null>(null);
  protected readonly planos = signal<Plano[]>(PLANOS_PADRAO);
  protected readonly moeda = formatarMoeda;
  protected readonly ano = new Date().getFullYear();

  constructor() {
    this.api.planos().subscribe({ next: (p) => p.length && this.planos.set(p), error: () => undefined });
  }

  protected usarExemplo(e: string): void {
    this.texto.set(e);
    this.resultado.set(null);
  }

  /** Pequeno atraso proposital: deixa visível a "IA pensando" antes do cartão aparecer. */
  protected processar(): void {
    if (!this.texto().trim()) return;
    this.processando.set(true);
    this.resultado.set(null);
    setTimeout(() => {
      this.resultado.set(simularExtracao(this.texto()));
      this.processando.set(false);
    }, 900);
  }
}
