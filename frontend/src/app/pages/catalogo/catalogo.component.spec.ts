import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { Produto } from '../../core/modelos';
import { CatalogoComponent } from './catalogo.component';

describe('CatalogoComponent', () => {
  let fixture: ComponentFixture<CatalogoComponent>;
  let api: jasmine.SpyObj<ApiService>;

  const produtoLegado: Produto = {
    id: 'produto-1',
    tipoProdutoId: 'tipo-1',
    tipoProdutoNome: 'Consórcio',
    nome: 'Plano legado',
    precoBase: 250,
    quantidadeParcelas: null,
    ativo: true,
  };

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'tipos',
      'produtos',
      'criarProduto',
      'atualizarProduto',
    ]);
    api.tipos.and.returnValue(of([]));
    api.produtos.and.returnValue(of([produtoLegado]));
    api.criarProduto.and.returnValue(of({ ...produtoLegado, quantidadeParcelas: 12 }));
    api.atualizarProduto.and.returnValue(of({ ...produtoLegado, quantidadeParcelas: 12 }));

    await TestBed.configureTestingModule({
      imports: [CatalogoComponent],
      providers: [{ provide: ApiService, useValue: api }],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogoComponent);
    fixture.detectChanges();
  });

  it('exige parcelas inteiras e inclui a quantidade na criação', () => {
    const componente = fixture.componentInstance as unknown as {
      formProduto: import('@angular/forms').FormGroup;
      salvarProduto(): void;
    };
    const form = componente.formProduto;
    form.setValue({
      tipoProdutoId: 'tipo-1',
      nome: 'Plano novo',
      precoBase: 250,
      quantidadeParcelas: 1.5,
    });

    expect(form.invalid).toBeTrue();
    componente.salvarProduto();
    expect(api.criarProduto).not.toHaveBeenCalled();
    fixture.detectChanges();
    const campoParcelas = fixture.nativeElement.querySelector('#p-parcelas') as HTMLInputElement;
    expect(campoParcelas.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.textContent).toContain('Use um número inteiro igual ou maior que 1');

    form.patchValue({ quantidadeParcelas: 12 });
    expect(form.valid).toBeTrue();
    componente.salvarProduto();
    expect(api.criarProduto).toHaveBeenCalledWith({
      tipoProdutoId: 'tipo-1',
      nome: 'Plano novo',
      precoBase: 250,
      quantidadeParcelas: 12,
    });
  });

  it('encaminha produto legado com parcelas ausentes para edição sem presumir valor', () => {
    const componente = fixture.componentInstance as unknown as {
      alternarProduto(produto: Produto): void;
      formProduto: import('@angular/forms').FormGroup;
      erro(): string | null;
    };

    componente.alternarProduto(produtoLegado);

    expect(api.atualizarProduto).not.toHaveBeenCalled();
    expect(componente.formProduto.get('quantidadeParcelas')?.value).toBeNull();
    expect(componente.erro()).toContain('ainda não informa a quantidade de parcelas');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Não informada');
    expect(fixture.nativeElement.textContent).toContain('Preencha antes de salvar');
  });
});
