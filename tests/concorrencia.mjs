const BASE = 'http://localhost:8080/transacoes';

async function post(caminho, corpo) {
    const r = await fetch(`${BASE}/${caminho}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(corpo),
    });
    return r.status;
}

const vezes = (n, fn) => Array.from({ length: n }, fn);

const saque = (valor, contaOrigemId) => post('saque', { valor, contaOrigemId });
const deposito = (valor, contaDestinoId) => post('deposito', { valor, contaDestinoId });
const transferencia = (valor, contaOrigemId, contaDestinoId) =>
    post('transferencia', { valor, contaOrigemId, contaDestinoId });

const cenarios = {
    saque: () => vezes(10, () => saque(20, 1)),
    deposito: () => vezes(10, () => deposito(10, 1)),
    cruzada: () => [
        ...vezes(20, () => transferencia(1, 1, 2)),
        ...vezes(20, () => transferencia(1, 2, 1)),
    ],
    depositoESaque: () => [
        ...vezes(10, () => deposito(10, 1)),
        ...vezes(10, () => saque(10, 1)),
    ],
};

const nome = process.argv[2];
if (!cenarios[nome]) {
    console.log('Use: node scripts/concorrencia.mjs', Object.keys(cenarios).join(' | '));
    process.exit(1);
}
const respostas = await Promise.all(cenarios[nome]());
const contagem = {};
for (const s of respostas) contagem[s] = (contagem[s] || 0) + 1;
console.log(nome, contagem);