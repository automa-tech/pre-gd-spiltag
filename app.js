const PAINEL = (() => {
    "use strict";

    const porId = id => document.getElementById(id);
    const menu = porId("menuPrincipal");
    const paginaInicio = porId("paginaInicio");
    const expandir = porId("expandirPainel");
    const formulario = porId("formConsultaPainel");
    const dataConsulta = porId("dataConsultaPainel");
    const consultar = porId("btnConsultaPainel");
    const mensagem = porId("mensagemSistema");
    const resultados = porId("resultadosPainel");
    const periodos = porId("periodosPainel");
    const setores = porId("setoresPainel");
    const setorPainel = porId("setorPainel");
    let setorSelecionado = "";
    let periodoSelecionado = "DIARIO";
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

    function mostrarEstado(texto = "", tipo = "info") {
        mensagem.textContent = texto;
        mensagem.className = "message message-" + tipo;
        mensagem.hidden = !texto;
    }

    expandir.hidden = !paginaInicio.requestFullscreen;
    expandir.addEventListener("click", async () => {
        if (!paginaInicio.requestFullscreen) return;
        try {
            if (document.fullscreenElement === paginaInicio) await document.exitFullscreen();
            else await paginaInicio.requestFullscreen();
        } catch {
            mostrarEstado("A tela cheia está indisponível neste navegador.", "warning");
        }
    });
    document.addEventListener("fullscreenchange", () => {
        const ativo = document.fullscreenElement === paginaInicio;
        expandir.textContent = ativo ? "Sair da tela cheia" : "Tela cheia";
        expandir.setAttribute("aria-pressed", String(ativo));
    });

    const alternarMenu = porId("alternarMenu");
    const barraLateral = porId("barraLateral");

    function exibirMenu(expandido) {
        barraLateral.hidden = !expandido;
        alternarMenu.setAttribute("aria-expanded", String(expandido));
        alternarMenu.setAttribute("aria-label", expandido ? "Recolher menu" : "Expandir menu");
        alternarMenu.title = alternarMenu.getAttribute("aria-label");
    }

    alternarMenu.addEventListener("click", () => exibirMenu(barraLateral.hidden));

    function navegar(pagina, moverFoco = false) {
        const mudou = paginaAtual !== pagina;
        paginaAtual = pagina;
        paginaInicio.hidden = pagina !== "inicio";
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

    function mostrarPeriodo() {
        const dados = relatorioAtual.periodos;
        const periodo = dados.find(item => item.tipo === periodoSelecionado) || dados[0];
        periodoSelecionado = periodo.tipo;
        const diario = periodo.tipo === "DIARIO";
        const setor = periodo.setores.find(item => item.codigo === setorSelecionado) || periodo.setores[0];
        setorSelecionado = setor?.codigo || "";
        setorPainel.replaceChildren(...periodo.setores.map(item => new Option(item.nome, item.codigo)));
        setorPainel.value = setorSelecionado;
        porId("filtroSetorPainel").hidden = periodo.setores.length < 2;
        for (const botao of periodos.children) {
            botao.setAttribute("aria-pressed", String(botao.dataset.tipo === periodoSelecionado));
        }
        const titulo = diario ? "Resultado diário" : "Resultado semanal";
        porId("tituloPeriodo").textContent = setor ? setor.nome + " · " + titulo : titulo;
        porId("datasPeriodo").textContent = periodo.inicio === periodo.fim
            ? RESULTADO.data(periodo.inicio)
            : RESULTADO.data(periodo.inicio) + " a " + RESULTADO.data(periodo.fim);
        porId("estadoPeriodo").hidden = !periodo.encerrado;
        if (!setor) {
            setores.textContent = "Nenhum setor disponível para este período.";
            return;
        }
        setores.replaceChildren(RESULTADO.setor(setor, diario));
        if (setor.opsEmAtraso) setores.append(RESULTADO.ops(setor.opsEmAtraso));
    }

    function mostrarRelatorio(relatorio) {
        const dados = relatorio?.periodos;
        if (!Array.isArray(dados) || !dados.length) {
            mostrarEstado("Nenhum período disponível para esta reunião.");
            return;
        }
        relatorioAtual = relatorio;
        periodos.hidden = dados.length < 2;
        periodos.replaceChildren();
        if (!periodos.hidden) {
            for (const periodo of dados) {
                const botao = document.createElement("button");
                botao.type = "button";
                botao.className = "btn btn-secondary";
                botao.dataset.tipo = periodo.tipo;
                botao.textContent = periodo.tipo === "DIARIO" ? "Diário" : "Semanal";
                botao.addEventListener("click", () => {
                    periodoSelecionado = periodo.tipo;
                    mostrarPeriodo();
                });
                periodos.append(botao);
            }
        }
        mostrarPeriodo();
        botaoApresentar.hidden = !sessaoPainel.podeApresentar;
        resultados.hidden = false;
        mostrarEstado();
    }

    setorPainel.addEventListener("change", () => {
        setorSelecionado = setorPainel.value;
        mostrarPeriodo();
    });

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
        exibirMenu(true);
        if (document.fullscreenElement === paginaInicio) document.exitFullscreen().catch(() => {});
        setorSelecionado = "";
        periodoSelecionado = "DIARIO";
        setorPainel.replaceChildren();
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
        if (relatorioAtual && sessaoPainel?.podeApresentar) APRESENTACAO.abrir(relatorioAtual, setorSelecionado, periodoSelecionado);
    });

    formulario.addEventListener("submit", evento => {
        evento.preventDefault();
        carregarRelatorio();
    });

    return Object.freeze({abrir, encerrar});
})();
