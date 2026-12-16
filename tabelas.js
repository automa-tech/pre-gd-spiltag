const TABELAS = (() => {
    "use strict";

    const texto = new Intl.Collator("pt-BR", {numeric: true, sensitivity: "base"});
    const estados = new WeakMap();

    function chave(valor) {
        if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
        const limpo = String(valor ?? "").trim();
        if (!limpo || ["—", "Pendente", "Sem dados"].includes(limpo)) return null;
        const data = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(limpo);
        if (data) return data[3] + data[2] + data[1];
        const numero = limpo.replace(/\s*\(parcial\)$/, "");
        if (/^-?[\d.]+(,\d+)?%?$/.test(numero)) {
            // Mantém identificadores longos e códigos com zeros à esquerda como texto.
            const inteiro = /^\d+$/.test(numero);
            if (!inteiro || (numero.length < 16 && !/^0\d/.test(numero))) {
                return Number(numero.replace(/\./g, "").replace(",", ".").replace("%", ""));
            }
        }
        return limpo;
    }

    function ordenar(linhas, obter, crescente) {
        return linhas.map(linha => ({linha, valor: chave(obter(linha))})).sort((a, b) => {
            if (a.valor == null) return b.valor == null ? 0 : 1;
            if (b.valor == null) return -1;
            const diferenca = typeof a.valor === "number" && typeof b.valor === "number"
                ? a.valor - b.valor : texto.compare(String(a.valor), String(b.valor));
            return crescente ? diferenca : -diferenca;
        }).map(item => item.linha);
    }

    function valorCelula(linha, coluna) {
        const celula = linha.cells[coluna];
        if (celula.dataset.ordem !== undefined) return JSON.parse(celula.dataset.ordem);
        const campo = celula.querySelector("input");
        return campo?.type === "number" ? campo.valueAsNumber : celula.textContent;
    }

    function ligar(tabela, atualizar) {
        const folhas = tabela.tHead.querySelectorAll("th[data-coluna]");
        const cabecalhos = folhas.length ? Array.from(folhas).sort((a, b) => a.dataset.coluna - b.dataset.coluna)
            : Array.from(tabela.tHead.rows[0].cells);
        const estado = estados.get(tabela) || {coluna: -1, crescente: true};
        estados.set(tabela, estado);
        const marcar = () => cabecalhos.forEach((th, coluna) => {
            const seta = th.querySelector(".tabela-seta");
            if (!seta) return;
            const ativa = estado.coluna === coluna;
            th.setAttribute("aria-sort", ativa ? (estado.crescente ? "ascending" : "descending") : "none");
            seta.textContent = ativa ? (estado.crescente ? "↑" : "↓") : "↕";
        });
        const aplicar = () => {
            if (estado.coluna < 0 || !cabecalhos[estado.coluna]?.querySelector("button")) return;
            if (atualizar) {
                atualizar(estado);
                return;
            }
            const corpo = tabela.tBodies[0];
            const linhas = Array.from(corpo.rows);
            if (linhas.some(linha => linha.cells.length !== cabecalhos.length)) return;
            const ordenadas = ordenar(linhas, linha => valorCelula(linha, estado.coluna), estado.crescente);
            corpo.append(...ordenadas);
        };
        cabecalhos.forEach((th, coluna) => {
            const rotulo = th.textContent;
            if (th.dataset.semOrdem !== undefined || /^Aç(ão|ões)$/.test(rotulo)) return;
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "tabela-ordenar";
            botao.textContent = rotulo;
            if (th.dataset.rotuloOrdem) {
                botao.setAttribute("aria-label", th.dataset.rotuloOrdem);
                botao.title = th.dataset.rotuloOrdem;
            }
            const seta = document.createElement("span");
            seta.className = "tabela-seta";
            seta.setAttribute("aria-hidden", "true");
            botao.append(seta);
            th.replaceChildren(botao);
            botao.addEventListener("click", () => {
                estado.crescente = estado.coluna !== coluna || !estado.crescente;
                estado.coluna = coluna;
                marcar();
                aplicar();
            });
        });
        marcar();
        if (!atualizar) aplicar();
        return estado;
    }

    return Object.freeze({ordenar, ligar});
})();
