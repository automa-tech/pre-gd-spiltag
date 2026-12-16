const RESULTADO = (() => {
    "use strict";

    const inteiro = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 0});
    const porcentagem = new Intl.NumberFormat("pt-BR", {
        style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1
    });
    const ordem = ["TESTE", "SETUP", "FINAL_LOTE", "DESCARTE_FINAL", "TOTAL", "PROCESSO"];
    const rotulos = {
        TESTE: "Perdas de teste", SETUP: "Perdas de setup (TRF/TRC)",
        FINAL_LOTE: "Final de lote", DESCARTE_FINAL: "Descarte final de produção",
        TOTAL: "Perdas totais", PROCESSO: "Perdas de processo"
    };
    const n = valor => Number.isFinite(valor) ? inteiro.format(valor) : "—";
    const taxa = valor => Number.isFinite(valor) ? porcentagem.format(valor) : "—";
    const medida = item => n(item?.valor) + (Number.isFinite(item?.valor) && !item.completo ? " (parcial)" : "");
    const acima = item => Number.isFinite(item?.percentual) && Number.isFinite(item?.meta) && item.percentual > item.meta;
    const data = iso => iso ? iso.slice(0, 10).split("-").reverse().join("/") : "—";
    function el(tag, texto, classe) {
        const item = document.createElement(tag);
        if (texto != null) item.textContent = texto;
        if (classe) item.className = classe;
        return item;
    }

    function tabela(colunas, linhas, total, grupos = []) {
        const caixa = el("div", null, "table-container resultado-rolagem");
        caixa.tabIndex = 0;
        caixa.setAttribute("aria-label", "Tabela de resultados");
        const agrupada = grupos.length > 0;
        const grade = el("table", null, agrupada ? "resultado-tabela resultado-detalhes" : "resultado-tabela");
        if (colunas.some(([, tipo]) => tipo === "resultado-ocorrencia")) grade.classList.add("resultado-diario");
        const cabecalho = grade.createTHead();
        const cab = cabecalho.insertRow();
        const sub = agrupada ? cabecalho.insertRow() : null;
        const inserirTitulo = (linha, titulo, classe, coluna, completa) => {
            const th = el("th", titulo, classe);
            th.scope = "col";
            th.dataset.coluna = coluna;
            if (completa) th.dataset.rotuloOrdem = completa;
            linha.append(th);
            return th;
        };
        colunas.forEach(([titulo, tipo], i) => {
            const th = inserirTitulo(cab, titulo, tipo, i);
            if (agrupada) th.rowSpan = 2;
        });
        grupos.forEach(({rotulo, nome}, i) => {
            const grupo = el("th", rotulo, "resultado-grupo");
            grupo.scope = "colgroup";
            grupo.colSpan = 2;
            grupo.title = nome;
            cab.append(grupo);
            const coluna = colunas.length + i * 2;
            inserirTitulo(sub, "Qtd.", "resultado-numero resultado-inicio-grupo", coluna, nome + " · Quantidade");
            inserirTitulo(sub, "%", "resultado-numero", coluna + 1, nome + " · Percentual");
        });
        const classes = colunas.map(([, tipo]) => tipo);
        if (agrupada) {
            const criarColunas = tipos => {
                const grupo = el("colgroup");
                grupo.append(...tipos.map(tipo => el("col", null, tipo)));
                grade.insertBefore(grupo, cabecalho);
            };
            criarColunas(classes);
            grupos.forEach(() => criarColunas(["resultado-perda-qtd", "resultado-perda-taxa"]));
            grupos.forEach(() => classes.push("resultado-numero resultado-inicio-grupo", "resultado-numero"));
        }
        const corpo = grade.createTBody();
        const inserir = (secao, valores) => {
            const linha = secao.insertRow();
            valores.forEach((item, i) => {
                const celula = el(i === 0 ? "th" : "td", item?.texto ?? item ?? "", classes[i]);
                if (item?.parcial) celula.append(el("small", "Parcial", "resultado-parcial"));
                if (!i) celula.scope = "row";
                if (item?.vermelho) celula.classList.add("resultado-alerta");
                if (item?.chave !== undefined) celula.dataset.ordem = JSON.stringify(item.chave);
                if (item?.dica) celula.title = item.dica;
                linha.append(celula);
            });
        };
        for (const linha of linhas) inserir(corpo, linha);
        if (!linhas.length) {
            const celula = corpo.insertRow().insertCell();
            celula.colSpan = classes.length;
            celula.textContent = "Nenhum registro disponível.";
        }
        if (total) inserir(grade.createTFoot(), total);
        caixa.append(grade);
        TABELAS.ligar(grade);
        return caixa;
    }

    function setor(setor, diario) {
        const bloco = el("section", null, "resultado-setor");
        const indicadores = ordem.map(categoria => setor.indicadoresPerdas.find(i => i.categoria === categoria)).filter(Boolean);
        const total = indicadores.find(i => i.categoria === "TOTAL");
        const processo = indicadores.find(i => i.categoria === "PROCESSO");
        const resumo = el("dl", null, "resultado-indicadores");
        function indicador(rotulo, valor, alerta = false, nota = "") {
            const card = el("div", null, "resultado-indicador");
            card.append(el("dt", rotulo), el("dd", valor, alerta ? "resultado-alerta" : ""));
            if (nota) card.append(el("dd", nota, "resultado-meta"));
            resumo.append(card);
        }
        const meta = item => item?.metaVariaNoPeriodo ? "Meta varia no período"
            : Number.isFinite(item?.meta) ? "Meta " + taxa(item.meta) : "";
        indicador("Planejado", medida(setor.planejado));
        indicador("Produzido", medida(setor.producao));
        if (diario) indicador("Atraso", medida(setor.atraso), setor.atraso?.valor < 0);
        indicador("Perdas totais", medida(total?.quantidade));
        indicador("% Perdas totais", taxa(total?.percentual), acima(total), meta(total));
        indicador("% Perdas de processo", taxa(processo?.percentual), acima(processo), meta(processo));
        bloco.append(resumo);

        const card = el("section", null, "card resultado-grade");
        card.append(el("h3", "Detalhamento por recurso"));
        const colunas = [["Recurso", "resultado-recurso"], ["Planejado", "resultado-numero"],
            ["Produzido", "resultado-numero"]];
        if (diario) colunas.push(["Atraso", "resultado-numero"], ["Ocorrência", "resultado-ocorrencia"]);
        const categorias = {TESTE:"Teste", SETUP:"Setup (TRF/TRC)", FINAL_LOTE:"Final de lote",
            DESCARTE_FINAL:"Descarte final", TOTAL:"Total", PROCESSO:"Processo"};
        const grupos = indicadores.map(item => ({
            rotulo: categorias[item.categoria] || item.rotulo, nome: rotulos[item.categoria] || item.rotulo
        }));
        const celulaMedida = item => ({
            texto: n(item?.valor), chave: item?.valor, parcial: Number.isFinite(item?.valor) && !item.completo
        });
        const montar = (item, total) => {
            const linha = [total ? "Total" : {texto: item.recurso, dica: item.descricao},
                celulaMedida(item.planejado), celulaMedida(item.producao)];
            if (diario) linha.push({...celulaMedida(item.atraso), vermelho: item.atraso?.valor < 0},
                item.justificativa || (!total && item.atraso?.valor < 0 ? "Pendente" : "—"));
            for (const indicador of indicadores) {
                const perda = item.indicadoresPerdas?.find(i => i.categoria === indicador.categoria);
                linha.push(celulaMedida(perda?.quantidade ?? item.perdasPorCategoria?.[indicador.categoria] ??
                    (indicador.categoria === "TOTAL" ? item.perdas : null)),
                {texto: taxa(perda?.percentual), chave: perda?.percentual, vermelho: acima(perda), dica: meta(indicador)});
            }
            return linha;
        };
        card.append(tabela(colunas, setor.recursos.map(item => montar(item, false)), montar(setor, true), grupos));
        const pendentes = [...new Set(setor.recursos.flatMap(item => item.codigosDePerdaPendentes || []))];
        if (pendentes.length) card.append(el("p", "Motivos de perda sem classificação — " + pendentes.join(", "), "text-warning"));
        bloco.append(card);
        return bloco;
    }

    function ops(dados) {
        const card = el("section", null, "card resultado-grade");
        card.append(el("h3", "OPs em atraso de sexta-feira"),
            el("p", "Previstas " + n(dados.totalPrevistas) + " · Em atraso " + n(dados.quantidade) +
                " · Percentual " + taxa(dados.percentual) + " · Meta " + taxa(dados.meta),
                dados.percentual > dados.meta && dados.meta != null ? "resultado-alerta" : ""));
        const colunas = ["OP", "Produto", "Recurso", "Previsão", "Entrega", "Fim real", "Gatilho"].map(nome => [nome, ""]);
        card.append(tabela(colunas, (dados.detalhes || []).map(op => [
            op.NUMERO_OP, op.CODIGO_PRODUTO + " · " + op.DESCRICAO_PRODUTO, op.CODIGO_RECURSO,
            data(op.DATA_PREVISAO), data(op.DATA_ENTREGA), data(op.DATA_REAL_FIM), op.GATILHO || "Pendente"
        ])));
        return card;
    }

    return Object.freeze({setor, ops, data});
})();
