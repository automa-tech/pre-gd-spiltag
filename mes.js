const MES = (() => {
    "use strict";

    const normalizar = valor => String(valor ?? "").trim().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    const nomes = {
        data: ["dia", "data", "datareferencia", "datadereferencia", "dataocorrencia", "dataapontamento",
            "dataproducao", "dataperda", "datarefugo", "datalancamento", "datadolancamento", "datadoapontamento",
            "datadaproducao", "datadaocorrencia", "datadaperda", "datadorefugo", "datahora", "diahora"],
        recurso: ["codigodamaquina", "codigomaquina", "codmaquina", "codigodorecurso", "codigorecurso", "codrecurso",
            "codigoequipamento", "codequipamento", "idmaquina", "idrecurso", "maquina", "recurso", "equipamento"],
        turno: ["turno", "turnoproducao", "turnodaproducao", "turnotrabalho", "codigoturno", "numeroturno"],
        producao: ["producaoliquida", "prodliquida", "quantidadeliquida", "qtdliquida", "qtliquida", "producaoresultante",
            "qtdproducaoliquida", "quantidadeproducaoliquida", "quantidadedeproducaoliquida", "qtdproduzidaliquida", "producaoliquidaun",
            "producaoliquidaunidades", "qtdproduzida", "quantidadeproduzida", "totalproduzido", "produzido", "producao"],
        perdas: ["qtdperda", "qtdperdas", "qtperda", "quantidadeperda", "quantidadedeperda", "quantidadedeperdas",
            "qtdrefugo", "quantidaderefugo", "quantidadederefugo", "qtdrefugada", "quantidaderefugada",
            "totalrefugo", "totalperdas", "perdaquantidade", "refugo", "perdas"],
        produto: ["codigodoproduto", "codigoproduto", "codproduto", "sku", "item", "codigoitem", "coditem"],
        descricaoProduto: ["descricaodoproduto", "descricaoproduto", "nomeproduto", "produto", "descricaoitem"],
        codigoMotivo: ["codigodomotivo", "codigomotivo", "codmotivo", "codigodemotivodeperda",
            "codigomotivoperda", "codigoperda", "codperda", "codigodorefugo", "codrefugo",
            "codigorefugo", "codigocausa", "codcausa"],
        motivo: ["motivoperda", "motivodeperda", "motivorefugo", "motivoderefugo", "motivo",
            "causadaperda", "descricaomotivo", "descricaoperda", "descricaorefugo", "motivodaperda"]
    };
    const codigosGenericos = new Set(["codigo", "cod"]);
    const indicadorRelatorio = {
        PRODUCAO: "produção por máquina e turno",
        PERDAS: "quantidade de refugo por operador"
    };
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
                    reject(new Error("O leitor de planilhas não carregou. Atualize a página e tente novamente."));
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
            const br = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})(?:\s.*)?$/.exec(texto);
            if (br) iso = [br[3], br[2].padStart(2, "0"), br[1].padStart(2, "0")].join("-");
        }
        const data = new Date(iso + "T00:00:00Z");
        return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === iso ? iso : null;
    }

    function quantidade(valor) {
        if (typeof valor === "string") {
            const texto = valor.trim().replace(/[ \u00a0\u202f]/g, "");
            if (/^\d+(?:\.\d{3})*,\d+$/.test(texto)) {
                valor = Number(texto.replace(/\./g, "").replace(",", "."));
            } else if (/^\d+(?:,\d{3})+\.\d+$/.test(texto)) {
                valor = Number(texto.replace(/,/g, ""));
            } else if (/^\d+(?:\.\d+)?$/.test(texto)) {
                valor = Number(texto);
            }
        }
        if (!Number.isFinite(valor) || valor < 0) throw new Error("Quantidade inválida.");
        return valor;
    }

    function texto(valor, rotulo, opcional = false) {
        const resultado = String(valor ?? "").trim();
        if (!resultado && !opcional) throw new Error("Informe " + rotulo + ".");
        return resultado;
    }

    function codigo(celula, rotulo, opcional = false) {
        const exibido = typeof celula?.v === "number" && /^0\d+$/.test(celula.w ?? "") ? celula.w : celula?.v;
        const valor = texto(exibido, rotulo, opcional);
        if (valor.startsWith("=")) throw new Error("Código inválido em " + rotulo + ".");
        return valor;
    }

    function linhasPreenchidas(aba, leitor) {
        const linhas = new Map();
        for (const [endereco, celula] of Object.entries(aba)) {
            if (!/^[A-Z]+[1-9]\d*$/.test(endereco) || celula.v == null || String(celula.v).trim() === "") continue;
            const {r, c} = leitor.utils.decode_cell(endereco);
            if (!linhas.has(r)) linhas.set(r, new Map());
            linhas.get(r).set(c, celula);
        }
        return [...linhas.entries()].sort(([a], [b]) => a - b);
    }

    function mapearCabecalho(celulas, tipo) {
        const nomesColunas = new Map([...celulas].map(([coluna, celula]) => [coluna, normalizar(celula.v)]));
        const localizar = aliases => {
            for (const alias of aliases) {
                for (const [coluna, nome] of nomesColunas) if (nome === alias) return coluna;
            }
            return null;
        };
        const usarCodigoAnterior = coluna => coluna !== null && codigosGenericos.has(nomesColunas.get(coluna - 1))
            ? coluna - 1 : coluna;
        const data = localizar(nomes.data);
        const recurso = localizar(nomes.recurso.slice(0, -3)) ??
            usarCodigoAnterior(localizar(nomes.recurso.slice(-3)));
        const motivo = localizar(nomes.motivo);
        const motivoCodigo = localizar(nomes.codigoMotivo);
        const quantidadeEspecifica = localizar(tipo === "PRODUCAO" ? nomes.producao : nomes.perdas);
        const indicaRefugo = motivo !== null || motivoCodigo !== null || localizar(nomes.perdas) !== null;
        const total = quantidadeEspecifica ??
            (tipo === "PRODUCAO" && indicaRefugo ? null : localizar(["quantidade", "qtd", "qt"]));
        if (recurso === null || total === null) return null;
        if (tipo === "PRODUCAO") {
            const turno = localizar(nomes.turno);
            return turno === null ? null : {data, recurso, total, turno};
        }
        const produtoDescricao = localizar(nomes.descricaoProduto);
        const codigoMotivo = motivoCodigo ??
            (motivo !== null && usarCodigoAnterior(motivo) !== motivo ? usarCodigoAnterior(motivo) : null);
        if (codigoMotivo === null) return null;
        const produto = localizar(nomes.produto) ??
            (produtoDescricao !== null && usarCodigoAnterior(produtoDescricao) !== produtoDescricao
                ? usarCodigoAnterior(produtoDescricao) : null);
        return {data, recurso, total, codigoMotivo, motivo, produto, produtoDescricao};
    }

    function datasDoPeriodo(celulas, lerData) {
        const ordenadas = [...celulas].sort(([a], [b]) => a - b);
        const padraoData = /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.\-]\d{1,2}[/.\-]\d{4})\b/g;
        const primeiro = String(ordenadas[0]?.[1].v ?? "");
        const rotulo = normalizar(primeiro.replace(padraoData, "").split(":")[0]);
        if (!["periodo", "intervalo", "datainicial", "datafinal", "datadereferencia",
            "datareferencia", "datadorelatorio", "data"].includes(rotulo)) return null;
        const datas = [];
        for (const [, {v}] of ordenadas) {
            const partes = typeof v === "number" ? [v] : String(v).match(padraoData) || [];
            for (const parte of partes) {
                const data = lerData(parte);
                if (data) datas.push(data);
            }
        }
        return datas.length ? datas : null;
    }

    function valorMesclado(aba, leitor, celulas, linha, coluna, mesclas) {
        if (coluna === null) return undefined;
        const valor = celulas.get(coluna);
        if (valor) return valor;
        const faixa = mesclas.find(({s, e}) => s.c === coluna && e.c === coluna && s.r < linha && linha <= e.r);
        return faixa ? aba[leitor.utils.encode_cell(faixa.s)] : undefined;
    }

    function linhaDeTotal(celulas, colunas) {
        const total = /^(?:total|totalgeral|subtotal|totais|totalizador)$/;
        for (const coluna of [colunas.data, colunas.recurso, colunas.total]) {
            if (total.test(normalizar(celulas.get(coluna)?.v))) return true;
        }
        return celulas.size === 1 && /^(?:pagina\d+|emitidoem|geradoem|fimdorelatorio)/.test(
            normalizar(celulas.values().next().value?.v));
    }

    function lerAba(aba, nomeAba, leitor, tipo, lerData) {
        if (!aba?.["!ref"]) return null;
        const linhas = linhasPreenchidas(aba, leitor);
        const registros = [];
        const datasVazias = [];
        const mesclas = aba["!merges"] || [];
        let colunas = null;
        let periodo = {inicio: null, fim: null};
        let datasPendentes = [];

        for (const [linha, celulas] of linhas) {
            const cabecalho = mapearCabecalho(celulas, tipo);
            if (cabecalho) {
                if (datasPendentes.length) {
                    datasPendentes.sort();
                    periodo = {inicio: datasPendentes[0], fim: datasPendentes.at(-1)};
                    datasPendentes = [];
                }
                colunas = cabecalho;
                if (periodo.inicio && periodo.inicio === periodo.fim) datasVazias.push(periodo.inicio);
                continue;
            }
            const datasDaLinha = datasDoPeriodo(celulas, lerData);
            if (datasDaLinha) {
                datasPendentes.push(...datasDaLinha);
                continue;
            }
            if (!colunas || linhaDeTotal(celulas, colunas)) continue;
            if (datasPendentes.length) {
                datasPendentes.sort();
                periodo = {inicio: datasPendentes[0], fim: datasPendentes.at(-1)};
                if (periodo.inicio === periodo.fim) datasVazias.push(periodo.inicio);
                datasPendentes = [];
            }
            const pegar = chave => valorMesclado(aba, leitor, celulas, linha, colunas[chave] ?? null, mesclas);
            const quantidadeBruta = pegar("total")?.v;
            const recursoBruto = celulas.get(colunas.recurso);
            const temCampoDeLinha = colunas.turno != null
                ? celulas.has(colunas.turno) : celulas.has(colunas.codigoMotivo);
            if (quantidadeBruta == null && !recursoBruto && !temCampoDeLinha) continue;
            if (linha >= 50000) throw new Error("A aba " + nomeAba + " ultrapassa 50.000 linhas.");
            try {
                const recurso = codigo(pegar("recurso"), "o código da máquina").toUpperCase();
                const dataBruta = pegar("data")?.v;
                const data = dataBruta == null && periodo.inicio === periodo.fim ? periodo.inicio : lerData(dataBruta);
                if (!data) throw new Error("A data do registro está ausente ou inválida. Informe a data na linha ou no período do relatório.");
                if (periodo.inicio && (data < periodo.inicio || data > periodo.fim)) {
                    throw new Error("A data está fora do período do relatório.");
                }
                const quantidadeLida = quantidade(quantidadeBruta);
                if (tipo === "PRODUCAO") {
                    registros.push({data, recurso, turno: texto(pegar("turno")?.v, "o turno"), quantidade: quantidadeLida});
                } else {
                    const codigoMotivo = codigo(pegar("codigoMotivo"), "o código do motivo");
                    registros.push({data, recurso, codigoMotivo, motivo: texto(pegar("motivo")?.v, "o motivo da perda", true) || codigoMotivo,
                        produto: codigo(pegar("produto"), "o produto", true),
                        descricaoProduto: texto(pegar("produtoDescricao")?.v, "a descrição do produto", true),
                        quantidade: quantidadeLida});
                }
            } catch (erro) {
                throw new Error("Aba " + nomeAba + ", linha " + (linha + 1) + " — " + erro.message);
            }
        }
        return colunas ? {registros, datasVazias} : null;
    }

    function analisar(leitor, bytes, tipo) {
        if (!Object.hasOwn(indicadorRelatorio, tipo)) throw new Error("Tipo de relatório inválido.");
        // Algumas exportações informam uma dimensão menor que a região preenchida.
        const arquivo = leitor.read(bytes, {type: "array", nodim: true, raw: true});
        const lerData = valor => converterData(valor, leitor, Boolean(arquivo.Workbook?.WBProps?.date1904));
        const registros = [];
        const datasVazias = new Set();
        const origemPorRegistro = new Map();
        let tabelas = 0;
        for (const nomeAba of arquivo.SheetNames) {
            const dados = lerAba(arquivo.Sheets[nomeAba], nomeAba, leitor, tipo, lerData);
            if (!dados) continue;
            tabelas++;
            for (const data of dados.datasVazias) datasVazias.add(data);
            for (const registro of dados.registros) {
                const chave = JSON.stringify(registro);
                const origem = origemPorRegistro.get(chave);
                if (origem && origem !== nomeAba) {
                    throw new Error("Há registros iguais nas abas " + origem + " e " + nomeAba + ". Envie uma única cópia dos dados.");
                }
                origemPorRegistro.set(chave, nomeAba);
                registros.push(registro);
            }
        }
        if (!tabelas) throw new Error("As colunas de " + indicadorRelatorio[tipo] + " não foram encontradas no arquivo.");
        const datas = [...new Set(registros.map(registro => registro.data))].sort();
        return {registros, datas, datasVazias: [...datasVazias].filter(data => !datas.includes(data)).sort()};
    }

    async function ler(arquivo, tipo) {
        if (!arquivo || !arquivo.size) throw new Error("Escolha um relatório com dados.");
        if (arquivo.size > 15 * 1024 * 1024) throw new Error("O arquivo deve ter até 15 MB.");
        return analisar(await carregarLeitor(), await arquivo.arrayBuffer(), tipo);
    }

    return Object.freeze({ler, analisar});
})();
