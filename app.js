const PAINEL = (() => {
    "use strict";

    const porId = id => document.getElementById(id);
    const menu = porId("menuPrincipal");
    const formulario = porId("formConsultaPainel");
    const dataConsulta = porId("dataConsultaPainel");
    const consultar = porId("btnConsultaPainel");
    const mensagem = porId("mensagemSistema");
    const resultados = porId("resultadosPainel");
    const periodos = porId("periodosPainel");
    const setores = porId("setoresPainel");
    const modeloSetor = porId("modeloSetorPainel");
    const numero = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 2});
    const percentual = new Intl.NumberFormat("pt-BR", {
        style: "percent", maximumFractionDigits: 2
    });
    const dataBrasileira = new Intl.DateTimeFormat("pt-BR", {
        timeZone: "UTC", dateStyle: "short"
    });
    let sessaoPainel = null;
    let consultaAtual = 0;
    let relatorioAtual = null;
    let pendenteAtualizacao = false;
    let paginaAtual = "";
    const botaoApresentar = porId("abrirApresentacao");

    function dataSaoPaulo() {
        const partes = new Intl.DateTimeFormat("pt-BR", {
            timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit"
        }).formatToParts();
        const obter = tipo => partes.find(parte => parte.type === tipo).value;
        const data = new Date(obter("year") + "-" + obter("month") + "-" + obter("day") + "T00:00:00Z");
        const dia = data.getUTCDay();
        if (dia === 0 || dia === 6) {
            data.setUTCDate(data.getUTCDate() - (dia === 0 ? 2 : 1));
        }
        return data.toISOString().slice(0, 10);
    }

    function dataFormatada(iso) {
        return dataBrasileira.format(new Date(iso + "T00:00:00Z"));
    }

    function formatarNumero(valor) {
        return Number.isFinite(valor) ? numero.format(valor) : "Sem dados";
    }

    function formatarMedida(medida) {
        const valor = formatarNumero(medida?.valor);
        return Number.isFinite(medida?.valor) && !medida.completo ? valor + " (parcial)" : valor;
    }

    function mostrarEstado(texto = "", tipo = "info") {
        mensagem.textContent = texto;
        mensagem.className = "message message-" + tipo;
        mensagem.hidden = !texto;
    }

    function navegar(pagina, moverFoco = false) {
        const mudou = paginaAtual !== pagina;
        paginaAtual = pagina;
        porId("paginaInicio").hidden = pagina !== "inicio";
        porId("paginaAcesso").hidden = pagina !== "acesso";
        porId("paginaOperacao").hidden = pagina === "inicio" || pagina === "acesso";
        if (pagina === "inicio" || pagina === "acesso") {
            if (mudou) OPERACOES.fecharPagina();
            if (pagina === "inicio" && pendenteAtualizacao) {
                pendenteAtualizacao = false;
                carregarRelatorio();
            }
        } else if (mudou) {
            OPERACOES.abrir(pagina);
        }
        for (const botao of menu.querySelectorAll("[data-pagina]")) {
            const ativo = botao.dataset.pagina === pagina;
            botao.classList.toggle("active", ativo);
            if (ativo) {
                botao.setAttribute("aria-current", "page");
            } else {
                botao.removeAttribute("aria-current");
            }
        }
        if (moverFoco) {
            const titulos = {inicio:"tituloPainel",acesso:"tituloAcesso"};
            porId(titulos[pagina] || "tituloOperacao").focus();
        }
    }

    function montarRecursos(cartao, recursos, diario) {
        const tabela = cartao.querySelector("[data-dado='tabela']");
        tabela.hidden = !recursos.length;
        cartao.querySelector("[data-dado='semRecursos']").hidden = Boolean(recursos.length);
        tabela.querySelector("caption").textContent = "Detalhes de " + cartao.querySelector("h3").textContent;
        if (!diario) {
            for (const celula of tabela.querySelectorAll("[data-coluna='diaria']")) celula.hidden = true;
        }

        const corpo = tabela.querySelector("tbody");
        for (const recurso of recursos) {
            const linha = corpo.insertRow();
            const nome = document.createElement("th");
            nome.scope = "row";
            nome.textContent = recurso.descricao && recurso.descricao !== recurso.recurso
                ? recurso.recurso + " · " + recurso.descricao : recurso.recurso;
            linha.append(nome);

            const medidas = [recurso.planejado, recurso.producao, recurso.perdas];
            if (diario) medidas.push(recurso.atraso);
            for (const medida of medidas) linha.insertCell().textContent = formatarMedida(medida);
            if (diario) {
                const justificativa = linha.insertCell();
                justificativa.className = "painel-justificativa";
                justificativa.textContent = recurso.justificativa
                    || (recurso.atraso?.valor < 0 ? "Pendente" : "—");
            }
        }
    }

    function montarSetor(setor, diario) {
        const cartao = modeloSetor.content.firstElementChild.cloneNode(true);
        const campo = nome => cartao.querySelector('[data-dado="' + nome + '"]');
        campo("nome").textContent = setor.nome || setor.codigo;
        const escala = Math.max(0, setor.planejado?.valor || 0, setor.producao?.valor || 0);

        for (const chave of ["planejado", "producao"]) {
            const medida = setor[chave];
            const disponivel = Number.isFinite(medida?.valor);
            campo(chave).textContent = formatarNumero(medida?.valor);
            cartao.querySelector('[data-parcial="' + chave + '"]').hidden = !disponivel || medida.completo;
            const barra = cartao.querySelector('[data-barra="' + chave + '"]');
            barra.style.width = disponivel && escala > 0 ? Math.max(0, medida.valor / escala * 100) + "%" : "0%";
        }

        const indicadoresPerdas = setor.indicadoresPerdas || [];
        const textoPerda = indicador => Number.isFinite(indicador?.percentual)
            ? percentual.format(indicador.percentual) + " · " + formatarMedida(indicador.quantidade)
            : formatarMedida(indicador?.quantidade);
        campo("perdas").textContent = textoPerda(indicadoresPerdas.find(indicador => indicador.categoria === "TOTAL"));

        const categorias = indicadoresPerdas.filter(indicador => indicador.categoria !== "TOTAL");
        if (categorias.length) {
            const bloco = document.createElement("details");
            const tituloCategorias = document.createElement("summary");
            tituloCategorias.textContent = "Perdas por categoria";
            const lista = document.createElement("dl");
            lista.className = "painel-medidas-secundarias";
            for (const indicador of categorias) {
                const linha = document.createElement("div");
                const titulo = document.createElement("dt");
                const medida = document.createElement("dd");
                titulo.textContent = indicador.rotulo || indicador.categoria;
                medida.textContent = textoPerda(indicador);
                linha.append(titulo, medida);
                lista.append(linha);
            }
            bloco.append(tituloCategorias, lista);
            const pendentes = [...new Set((setor.recursos || []).flatMap(recurso => recurso.codigosDePerdaPendentes || []))];
            if (pendentes.length) {
                const aviso = document.createElement("p");
                aviso.className = "text-warning";
                aviso.textContent = "Motivos de perda sem classificação — " + pendentes.join(", ");
                bloco.append(aviso);
            }
            cartao.querySelector("details").before(bloco);
        }

        cartao.querySelector("[data-linha='atraso']").hidden = !diario;
        campo("atraso").textContent = formatarMedida(setor.atraso);
        if (setor.atraso?.valor < 0) campo("atraso").classList.add("text-danger");

        const ops = setor.opsEmAtraso;
        cartao.querySelector("[data-linha='ops']").hidden = !diario || !ops;
        if (ops) {
            campo("ops").textContent = Number.isFinite(ops.percentual)
                ? formatarNumero(ops.quantidade) + " · " + percentual.format(ops.percentual)
                : formatarNumero(ops.quantidade);
        }

        montarRecursos(cartao, setor.recursos || [], diario);
        return cartao;
    }

    function mostrarPeriodo(periodo) {
        const diario = periodo.tipo === "DIARIO";
        porId("tituloPeriodo").textContent = diario ? "Resultado diário" : "Resultado semanal";
        porId("datasPeriodo").textContent = periodo.inicio === periodo.fim
            ? dataFormatada(periodo.inicio)
            : dataFormatada(periodo.inicio) + " a " + dataFormatada(periodo.fim);
        porId("estadoPeriodo").hidden = !periodo.encerrado;
        setores.replaceChildren(...periodo.setores.map(setor => montarSetor(setor, diario)));
        if (!periodo.setores.length) {
            const aviso = document.createElement("p");
            aviso.className = "painel-vazio";
            aviso.textContent = "Nenhum setor disponível para este período.";
            setores.append(aviso);
        }
    }

    function mostrarRelatorio(relatorio) {
        const dados = relatorio?.periodos;
        if (!Array.isArray(dados) || !dados.length) {
            mostrarEstado("Nenhum período disponível para esta reunião.");
            return;
        }

        periodos.hidden = dados.length < 2;
        periodos.replaceChildren();
        if (!periodos.hidden) {
            for (const [indice, periodo] of dados.entries()) {
                const botao = document.createElement("button");
                botao.type = "button";
                botao.className = "btn btn-secondary";
                botao.textContent = periodo.tipo === "DIARIO" ? "Diário" : "Semanal";
                botao.setAttribute("aria-pressed", String(indice === 0));
                botao.addEventListener("click", () => {
                    for (const opcao of periodos.children) {
                        opcao.setAttribute("aria-pressed", String(opcao === botao));
                    }
                    mostrarPeriodo(periodo);
                });
                periodos.append(botao);
            }
        }
        mostrarPeriodo(dados[0]);
        relatorioAtual = relatorio;
        botaoApresentar.hidden = !sessaoPainel.podeApresentar;
        resultados.hidden = false;
        mostrarEstado();
    }

    function limparResultados() {
        relatorioAtual = null;
        botaoApresentar.hidden = true;
        resultados.hidden = true;
        setores.replaceChildren();
        periodos.replaceChildren();
    }

    async function requisitarSessao(acao,dados) {
        const atual = sessaoPainel;
        if (!atual) throw new DOMException("Sessão encerrada.","AbortError");
        try {
            const resposta = await API.requisitar(acao,dados,atual.token);
            if (atual !== sessaoPainel) throw new DOMException("Sessão encerrada.","AbortError");
            return resposta;
        } catch (erro) {
            if (atual !== sessaoPainel) throw new DOMException("Sessão encerrada.","AbortError");
            if (erro.codigo === "SESSAO_INVALIDA") {
                AUTH.limparSessao();
                encerrar();
                atual.aoExpirar();
                throw new DOMException("Sessão expirada.","AbortError");
            }
            throw erro;
        }
    }

    async function carregarRelatorio() {
        if (!sessaoPainel) return;
        const data = dataConsulta.value;
        const id = ++consultaAtual;
        const dia = new Date(data + "T00:00:00Z").getUTCDay();

        limparResultados();
        if (!Number.isInteger(dia) || dia === 0 || dia === 6) {
            mostrarEstado("Selecione uma data de reunião entre segunda e sexta-feira.", "warning");
            formulario.removeAttribute("aria-busy");
            consultar.textContent = "Consultar";
            consultar.disabled = false;
            return;
        }

        formulario.setAttribute("aria-busy", "true");
        consultar.disabled = true;
        consultar.textContent = "Consultando…";
        mostrarEstado("Carregando os resultados da reunião…");
        try {
            const relatorio = await requisitarSessao("relatorio", {dataReuniao: data});
            if (id === consultaAtual) mostrarRelatorio(relatorio);
        } catch (erro) {
            if (id !== consultaAtual || erro.name === "AbortError") return;
            mostrarEstado(erro.message || "Não foi possível consultar a reunião.", "error");
        } finally {
            if (id === consultaAtual) {
                formulario.removeAttribute("aria-busy");
                consultar.disabled = false;
                consultar.textContent = "Consultar";
            }
        }
    }

    function abrir(sessao, aoExpirar) {
        const usuario = sessao.usuario;
        sessaoPainel = {token: sessao.token, aoExpirar,
            podeApresentar: usuario.perfil === "MACRO" || sessao.modo === "APRESENTACAO"};
        const habilitadas = OPERACOES.preparar({
            sessao, requisitar:requisitarSessao,
            dataReuniao:()=> relatorioAtual?.dataReuniao || dataConsulta.value,
            atualizarPainel:()=>{ pendenteAtualizacao = true; }
        });
        const acesso = menu.querySelector('[data-pagina="acesso"]');
        acesso.hidden = sessao.modo === "APRESENTACAO";
        for (const [chave, nome] of habilitadas) {
            const botao = document.createElement("button");
            botao.type = "button";
            botao.className = "nav-item nav-operacao";
            botao.dataset.pagina = chave;
            botao.textContent = nome;
            menu.insertBefore(botao, acesso);
        }
        porId("usuarioNome").textContent = usuario.nome || "—";
        porId("usuarioMatricula").textContent = usuario.matricula || "—";
        porId("usuarioPerfil").textContent = OPERACOES.nomePerfil(usuario.perfil) || "—";
        porId("usuarioSetor").textContent = OPERACOES.nomePerfil(usuario.setor) || "";
        porId("linhaSetorUsuario").hidden = !usuario.setor;
        porId("versaoSistema").textContent = CONFIG.APP_VERSION;
        porId("identificacaoUsuario").textContent = [usuario.nome, sessao.modo === "APRESENTACAO" ? "Apresentação" : OPERACOES.nomePerfil(usuario.perfil)].filter(Boolean).join(" · ");
        navegar("inicio", true);
        dataConsulta.value = dataSaoPaulo();
        carregarRelatorio();
    }

    function encerrar() {
        sessaoPainel = null;
        consultaAtual++;
        paginaAtual = "";
        pendenteAtualizacao = false;
        OPERACOES.encerrar();
        APRESENTACAO.fechar();
        for (const botao of menu.querySelectorAll(".nav-operacao")) botao.remove();
        limparResultados();
        mostrarEstado();
        formulario.reset();
        formulario.removeAttribute("aria-busy");
        consultar.disabled = false;
        consultar.textContent = "Consultar";
        for (const id of ["usuarioNome", "usuarioMatricula", "usuarioPerfil",
            "usuarioSetor", "versaoSistema", "identificacaoUsuario"]) {
            porId(id).textContent = "";
        }
        porId("linhaSetorUsuario").hidden = true;
    }

    menu.addEventListener("click", evento => {
        const botao = evento.target.closest("[data-pagina]");
        if (botao) navegar(botao.dataset.pagina, true);
    });

    botaoApresentar.addEventListener("click", () => {
        if (relatorioAtual && sessaoPainel?.podeApresentar) APRESENTACAO.abrir(relatorioAtual);
    });

    formulario.addEventListener("submit", evento => {
        evento.preventDefault();
        carregarRelatorio();
    });

    return Object.freeze({abrir, encerrar});
})();
