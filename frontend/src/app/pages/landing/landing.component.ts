import { isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService, mensagemDeErro } from '../../core/api.service';
import { Plano } from '../../core/modelos';
import { SeletorTemaComponent } from '../../shared/seletor-tema.component';
import { formatarMoeda } from '../../shared/formato';
import { ResultadoSimulado, simularExtracao } from './simulador';

const EXEMPLOS = [
  'Vendi 2 peças para Cliente Exemplo',
  'Cliente Demonstração levou 3 unidades do Produto de Teste',
  'Registrei uma venda de demonstração',
];

const FRASES_HERO = [
  'com sua voz.',
  'do seu jeito.',
  'com a IA.',
];

interface Segmento {
  texto: string;
  rotulo?: string;
}

const normalizar = (valor: string): string =>
  valor
    .split('')
    .map((caractere) => caractere.normalize('NFD').toLowerCase()[0] ?? caractere)
    .join('');

@Component({
  selector: 'app-landing',
  imports: [RouterLink, SeletorTemaComponent],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.css',
})
export class LandingComponent implements AfterViewInit {
  private readonly api = inject(ApiService);

  protected readonly exemplos = EXEMPLOS;
  protected readonly fraseHero = signal(FRASES_HERO[0]);
  protected readonly texto = signal('');
  protected readonly resultado = signal<ResultadoSimulado | null>(null);
  protected readonly planos = signal<Plano[]>([]);
  protected readonly carregandoPlanos = signal(false);
  protected readonly erroPlanos = signal<string | null>(null);
  protected readonly moeda = formatarMoeda;
  protected readonly ano = new Date().getFullYear();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly navegador = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly movimentoOk =
    this.navegador && window.matchMedia('(prefers-reduced-motion: no-preference)').matches;
  private timerHero?: ReturnType<typeof setTimeout>;
  private timerFoco?: ReturnType<typeof setTimeout>;
  private indiceHero = 0;
  private apagandoHero = false;

  protected readonly vazios = ['Cliente', 'Produto e quantidade', 'Revisão'];
  protected readonly editando = signal(true);
  protected readonly rolou = signal(false);
  protected readonly secaoAtiva = signal('');

  protected readonly visivel = computed(() => (this.editando() ? null : this.resultado()));

  protected readonly segmentos = computed<Segmento[]>(() => {
    const texto = this.texto();
    const resultado = this.visivel();
    if (!resultado) return [{ texto }];

    const base = normalizar(texto);
    const achados: { ini: number; fim: number; rotulo: string; ordem: number }[] = [];
    const colado = (indice: number) =>
      indice >= 0 && indice < base.length && /[a-z0-9]/.test(base[indice]);

    resultado.campos.forEach((campo, ordem) => {
      if (campo.valor === null) return;
      const alvo = normalizar(campo.valor.trim());
      if (!alvo) return;

      let de = 0;
      while (de <= base.length - alvo.length) {
        const inicio = base.indexOf(alvo, de);
        if (inicio < 0) break;
        const fim = inicio + alvo.length;
        const livre = !achados.some((a) => inicio < a.fim && fim > a.ini);
        if (livre && !colado(inicio - 1) && !colado(fim)) {
          achados.push({ ini: inicio, fim, rotulo: campo.rotulo, ordem });
          break;
        }
        de = inicio + 1;
      }
    });

    achados.sort((a, b) => a.ini - b.ini);
    const saida: Segmento[] = [];
    let posicao = 0;
    for (const achado of achados) {
      if (achado.ini > posicao) saida.push({ texto: texto.slice(posicao, achado.ini) });
      saida.push({
        texto: texto.slice(achado.ini, achado.fim),
        rotulo: achado.rotulo,
      });
      posicao = achado.fim;
    }
    if (posicao < texto.length) saida.push({ texto: texto.slice(posicao) });
    return saida;
  });

  constructor() {
    this.carregarPlanos();
  }

  ngAfterViewInit(): void {
    this.destroyRef.onDestroy(() => {
      clearTimeout(this.timerHero);
      clearTimeout(this.timerFoco);
    });

    if (!this.navegador) return;

    const aoRolar = () => this.rolou.set(window.scrollY > 8);
    window.addEventListener('scroll', aoRolar, { passive: true });
    aoRolar();

    const espiao = new IntersectionObserver(
      (entradas) => {
        for (const entrada of entradas) {
          if (entrada.isIntersecting) this.secaoAtiva.set(entrada.target.id);
        }
      },
      { rootMargin: '-40% 0px -55% 0px' },
    );
    ['simulador', 'sobre', 'planos'].forEach((id) => {
      const elemento = document.getElementById(id);
      if (elemento) espiao.observe(elemento);
    });

    const fluxo = this.host.nativeElement.querySelector('.fluxo');
    let observadorFluxo: IntersectionObserver | undefined;
    if (fluxo) {
      if (!this.movimentoOk) {
        fluxo.classList.add('fluxo--visto');
      } else {
        observadorFluxo = new IntersectionObserver(
          ([entrada], observador) => {
            if (entrada.isIntersecting) {
              fluxo.classList.add('fluxo--visto');
              observador.disconnect();
            }
          },
          { threshold: 0.5 },
        );
        observadorFluxo.observe(fluxo);
      }
    }

    if (this.movimentoOk) {
      this.apagandoHero = true;
      this.agendarHero(2200);
    }

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('scroll', aoRolar);
      espiao.disconnect();
      observadorFluxo?.disconnect();
    });
  }

  protected carregarPlanos(): void {
    this.carregandoPlanos.set(true);
    this.erroPlanos.set(null);
    this.api.planos().subscribe({
      next: (p) => { this.planos.set(p); this.carregandoPlanos.set(false); },
      error: (e: unknown) => { this.erroPlanos.set(mensagemDeErro(e)); this.carregandoPlanos.set(false); },
    });
  }

  protected digitou(valor: string): void {
    this.editando.set(true);
    this.editarTexto(valor);
  }

  protected editarTexto(texto: string): void {
    this.texto.set(texto);
    this.resultado.set(null);
  }

  protected interpretar(evento: Event): void {
    evento.preventDefault();
    this.editando.set(false);
    this.processar();
  }

  protected editar(): void {
    this.editando.set(true);
    this.agendarFoco(0);
  }

  protected escreverExemplo(exemplo: string): void {
    this.editando.set(true);
    this.editarTexto(exemplo);
  }

  protected focarDemo(evento: Event): void {
    evento.preventDefault();
    document
      .getElementById('simulador')
      ?.scrollIntoView({ behavior: this.movimentoOk ? 'smooth' : 'auto' });
    if (this.editando()) {
      this.agendarFoco(350, true);
    }
  }

  private agendarHero(atraso: number): void {
    this.timerHero = setTimeout(() => this.animarHero(), atraso);
  }

  private agendarFoco(atraso: number, preventScroll = false): void {
    clearTimeout(this.timerFoco);
    this.timerFoco = setTimeout(() => {
      this.timerFoco = undefined;
      this.host.nativeElement
        .querySelector<HTMLTextAreaElement>('#texto-simulador')
        ?.focus({ preventScroll });
    }, atraso);
  }

  private animarHero(): void {
    const atual = this.fraseHero();
    const frase = FRASES_HERO[this.indiceHero];

    if (this.apagandoHero) {
      const proxima = atual.slice(0, -1);
      this.fraseHero.set(proxima);
      if (!proxima) {
        this.indiceHero = (this.indiceHero + 1) % FRASES_HERO.length;
        this.apagandoHero = false;
        this.agendarHero(120);
      } else {
        this.agendarHero(55);
      }
      return;
    }

    const proxima = frase.slice(0, atual.length + 1);
    this.fraseHero.set(proxima);
    if (proxima === frase) {
      this.apagandoHero = true;
      this.agendarHero(2200);
    } else {
      this.agendarHero(110);
    }
  }

  protected processar(): void {
    if (!this.texto().trim()) return;
    this.resultado.set(simularExtracao(this.texto()));
  }
}
