# Credit • reservas e diário simulado

O saldo contábil soma os lançamentos. O disponível desconta a reserva ativa e o bloqueio da conta. Pendente é a parcela das reservas já vencida que aguarda o agendador. Nunca subtraia o pendente novamente. O diário privado deriva as duas partidas da transferência original e utiliza a contrapartida interna de compensação para lançamentos avulsos ou de folha. Não cria novo saldo de cliente. Uma simulação histórica sem lançamento permanece fora do diário.

No Credit Payroll, selecione um lote agendado com duas aprovações, escolha uma origem e confirme a reserva. Lotes anteriores não entram automaticamente. A data usa o horário de Brasília. A tarefa credit-payroll-sandbox-v1 examina até 25 lotes a cada cinco minutos. Somente o agendador privado pode executar o processamento automático. Não há chamada externa. O cancelamento libera a reserva, mantém o lote aprovado e permite simulação manual na data devida. Para um novo agendamento utilize um novo lote e refaça a aprovação.

A falha de execução desfaz o débito na mesma transação, deixa estado failed e libera o saldo reservado. Não repetir automaticamente. Consulte o histórico, o teto e a suspensão. No painel, verifique pendências e divergências antes de qualquer nova tentativa. Nunca corrija saldos diretamente.

## Reversão e continuidade

Base af43d97. Para interromper o agendamento, use cron.unschedule com o nome credit-payroll-sandbox-v1. Não desative a extensão compartilhada. Preserve o bloqueio no banco, o diário e os registros. Antes de voltar à interface anterior, interrompa novas reservas, confira as pendentes por conta e deixe o titular cancelá-las ou aguarde a liquidação simulada autorizada. A versão antiga exibe somente saldo contábil. Não apague as tabelas. O script de backup lógico inclui credit_private, porém não as configurações do cron. Recrie o agendamento apenas após validar o banco restaurado em ambiente isolado.

Para testes SQL, reservas.sql é transacional e requer ambiente sem outras ordens vencidas. A preparação de concorrência usa schema exclusivo e vazio, sem copiar linhas de usuários. Nunca reutilize schema existente. Os testes por papel PostgreSQL não comprovam autenticação por senha, e-mail ou TOTP.

## Evidência de 12/12/2026

Em tabelas descartáveis sem dados de clientes, os processos PostgreSQL 30362, 30365, 30363 e 30364 tiveram intervalos sobrepostos. Duas requisições de 60 sobre saldo de 100 produziram um sucesso e uma recusa. Duas repetições devolveram a mesma referência. Os dois pedidos de transferência própria de 10 compartilharam identificador. Os processadores 30391 e 30387, junto com a tentativa manual 30388, geraram uma única simulação de 5. Saldo final 25. As funções foram copiadas com esquema redirecionado e a autorização simulada por papel e identidade SQL. Não houve autenticação por senha nessas conexões.

Para reproduzir em homologação isolada, confirme ausência do schema credit_qa_reservas e de jobs credit-qa-reservas-*. Use isolation-setup.sql, depois isolation-run.sql no psql e, após verificar os 13 resultados, isolation-cleanup.sql. A reprodução usa esperas fixas. Na execução original as fases foram conferidas individualmente. Em caso de interrupção, confira o estado dos jobs e dos objetos antes de limpar. Não remova o agendador regular.

## Regressão pela API de homologação

Em uma etapa separada da concorrência SQL, financial-concurrency.cjs passou nas 14 verificações com quatro sessões autenticadas pelo Supabase Auth. api-flow.cjs também passou. O teste de navegador usou a interface local, SDK 2.49.10 e tráfego repassado ao Supabase real. A expectativa de saldo foi ajustada à sequência de operações simuladas. O teste confirmou envio, recebimento, persistência, download e saída. A autenticação TOTP foi validada somente em usuário fictício e o fator foi removido. A entrega de e-mail e o uso de um link real de redefinição continuam sem validação.

Foram removidas as quatro identidades temporárias, suas cinco contas e os respectivos lançamentos. Os 20 eventos de auditoria foram preservados na área privada credit_private.qa_event_archive para manter evidências sem dependência das identidades descartáveis. O projeto retornou a dez lançamentos, uma transferência entre clientes e uma simulação de folha histórica. Não há ordem ativa criada por esta etapa.
