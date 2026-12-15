const MES = (() => {
    "use strict";

    const normalizar = valor => String(valor ?? "").trim().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    let carregador;

    function carregarLeitor() {
        if (globalThis.XLSX) return Promise.resolve(globalThis.XLSX);
        if (!carregador) {
            carregador = new Promise((resolve, reject) => {
                const script = document.createElement("script");
                script.src = "vendor/xlsx.full.min.js";
                script.onload = () => resolve(globalThis.XLSX);
                script.onerror = () => {
                    script.remove();
                    carregador = null;
                    reject(new Error("O leitor Excel não carregou. Confira os arquivos da pasta vendor."));
                };
                document.head.append(script);
            });
        }
        return carregador;
    }

    function converterData(valor, leitor, ano1904) {
        let iso;
        if (typeof valor === "number") {
            const partes = leitor.SSF.parse_date_code(valor, {date1904: ano1904});
            if (partes) iso = [String(partes.y).padStart(4, "0"), partes.m, partes.d]
                .map(parte => String(parte).padStart(2, "0")).join("-");
        } else {
            const texto = String(valor ?? "").trim();
            if (/^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/.test(texto)) iso = texto.slice(0, 10);
            const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s.*)?$/.exec(texto);
            if (br) iso = [br[3], br[2].padStart(2, "0"), br[1].padStart(2, "0")].join("-");
        }
        const data = new Date(iso + "T00:00:00Z");
        if (!Number.isFinite(data.getTime()) || data.toISOString().slice(0, 10) !== iso) {
            throw new Error("Data inválida.");
        }
        return iso;
    }

    function quantidade(valor) {
        if (typeof valor === "string") {
            const texto = valor.trim();
            if (/^\d+(?:\.\d{3})*,\d+$/.test(texto)) {
                valor = Number(texto.replace(/\./g, "").replace(",", "."));
            } else if (/^\d+(?:\.\d+)?$/.test(texto)) {
                valor = Number(texto);
            }
        }
        if (!Number.isFinite(valor) || valor < 0) throw new Error("Quantidade inválida.");
        return valor;
    }

    function texto(valor, rotulo, opcional = false) {
        const resultado = String(valor ?? "").trim();
        if (!resultado && !opcional) throw new Error("Preencha " + rotulo + ".");
        return resultado;
    }

    function analisar(leitor, bytes, tipo) {
        // A dimensão declarada pelo Prodwin pode terminar antes da última linha com dados.
        const arquivo = leitor.read(bytes, {type: "array", nodim: true});
        const aba = arquivo.Sheets.Geral;
        if (!aba?.["!ref"]) throw new Error("O relatório do MES precisa conter a aba Geral.");
        const limite = leitor.utils.decode_range(aba["!ref"]).e.r;
        if (limite >= 50000) throw new Error("O relatório ultrapassa 50.000 linhas. Exporte um período menor.");
        const perdas = tipo === "PERDAS";
        if (!perdas && tipo !== "PRODUCAO") throw new Error("Selecione o tipo de relatório.");
        const linhaCab = perdas ? 8 : 6;
        const esperado = perdas
            ? ["codigo", "maquina", "codigo", "produto", "operador", "codigo", "motivoperda", "qtdperda"]
            : ["dia", "maquina", "turno", "producaoliquida"];
        const celula = (linha, coluna) => aba[leitor.utils.encode_cell({r: linha - 1, c: coluna})];
        if (!esperado.every((nome, indice) => normalizar(celula(linhaCab, indice)?.v) === nome)) {
            throw new Error("O cabeçalho da aba Geral não corresponde ao relatório selecionado.");
        }
        const lerData = valor => converterData(valor, leitor, Boolean(arquivo.Workbook?.WBProps?.date1904));
        const inicio = lerData(celula(perdas ? 4 : 3, 2)?.v);
        const fim = lerData(celula(perdas ? 4 : 3, 3)?.v);
        if (fim < inicio || (perdas && inicio !== fim)) {
            throw new Error(perdas ? "Exporte o relatório de perdas com a mesma data inicial e final."
                : "Confira o período do relatório de produção.");
        }

        const registros = [];
        for (let linha = linhaCab + 1; linha <= limite + 1; linha++) {
            const valores = esperado.map((_, coluna) => celula(linha, coluna)?.v);
            if (valores.every(valor => valor == null || String(valor).trim() === "")) continue;
            const codigo = (coluna, rotulo, opcional) => {
                const campo = celula(linha, coluna);
                const exibido = typeof campo?.v === "number" && /^0\d+$/.test(campo.w ?? "") ? campo.w : campo?.v;
                const valor = texto(exibido, rotulo, opcional);
                if (valor.startsWith("=")) throw new Error("Código inválido em " + rotulo + ".");
                return valor;
            };
            try {
                if (perdas) {
                    registros.push({data: inicio, recurso: codigo(0, "o código da máquina").toUpperCase(),
                        produto: codigo(2, "o produto", true), descricaoProduto: texto(valores[3], "a descrição", true),
                        codigoMotivo: codigo(5, "o código do motivo"), motivo: texto(valores[6], "o motivo da perda"),
                        quantidade: quantidade(valores[7])});
                } else {
                    const data = lerData(valores[0]);
                    if (data < inicio || data > fim) throw new Error("A data está fora do período do relatório.");
                    registros.push({data, recurso: codigo(1, "o código da máquina").toUpperCase(),
                        turno: texto(valores[2], "o turno"), quantidade: quantidade(valores[3])});
                }
            } catch (erro) {
                throw new Error("Linha " + linha + ": " + erro.message);
            }
        }
        const datas = [...new Set([...registros.map(registro => registro.data), ...(inicio === fim ? [inicio] : [])])]
            .sort().filter(data => ![0, 6].includes(new Date(data + "T00:00:00Z").getUTCDay()));
        if (!datas.length) throw new Error("O arquivo não contém nenhuma data de segunda a sexta-feira para importar.");
        return {registros, datas};
    }

    async function ler(arquivo, tipo) {
        if (!arquivo || !/\.xlsx?$/i.test(arquivo.name)) throw new Error("Selecione um arquivo XLS ou XLSX do MES.");
        if (arquivo.size > 15 * 1024 * 1024) throw new Error("O arquivo deve ter até 15 MB.");
        return analisar(await carregarLeitor(), await arquivo.arrayBuffer(), tipo);
    }

    return Object.freeze({ler, analisar});
})();
