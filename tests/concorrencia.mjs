const BASE = 'http://localhost:8080/transacoes';
const A = 1; // conta A
const B = 5; // conta B

let primeiroErro = null;

async function post(caminho, corpo) {
    const r = await fetch(`${BASE}/${caminho}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
    });
    if (r.status !== 200 && !primeiroErro) {
        primeiroErro = `${r.status}: ${await r.text()}`;
    }
    return r.status;
}

const vezes = (n, fn) => Array.from({ length: n }, fn);

const saque = (valor, contaOrigemId) => post('saque', { valor, contaOrigemId });
const deposito = (valor, contaDestinoId) => post('deposito', { valor, contaDestinoId });
const transferencia = (valor, contaOrigemId, contaDestinoId) =>
    post('transferencia', { valor, contaOrigemId, contaDestinoId });

const cenarios = {
    saque: () => vezes(10, () => saque(20, A)),
    deposito: () => vezes(10, () => deposito(10, A)),
    cruzada: () => [
        ...vezes(100, () => transferencia(1, A, B)),
        ...vezes(100, () => transferencia(1, B, A)),
    ],
    depositoESaque: () => [
        ...vezes(10, () => deposito(10, A)),
        ...vezes(10, () => saque(10, A)),
    ],
};

const nome = process.argv[2];
if (!cenarios[nome]) {
    console.log('Use: node tests/concorrencia.mjs', Object.keys(cenarios).join(' | '));
    process.exit(1);
}
const respostas = await Promise.all(cenarios[nome]());
const contagem = {};
for (const s of respostas) contagem[s] = (contagem[s] || 0) + 1;
console.log(nome, contagem);
if (primeiroErro) console.log('Exemplo de erro ->', primeiroErro);