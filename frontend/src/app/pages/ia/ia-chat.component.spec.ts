import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { RespostaConversa } from '../../core/modelos';
import { IaChatComponent } from './ia-chat.component';

describe('IaChatComponent', () => {
  let fixture: ComponentFixture<IaChatComponent>;
  let api: jasmine.SpyObj<ApiService>;

  const resposta = (sessaoId: string, nome: string | null = null): RespostaConversa => ({
    sessaoId,
    status: nome ? 'AguardandoConfirmacao' : 'Coletando',
    camposFaltantes: nome ? [] : ['Telefone'],
    rascunho: {
      tipoPessoa: 'PF',
      nomeOuRazaoSocial: nome,
      documento: null,
      telefone: null,
      email: null,
      endereco: null,
      observacoes: null,
      tipoProdutoNome: 'Bijuterias',
      produtoNome: 'Colar',
      quantidade: 2,
      valorUnitario: 35,
      precoCatalogo: 35,
    },
    mensagem: 'Dados atualizados.',
    clienteId: null,
    vendaId: null,
  });

  beforeEach(async () => {
    api = jasmine.createSpyObj<ApiService>('ApiService', [
      'sessaoAtiva',
      'enviarMensagemIa',
      'acaoSessao',
    ]);
    api.sessaoAtiva.and.returnValue(of(null));

    await TestBed.configureTestingModule({
      imports: [IaChatComponent],
      providers: [
        provideRouter([]),
        { provide: ApiService, useValue: api },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(IaChatComponent);
    fixture.detectChanges();
  });

  it('envia a sessão ativa nas mensagens subsequentes e atualiza o rascunho recebido', fakeAsync(() => {
    api.enviarMensagemIa.and.returnValues(
      of(resposta('sessao-1')),
      of(resposta('sessao-1', 'Ana Lima')),
    );

    const componente = fixture.componentInstance as unknown as {
      rascunho: string;
      enviar(): void;
      sessaoId(): string | null;
    };

    componente.rascunho = 'Ana Lima';
    componente.enviar();
    tick(2500);
    componente.rascunho = 'telefone 11988887777';
    componente.enviar();

    expect(api.enviarMensagemIa.calls.count()).toBe(2);
    expect(api.enviarMensagemIa.calls.argsFor(0)).toEqual(['Ana Lima', null]);
    expect(api.enviarMensagemIa.calls.argsFor(1)).toEqual(['telefone 11988887777', 'sessao-1']);
    expect(componente.sessaoId()).toBe('sessao-1');
  }));
});
