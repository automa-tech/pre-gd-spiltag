const APRESENTACAO = (() => {
    "use strict";

    const porId = id => document.getElementById(id);
    const dialogo = porId("apresentacao");
    const anterior = porId("slideAnterior");
    const seguinte = porId("slideSeguinte");
    const conteudo = porId("conteudoSlide");
    const numeros = new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2});
    const percentuais = new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:2});
    const valor = v => Number.isFinite(v) ? numeros.format(v) : "Pendente";
    const taxa = v => Number.isFinite(v) ? percentuais.format(v) : "Pendente";
    const medida = v => valor(v?.valor) + (Number.isFinite(v?.valor) && !v.completo ? " (parcial)" : "");
    const data = iso => iso ? String(iso).slice(0,10).split("-").reverse().join("/") : "—";
    let slides = [];
    let indice = 0;

    function tabela(cabecalho, linhas) {
        const caixa = document.createElement("div");
        caixa.className = "table-container";
        caixa.tabIndex = 0;
        caixa.setAttribute("aria-label","Tabela deste slide");
        const tabela = document.createElement("table");
        const tr = tabela.createTHead().insertRow();
        for (const nome of cabecalho) {
            const th = document.createElement("th");
            th.scope = "col";
            th.textContent = nome;
            tr.append(th);
        }
        const corpo = tabela.createTBody();
        for (const valores of linhas) {
            const linha = corpo.insertRow();
            for (const texto of valores) linha.insertCell().textContent = texto;
        }
        caixa.append(tabela);
        return caixa;
    }

    function compilar(relatorio) {
        const resultado = [];
        for (const periodo of relatorio.periodos) {
            const diario = periodo.tipo === "DIARIO";
            const referencia = (diario ? "Diário · " : "Semanal · ") + data(periodo.inicio) +
                (periodo.inicio === periodo.fim ? "" : " a " + data(periodo.fim));
            for (const setor of periodo.setores) {
                const adicionar = (bloco, resumo, colunas = [], linhas = []) => {
                    const total = Math.max(1,Math.ceil(linhas.length / 8));
                    for (let i=0; i<total; i++) {
                        resultado.push({titulo: setor.nome + " · " + bloco + (total > 1 ? " (" + (i+1) + "/" + total + ")" : ""),
                            referencia,resumo,colunas,linhas:linhas.slice(i*8,(i+1)*8)});
                    }
                };
                const colunas = ["Recurso","Planejado","Produzido"];
                if (diario) colunas.push("Atraso","Justificativa");
                const recursos = setor.recursos.map(r => {
                    const linha = [r.recurso + " · " + r.descricao,medida(r.planejado),medida(r.producao)];
                    if (diario) linha.push(medida(r.atraso),r.justificativa || (r.atraso?.valor < 0 ? "Pendente" : "—"));
                    return linha;
                });
                adicionar("Produção",[
                    "Planejado: " + medida(setor.planejado),
                    "Produzido: " + medida(setor.producao),
                    ...(diario ? ["Atraso: " + medida(setor.atraso)] : [])
                ],colunas,recursos);
                const pendentes = [...new Set(setor.recursos.flatMap(r => r.codigosDePerdaPendentes || []))];
                const avisos = pendentes.length ? ["Motivos de perda sem classificação — " + pendentes.join(", ")] : [];
                adicionar("Perdas",avisos,["Categoria","Quantidade","Percentual","Meta"],setor.indicadoresPerdas.map(i=>[
                    i.rotulo || i.categoria,medida(i.quantidade),taxa(i.percentual),
                    i.metaVariaNoPeriodo ? "Varia no período" : taxa(i.meta)
                ]));
                if (setor.opsEmAtraso) {
                    const ops = setor.opsEmAtraso;
                    adicionar("OPs em atraso",["Previstas: " + valor(ops.totalPrevistas),
                        "Em atraso: " + valor(ops.quantidade),"Percentual: " + taxa(ops.percentual),
                        "Meta: " + taxa(ops.meta)],
                    ["OP","Produto","Recurso","Previsão","Entrega","Fim real","Gatilho"],
                    (ops.detalhes || []).map(op=>[op.NUMERO_OP,op.CODIGO_PRODUTO + " · " + op.DESCRICAO_PRODUTO,
                        op.CODIGO_RECURSO,data(op.DATA_PREVISAO),data(op.DATA_ENTREGA),data(op.DATA_REAL_FIM),op.GATILHO || "Pendente"]));
                }
            }
        }
        return resultado.length ? resultado : [{titulo:"Sem resultados para esta reunião",
            referencia:data(relatorio.dataReuniao),resumo:[],linhas:[]}];
    }

    function exibir(posicao) {
        indice = Math.min(slides.length - 1, Math.max(0,posicao));
        const slide = slides[indice];
        porId("tituloSlide").textContent = slide.titulo;
        porId("referenciaSlide").textContent = slide.referencia;
        porId("numeroSlide").textContent = (indice + 1) + " / " + slides.length;
        const resumo = document.createElement("div");
        resumo.className = "apresentacao-resumo";
        for (const item of slide.resumo) {
            const texto = document.createElement("p");
            texto.textContent = item;
            resumo.append(texto);
        }
        conteudo.replaceChildren();
        if (resumo.childElementCount) conteudo.append(resumo);
        if (slide.linhas.length) conteudo.append(tabela(slide.colunas,slide.linhas));
        anterior.disabled = indice === 0;
        seguinte.disabled = indice === slides.length - 1;
        porId("slideAtual").scrollTop = 0;
    }

    function abrir(relatorio) {
        slides = compilar(relatorio);
        if (!dialogo.open) dialogo.showModal();
        exibir(0);
        if (dialogo.requestFullscreen) dialogo.requestFullscreen().catch(()=>{});
    }

    function fechar() {
        if (dialogo.open) dialogo.close();
        slides = [];
        conteudo.replaceChildren();
    }

    dialogo.addEventListener("close",()=>{
        if (document.fullscreenElement === dialogo) document.exitFullscreen().catch(()=>{});
        slides = [];
        conteudo.replaceChildren();
    });
    anterior.addEventListener("click",()=>exibir(indice-1));
    seguinte.addEventListener("click",()=>exibir(indice+1));
    porId("fecharApresentacao").addEventListener("click",fechar);
    dialogo.addEventListener("keydown",evento=>{
        const posicoes = {ArrowLeft:indice-1,ArrowRight:indice+1,Home:0,End:slides.length-1};
        if (Object.hasOwn(posicoes,evento.key)) {
            evento.preventDefault();
            exibir(posicoes[evento.key]);
        }
    });

    return Object.freeze({abrir,fechar});
})();
