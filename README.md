# Bank API - Spring Boot + Oracle

API REST de um sistema bancário simples, desenvolvida para praticar Java, Spring Boot, Orientação a Objetos e PL/SQL (procedures) com Oracle Database.

## Objetivo

Projeto de estudo para praticar conceitos técnicos exigidos em vagas de desenvolvimento, unindo back-end Java com banco de dados Oracle — com foco especial em integração Java + PL/SQL para regras de negócio críticas (transferências bancárias).

## Tecnologias

- Java 17+
- Spring Boot
- Spring Data JPA
- Oracle Database 23ai Free (via Docker)
- Flyway (versionamento de banco de dados)
- PL/SQL
- Maven
- Docker Compose

## Como rodar

### Pré-requisitos

- Docker
- Java 17+
- Maven

### Passos

1. Clone o repositório

2. Crie o arquivo `.env` na raiz do projeto, baseado no `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Edite o `.env` e defina uma senha (ex: `ORACLE_PWD=SuaSenha123`)

3. Suba o banco Oracle com Docker Compose:
   ```bash
   docker compose up -d
   ```
   Aguarde ~2 minutos para o banco inicializar completamente. Acompanhe com:
   ```bash
   docker logs -f oracle-banco
   ```
   até aparecer a mensagem `DATABASE IS READY TO USE!`

4. Exporte a variável de ambiente da aplicação (mesma senha usada no `.env`):
   ```bash
   export DB_PASSWORD=SuaSenha123
   ```

5. Rode a aplicação (as tabelas e a procedure são criadas automaticamente via Flyway):
   ```bash
   ./mvnw spring-boot:run
   ```

6. A API estará disponível em `http://localhost:8080`

##  Funcionalidades

- [x] Cadastro e consulta de clientes
- [x] Criação e consulta de contas (vinculadas a um cliente)
- [x] Transferência entre contas (via procedure PL/SQL, com validação de saldo e lock das duas contas em ordem fixa, para evitar deadlock)
- [x] Depósito (via JPA, com lock pessimista para evitar perda de atualização)
- [x] Saque (via procedure PL/SQL, usando function de validação de saldo)
- [x] Consulta de histórico de transações
- [x] Log de auditoria automático de mudanças de saldo (via trigger)
- [x] Consulta de saldo total por cliente (via view, somando todas as contas)
- [x] Tratamento global de erros (validação, entidade não encontrada, erros de negócio da procedure)

##  Endpoints

### Clientes

| Método | Rota | Descrição |
|---|---|---|
| POST | /clientes | Cria um cliente |
| GET | /clientes | Lista todos os clientes |
| GET | /clientes/{id} | Busca cliente por id |
| GET | /clientes/saldo-total | Lista o saldo total de cada cliente, somando todas as contas (via view) |

### Contas

| Método | Rota | Descrição |
|---|---|---|
| POST | /contas | Cria uma conta (vinculada a um cliente) |
| GET | /contas | Lista todas as contas |
| GET | /contas/{id} | Busca conta por id |

### Transações

| Método | Rota | Descrição |
|---|---|---|
| POST | /transacoes/transferencia | Realiza uma transferência entre duas contas |
| POST | /transacoes/saque | Realiza um saque de uma conta |
| POST | /transacoes/deposito | Realiza um depósito em uma conta |
| GET | /transacoes | Lista todas as transações |
| GET | /transacoes/{id} | Busca transação por id |

### Auditoria

| Método | Rota | Descrição |
|---|---|---|
| GET | /auditoria | Lista o histórico de alterações de saldo (gerado automaticamente por trigger) |

## Destaques técnicos

- Procedures PL/SQL (transferência e saque) com validação de regras de negócio (contas iguais, valor inválido, saldo insuficiente) e `FOR UPDATE` para prevenir race conditions. Na transferência, as duas contas são travadas sempre na mesma ordem (menor id primeiro), o que elimina deadlock em transferências cruzadas
- Lock pessimista (`@Lock(PESSIMISTIC_WRITE)`) no depósito via JPA, para que ele respeite os locks das procedures e não sobrescreva o saldo de um saque concorrente
- Function PL/SQL (`saldo_suficiente`) reutilizada pela procedure de saque para validar disponibilidade de saldo
- Trigger de auditoria (`AFTER UPDATE ... FOR EACH ROW`) que registra automaticamente todo histórico de mudanças de saldo, independente de qual operação a originou
- View (`view_saldo_por_cliente`) que agrega saldo total e número de contas por cliente, usando `LEFT JOIN` e `COALESCE` para incluir corretamente clientes sem contas
- Transação gerenciada pelo Spring (`@Transactional`), delegando commit/rollback à aplicação em vez de controlar isso dentro da procedure
- Versionamento de banco de dados com Flyway
- Ambiente 100% reproduzível via Docker Compose (usuário do banco criado automaticamente no startup, via script de inicialização)
- Tratamento global de exceções (`@RestControllerAdvice`), incluindo extração de mensagens de erro customizadas vindas da procedure PL/SQL (`RAISE_APPLICATION_ERROR`)


## Testes de concorrência

Para validar o comportamento com operações simultâneas, o projeto tem um script que dispara várias requisições ao mesmo tempo contra a API (`tests/concorrencia.mjs`, precisa de Node 18+).

### Como rodar

1. Suba o banco e a aplicação.
2. Crie duas contas e ajuste as constantes `A` e `B` no topo do script com os ids delas.
3. Resete os saldos antes de cada rodada:
   ```sql
   UPDATE contas SET saldo = 1000 WHERE id IN (1, 5);
   COMMIT;
   ```
4. Rode um cenário:
   ```bash
   node tests/concorrencia.mjs saque | deposito | depositoESaque | cruzada
   ```

### Cenários e resultados

| Cenário | O que faz | Antes das correções | Depois |
|---|---|---|---|
| `saque` | 10 saques de 20 em uma conta com saldo 100 | 5 sucessos e 5 recusas, saldo 0 (correto) | igual |
| `deposito` | 10 depósitos de 10 em uma conta com saldo 0 | saldo final 10, esperado 100 (depósitos perdidos) | saldo final 100 |
| `depositoESaque` | 10 depósitos e 10 saques de 10 em uma conta com saldo 100 | saldo final 70, esperado 100 | saldo final 100 |
| `cruzada` | 20 transferências de A para B e 20 de B para A | 21 sucessos e 19 erros 500 (`ORA-00060`, deadlock) | 40 sucessos, as duas contas em 1000 |

### Problemas encontrados e correções

- **Deadlock em transferências cruzadas:** a procedure travava só a conta de origem, então A→B e B→A simultâneas esperavam uma pela outra. Passou a travar as duas contas sempre na mesma ordem (migration V12).
- **Perda de atualização no depósito:** o depósito lia o saldo sem travar a linha, então dois depósitos, ou um depósito junto com um saque, sobrescreviam um ao outro sem erro. Passou a usar `findByIdForUpdate` com lock pessimista.

### Próximos passos

- Transformar os cenários em testes automatizados (JUnit) rodando na pipeline.

## Próximos passos

- Autenticação e validação de titularidade de conta