**Versão 1.2.3**

Esta versão altera o campo de valor do crédito parcelado para representar o valor individual de cada parcela. Na edição de um parcelamento, permite aplicar a alteração somente à parcela selecionada ou a uma quantidade escolhida de parcelas seguintes. Parcelas pagas mantêm seu status e registros sem vínculo completo são editados individualmente, sem tentar alterar outras compras.

# Nexo — Controle Financeiro

**Histórico da versão 1.2.2**

A versão 1.2.2 introduziu a exclusão definitiva de movimentações no Firestore. Ocorrências recorrentes excluídas são marcadas no cadastro da recorrência para não serem recriadas no mesmo mês. Lançamentos cancelados permanecem visíveis em seção separada até a exclusão definitiva.

Aplicação PWA de controle financeiro pessoal com interface híbrida: telas tradicionais e assistente conversacional.

## O que está incluído

- Dashboard com saldos, receitas, despesas e pendências.
- Movimentações de receitas, despesas e transferências.
- Contas com saldo inicial e saldo calculado.
- Cartões, limite e compras parceladas.
- Despesas recorrentes com geração mensal de lançamentos pendentes, seleção de conta/débito ou cartão de crédito, pausa e encerramento.
- Empréstimos e dívidas (controle informativo inicial), com exclusão individual do cadastro sem apagar lançamentos financeiros.
- Orçamentos por categoria.
- Relatórios básicos e exportação JSON.
- Assistente conversacional com perguntas complementares e confirmação antes de salvar.
- Modo demonstração local.
- PWA e cache do shell.
- Firebase Authentication e Firestore opcionais.
- Regras iniciais do Firestore e Cloud Function reservada à interpretação por IA.

## Importante: estado desta entrega

Esta é uma aplicação de controle financeiro pessoal (versão 1.2.2), não uma solução bancária certificada nem uma garantia de ausência de defeitos. Antes de usar com dados reais:

### Regra de situação dos lançamentos (1.1.3)
- Receitas e despesas novas começam como pendentes, mesmo quando vinculadas a conta/débito.
- No cadastro e na edição, é possível marcar uma receita como recebida ou uma despesa como paga.
- O saldo das contas considera somente movimentações pagas.
- Compras no cartão de crédito permanecem pendentes até existir um fluxo próprio de pagamento de fatura; por isso, a situação não é editável no cadastro da compra.
- Transferências entre contas continuam concluídas automaticamente.
- Lançamentos existentes não são alterados automaticamente pela atualização.
1. Configure um projeto Firebase novo.
2. Ative Authentication por e-mail/senha e crie o Firestore.
3. Preencha `js/firebase-config.js` com a configuração Web do projeto.
4. Publique `firestore.rules`.
5. Faça testes de ponta a ponta com dados fictícios e confira saldos, faturas e parcelas.
6. Configure a chave `OPENAI_API_KEY` como Secret do Firebase Functions se for habilitar a interpretação por IA. Não coloque essa chave no frontend.

## Testes

Execute `npm test` com Node.js 20 ou superior.

## Rodar localmente

PWA e módulos ES precisam de servidor HTTP. Na pasta do projeto:

```bash
python -m http.server 8080
```

Acesse `http://localhost:8080`.

O modo demonstração funciona sem Firebase. Login real, criação de conta e recuperação de senha exigem configuração Firebase.

## Publicação

Pode ser publicado em GitHub Pages como site estático. Para login real, configure domínio autorizado no Firebase Authentication. Para Cloud Functions, publique a pasta `functions` pelo Firebase CLI.

## Modelo de dados e migração 1.1.0

Os dados passam a ser armazenados em documentos independentes nas subcoleções de cada usuário:

- `users/{uid}/accounts/{id}`
- `users/{uid}/cards/{id}`
- `users/{uid}/transactions/{id}`
- `users/{uid}/categories/{id}`
- `users/{uid}/recurring/{id}`
- `users/{uid}/loans/{id}`
- `users/{uid}/budgets/{id}`
- `users/{uid}/chat/{id}`
- `users/{uid}/meta/app` para preferências e versão do esquema.

Na primeira abertura após a atualização, o aplicativo procura o documento legado `users/{uid}/private/data`, copia seus registros para as novas subcoleções e grava a versão do esquema em `meta/app`. O documento legado é mantido como cópia de segurança e as novas regras permitem sua leitura, mas bloqueiam novas gravações nele. A migração é idempotente: se for interrompida antes da marcação de conclusão, pode ser repetida sem apagar os registros já copiados.

As gravações comuns comparam a versão de cada documento dentro de uma transação. Se outro dispositivo alterar o mesmo registro desde a última leitura, a gravação é recusada para evitar sobrescrita silenciosa. O aplicativo solicita recarregar os dados. A atualização não oferece sincronização offline automática; uma gravação só é confirmada quando o Firebase responde com sucesso.

## Regras financeiras e limitações conhecidas

- Compras no crédito são tratadas como compromissos do cartão; o pagamento de fatura ainda não possui fluxo próprio nesta versão.
- Parcelas são geradas com ajuste de centavos na última parcela e datas limitadas ao último dia do mês.
- As recorrências geram despesas pendentes ao abrir o aplicativo. Se o app ficar fechado por um ou mais meses, as ocorrências mensais não geradas são recuperadas no próximo acesso. A geração não é executada em segundo plano com o aplicativo fechado. Cada ocorrência pode ser paga, editada ou cancelada sem alterar as demais; pausar ou encerrar a regra não apaga o histórico. Regras antigas sem mês inicial e forma de pagamento precisam ser configuradas antes de gerar lançamentos. Empréstimos continuam como cadastros de controle, sem amortização contratual automática.
- A consulta de saldo considera somente lançamentos pagos e contas cadastradas.
- O assistente local interpreta frases simples em português e faz perguntas; não substitui validação manual. A integração de IA é um endpoint separado e ainda precisa ser ligada à interface.
- O modo local usa armazenamento do navegador. Não é sincronizado entre dispositivos e não deve ser usado como único backup.
- O service worker armazena apenas arquivos da aplicação, não dados bancários.

## Segurança

- Não publique dados privados, senhas ou segredos.
- Use regras do Firestore e autenticação.
- A configuração Web do Firebase não é segredo, mas a segurança depende das regras.
- A chave de IA deve ficar em Secret Manager / Firebase Functions.
- Exporte backups periodicamente e guarde-os em local seguro.


### Comparação visual do saldo (1.1.4)
Na tela Contas e carteiras, o saldo fica verde quando supera as despesas pendentes do mês vinculadas àquela conta, preto quando é igual e vermelho quando é menor. O comparativo considera somente despesas pendentes não pagas no mês atual; despesas pagas, canceladas, de outros meses e compras no cartão de crédito não entram. O cálculo do saldo permanece inalterado.


### Comparação visual do saldo na Visão geral (1.1.5)
O cartão Saldo nas contas aplica as mesmas cores da tela Contas e carteiras, comparando o saldo total com as despesas pendentes do mês selecionado.


### Consulta mensal da Visão geral (1.1.6)
A Visão geral permite selecionar qualquer um dos 12 meses do ano escolhido. Os indicadores, a lista de movimentações e as despesas por categoria acompanham o mês selecionado. O seletor de ano inclui o ano atual e anos que tenham lançamentos não cancelados.
Na Visão geral, o indicador Saldo nas contas usa o mesmo critério da tela Contas e carteiras: verde quando o saldo total supera as despesas pendentes do mês vinculadas às contas, preto quando é igual e vermelho quando é menor. O valor das despesas pendentes considerado aparece abaixo do saldo. Despesas pagas, canceladas, de outros meses e compras no cartão de crédito ficam fora do comparativo. O cálculo do saldo não foi alterado.


### Histórico completo por ano e mês (1.1.7)
A tela Movimentações organiza os lançamentos não cancelados em grupos por ano e mês, do período mais recente ao mais antigo. Cada mês pode ser expandido ou recolhido e mostra a quantidade de movimentações. Os registros e seus dados não são alterados.

## Versão 1.2.2 — edição e exclusão por registro

- Movimentações: ações individuais de editar e excluir definitivamente; opção de marcar como paga/recebida quando aplicável.
- Contas, cartões, empréstimos, orçamentos, recorrências e categorias: ações individuais de edição e exclusão.
- Mensagens do assistente: edição e exclusão individual do histórico.
- Ao excluir uma conta ou cartão, o app informa e remove também os lançamentos e regras recorrentes vinculados, evitando documentos órfãos.
- Ao excluir uma recorrência, remove também suas ocorrências geradas.
- Categoria vinculada a movimentações ou orçamentos não pode ser excluída até que os vínculos sejam alterados.
- A exclusão usa a comparação com a linha de base do Firestore; os documentos removidos são enviados como `transaction.delete()` e só são confirmados na interface após sucesso da gravação.
