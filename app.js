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
        const inicio = pagina === "inicio";
        porId("paginaInicio").hidden = !inicio;
        porId("paginaAcesso").hidden = inicio;
        for (const botao of menu.querySelectorAll("[data-pagina]")) {
            const ativo = botao.dataset.pagina === pagina;
            botao.classList.toggle("active", ativo);
            if (ativo) {
                botao.setAttribute("aria-current", "page");
            } else {
                botao.removeAttribute("aria-current");
            }
        }
        if (moverFoco) porId(inicio ? "tituloPainel" : "tituloAcesso").focus();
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

        const perdas = setor.indicadoresPerdas?.find(indicador => indicador.categoria === "TOTAL");
        campo("perdas").textContent = Number.isFinite(perdas?.percentual)
            ? percentual.format(perdas.percentual) + " · " + formatarMedida(perdas.quantidade)
            : formatarMedida(perdas?.quantidade);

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
        resultados.hidden = false;
        mostrarEstado();
    }

    function limparResultados() {
        resultados.hidden = true;
        setores.replaceChildren();
        periodos.replaceChildren();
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
            const relatorio = await API.requisitar("relatorio", {dataReuniao: data}, sessaoPainel.token);
            if (id === consultaAtual) mostrarRelatorio(relatorio);
        } catch (erro) {
            if (id !== consultaAtual) return;
            if (erro.codigo === "SESSAO_INVALIDA") {
                const aoExpirar = sessaoPainel.aoExpirar;
                AUTH.limparSessao();
                encerrar();
                aoExpirar();
                return;
            }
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
        sessaoPainel = {token: sessao.token, aoExpirar};
        porId("usuarioNome").textContent = usuario.nome || "—";
        porId("usuarioMatricula").textContent = usuario.matricula || "—";
        porId("usuarioPerfil").textContent = usuario.perfil || "—";
        porId("usuarioSetor").textContent = usuario.setor || "";
        porId("linhaSetorUsuario").hidden = !usuario.setor;
        porId("versaoSistema").textContent = CONFIG.APP_VERSION;
        porId("identificacaoUsuario").textContent = [usuario.nome, usuario.perfil].filter(Boolean).join(" · ");
        navegar("inicio", true);
        dataConsulta.value = dataSaoPaulo();
        carregarRelatorio();
    }

    function encerrar() {
        sessaoPainel = null;
        consultaAtual++;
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

    formulario.addEventListener("submit", evento => {
        evento.preventDefault();
        carregarRelatorio();
    });

    return Object.freeze({abrir, encerrar});
})();
