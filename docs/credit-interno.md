# Credit · homologação

## Uso

Em Meu cadastro, salve o rascunho. Complete telefone, documento fictício, endereço e, na PJ, representante, sócios e beneficiários. Baixe e anexe o modelo JSON sem mudar o conteúdo. Somente esse formato é aceito. A ficha não comprova identidade. Ao solicitar correção, a administração encerra a versão enviada e abre novo rascunho. Só aprove cadastros de teste.

Em Configurações, ative TOTP no seu aparelho e consulte as sessões. A lista mostra no máximo 30 registros e o dispositivo é estimado. O bloqueio de 15 minutos é do navegador. A revogação de outras sessões não invalida imediatamente um JWT emitido. A equipe usa Configurações > Área da equipe autorizada. Apenas o administrador atribui uma função interna por usuário. Não atribua acessos a partir de IDs recebidos por mensagens sem confirmar a identidade.

Operador consulta solicitações de suporte. Analista vê pendências e registra parecer sem decidir. Financeiro consulta folhas. Auditor consulta alterações. AAL2 é obrigatório para a equipe. O painel exibe os últimos 50 eventos e 50 alterações, sem substituição do histórico. Use o UUID da conta para consultar fora das 100 mais recentes. Suspensão bloqueia lançamentos em ambas as direções nessa conta. Teto é por débito. Não existe bloqueio global de pessoa. Solicite justificativa e revisão independente antes de estornar. A regra exige administrador fora das duas pontas, par original íntegro, saldo, disponibilidade e limite. Não há estorno parcial ou automático.

O relatório em Contas permite todas as contas próprias, filtros e exportação de até 5.000 itens por consulta. A contraparte nominal vale para transferências entre clientes. Os totais incluem todos os lançamentos do período. A folha exporta XLSX e PDF após conferir soma e quantidade.

## Continuidade e reversão

Backup lógico parcial em scripts/backup-logico.sh. Em host confiável, use PostgreSQL 17 compatível, serviço libpq com verify-full e passfile protegido, certificado público RSA verificado (chave privada separada), OpenSSL 3 com CMS AES-256-GCM e diretório criptografado fora do repositório. Defina PGSERVICE, CREDIT_RECIPIENT e CREDIT_BACKUP_DIR. Agende só depois de validar espaço, retenção e destinatário. Um arquivo .part é incompleto. A rotina cobre somente public, credit_private e baas_private. Planeje separadamente Auth, papéis, chaves, extensões, políticas de Storage e objetos. Não exporte usuários para estações de trabalho.

Verifique SHA256SUMS, depois openssl cms -decrypt -binary -inform DER -inkey CHAVE_PRIVADA -in app.dump.cms -out arquivo.dump em volume criptografado. Aguarde código de saída zero antes de usar pg_restore --list arquivo.dump em máquina isolada. Restaure somente em banco descartável sem rede externa com pré-requisitos instalados e papéis equivalentes. Use pg_restore --exit-on-error --single-transaction. Compare quantidades, somas, isolamento e histórico, registre tempo e falhas. Não restaure por cima do banco da aplicação. Metas propostas de homologação são RPO 24h e RTO 8h, ainda não certificados.

Para voltar ao aplicativo 91d4180, promova o deployment anterior e mantenha os controles financeiros. A revisão antiga não registra justificativa e a política restritiva bloqueará transições diretas. Para restaurar compatibilidade anterior, somente após revisão de segurança, remova as políticas credit_draft_only e credit_new_draft em transação e valide RLS anterior. Não descarte tabelas, estornos, aceites ou decisões. Se precisar isolar a RPC, revogue EXECUTE de authenticated nas duas funções credit_ops e credit_private.ops. Preserve guard_entry enquanto houver bloqueios ou limites ativos. Interrompa gravações se houver incidente de integridade.

## Pendências de operação

O aviso de privacidade é minuta. Antes do uso externo, definir bases legais, calendário de retenção por classe, responsável, aprovação de descarte, bloqueio por litígio e resposta a incidentes. Os casos de risco são manuais. Faltam validação de documentos reais, PLD operacional, monitoramento ativo e revisão profissional. Não ativar processamento financeiro.
