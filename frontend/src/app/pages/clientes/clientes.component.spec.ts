import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { ClienteDetalhe, ClienteResumo, Pagina } from '../../core/modelos';
import { ClientesComponent } from './clientes.component';

describe('ClientesComponent após cadastro', () => {
  let fixture: ComponentFixture<ClientesComponent>;
  let api: jasmine.SpyObj<ApiService>;

  const clienteCriado: ClienteDetalhe = {
    id: 'cliente-novo',
    tipoPessoa: 'PF',
    nomeOuRazaoSocial: 'Ana Exemplo',
    documento: null,
    telefone: null,
    email: null,
    endereco: null,
    observacoes: null,
    criadoEm: '2026-12-20T12:00:00Z',
    atualizadoEm: '2026-12-20T12:00:00Z',
  };
  const resumoCriado: ClienteResumo = {
    id: clienteCriado.id,
    nomeOuRazaoSocial: clienteCriado.nomeOuRazaoSocial,
    tipoPessoa: clienteCriado.tipoPessoa,
    documentoMascarado: null,
    telefone: null,
    criadoEm: clienteCriado.criadoEm,
    categoriasCompradas: ['Imóveis', 'Automóveis'],
  };
  const resumoSemCompras: ClienteResumo = {
    ...resumoCriado,
    id: 'cliente-sem-compras',
    nomeOuRazaoSocial: 'Bruno Sem Compras',
    categoriasCompradas: [],
  };
  const paginaVazia: Pagina<ClienteResumo> = {
    itens: [],
    paginaAtual: 1,
    tamanhoPagina: 20,
    totalItens: 0,
    totalPaginas: 0,
  };

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'tipos',
      'clientes',
      'criarCliente',
    ]);
    api.tipos.and.returnValue(of([]));
    api.criarCliente.and.returnValue(of(clienteCriado));

    await TestBed.configureTestingModule({
      imports: [ClientesComponent],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();
  });

  afterEach(() => fixture?.destroy());

  it('mostra o cliente cadastrado na lista e ignora uma resposta antiga', () => {
    const consultaInicial = new Subject<Pagina<ClienteResumo>>();
    const consultaAtualizada = new Subject<Pagina<ClienteResumo>>();
    api.clientes.and.returnValues(consultaInicial, consultaAtualizada);

    fixture = TestBed.createComponent(ClientesComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const botaoNovo = Array.from(host.querySelectorAll('button')).find(
      (botao) => botao.textContent?.includes('+ Novo cliente'),
    );
    expect(botaoNovo).toBeDefined();
    botaoNovo!.click();
    fixture.detectChanges();

    const campoNome =
      host.querySelector<HTMLInputElement>('input[id$="-nome"]')!;
    campoNome.value = clienteCriado.nomeOuRazaoSocial;
    campoNome.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    host
      .querySelector<HTMLFormElement>('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    fixture.detectChanges();

    expect(
      'categoria' in api.criarCliente.calls.mostRecent().args[0],
    ).toBeFalse();
    expect(api.clientes.calls.mostRecent().args[0]).toEqual({
      busca: clienteCriado.nomeOuRazaoSocial,
      tipoProdutoId: null,
      pagina: 1,
      tamanhoPagina: 20,
    });

    consultaAtualizada.next({
      ...paginaVazia,
      itens: [resumoCriado, resumoSemCompras],
      totalItens: 2,
      totalPaginas: 1,
    });
    fixture.detectChanges();
    expect(
      host.querySelector('#aba-lista')?.getAttribute('aria-selected'),
    ).toBe('true');
    expect(
      host.querySelector('#painel-lista')?.hasAttribute('hidden'),
    ).toBeFalse();
    expect(host.querySelector('tbody')?.textContent).toContain(
      clienteCriado.nomeOuRazaoSocial,
    );
    const linhas = host.querySelectorAll<HTMLTableRowElement>('tbody tr');
    expect(linhas[0].querySelector('[data-label="Categoria"]')?.textContent)
      .toContain('Imóveis, Automóveis');
    expect(linhas[1].querySelector('[data-label="Categoria"]')?.textContent)
      .toContain('Sem compras');

    consultaInicial.next(paginaVazia);
    fixture.detectChanges();
    expect(host.querySelector('tbody')?.textContent).toContain(
      clienteCriado.nomeOuRazaoSocial,
    );
  });
});
