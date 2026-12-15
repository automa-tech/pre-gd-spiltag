const OPERACOES = (() => {
    "use strict";

    const perfis = {
        MACRO: "MACRO", PPCP: "PPCP", INJECAO_E_SOPRO: "Injeção e Sopro",
        INJECAO: "Injeção", DECORACAO: "Decoração", APRESENTACAO: "Apresentação"
    };
    const perfisSetoriais = ["INJECAO_E_SOPRO", "INJECAO", "DECORACAO"];
    const paginas = [
        ["usuarios", "Usuários", ["MACRO"]],
        ["cadastros", "Cadastros", ["MACRO"]],
        ["importacoes", "Importações MES", ["MACRO", ...perfisSetoriais]],
        ["planejamento", "Planejamento PPCP", ["MACRO", "PPCP"]],
        ["ops", "OPs de sexta-feira", ["MACRO", "PPCP", ...perfisSetoriais]],
        ["justificativas", "Justificativas", ["MACRO", ...perfisSetoriais]],
        ["arquivos", "Exportações", ["MACRO", "PPCP", ...perfisSetoriais]],
        ["encerramento", "Encerramento e limpeza", ["MACRO"]]
    ];
    const raiz = document.getElementById("paginaOperacao");
    const titulo = document.getElementById("tituloOperacao");
    const conteudo = document.getElementById("conteudoOperacao");
    const q = (form, nome) => form.elements.namedItem(nome);
    const numero = new Intl.NumberFormat("pt-BR", {maximumFractionDigits: 6});
    let contexto = null;
    let telaAtiva = 0;

    function el(tipo, texto, classe) {
        const elemento = document.createElement(tipo);
        if (texto != null) elemento.textContent = texto;
        if (classe) elemento.className = classe;
        return elemento;
    }

    function botao(texto, acao, estilo = "secondary") {
        const controle = el("button", texto, "btn btn-" + estilo);
        controle.type = "button";
        if (acao) controle.addEventListener("click", acao);
        return controle;
    }

    function campo(form, nome, rotulo, tipo = "text", opcoes = {}) {
        const label = el("label", rotulo, "operacao-campo");
        const controle = el(tipo === "select" ? "select" : tipo === "textarea" ? "textarea" : "input");
        if (controle.tagName === "INPUT") controle.type = tipo;
        controle.name = nome;
        Object.assign(controle, {required: true}, opcoes);
        if (tipo === "checkbox") label.classList.add("operacao-checkbox");
        label.append(controle);
        form.append(label);
        return controle;
    }

    function opcoes(controle, valores, vazio = "Selecione") {
        const atual = controle.value;
        controle.replaceChildren();
        if (vazio) controle.add(new Option(vazio, ""));
        for (const [valor, texto] of valores) controle.add(new Option(texto, valor));
        if (valores.some(([valor]) => String(valor) === atual)) controle.value = atual;
    }

    function mensagem(alvo, texto, tipo = "info") {
        alvo.className = "message message-" + tipo;
        alvo.textContent = texto;
        alvo.hidden = !texto;
    }

    function secao(destino, nome) {
        const secao = el("section", null, "card operacao-card");
        secao.append(el("h2", nome));
        destino.append(secao);
        return secao;
    }

    function formulario(destino, rotulo, executar, sucesso = "Registro salvo.") {
        const form = el("form", null, "operacao-form");
        const acoes = el("div", null, "operacao-acoes");
        const enviar = botao(rotulo, null, "primary");
        enviar.type = "submit";
        const aviso = el("p");
        aviso.setAttribute("role", "status");
        aviso.hidden = true;
        acoes.append(enviar, aviso);
        form.append(acoes);
        form.addEventListener("submit", async evento => {
            evento.preventDefault();
            if (enviar.disabled) return;
            enviar.disabled = true;
            const alvo = form.closest(".operacao-card");
            alvo?.setAttribute("aria-busy", "true");
            mensagem(aviso, "Aguarde…");
            try {
                const retorno = await executar(form, aviso);
                if (retorno !== false) mensagem(aviso, typeof retorno === "string" ? retorno : sucesso, "success");
            } catch (erro) {
                if (erro.name !== "AbortError") mensagem(aviso, erro.message || "Não foi possível concluir.", "error");
            } finally {
                alvo?.removeAttribute("aria-busy");
                enviar.disabled = false;
            }
        });
        destino.append(form);
        return {form, acoes, enviar, aviso};
    }

    function inserir(form, criar) {
        const acoes = form.lastElementChild;
        const novo = criar();
        form.append(acoes);
        return novo;
    }

    function campoFormulario(form, ...args) {
        return inserir(form, () => campo(form, ...args));
    }

    function tabela(destino, cabecalho, linhas, textoVazio = "Nenhum registro encontrado.") {
        const tabela = el("table");
        const wrapper = el("div", null, "table-container operacao-tabela");
        wrapper.setAttribute("tabindex", "0");
        wrapper.setAttribute("aria-label", "Tabela de resultados");
        lista(tabela, cabecalho, linhas, textoVazio);
        wrapper.append(tabela);
        destino.append(wrapper);
        return tabela;
    }

    function lista(tabela, cabecalho, linhas, textoVazio) {
        const cab = document.createElement("thead");
        const linhaCab = cab.insertRow();
        for (const texto of cabecalho) {
            const th = el("th", texto);
            th.scope = "col";
            linhaCab.append(th);
        }
        const corpo = document.createElement("tbody");
        for (const linha of linhas) {
            const tr = corpo.insertRow();
            for (const valor of linha) {
                const td = tr.insertCell();
                if (valor instanceof Node) td.append(valor);
                else td.textContent = valor ?? "";
            }
        }
        if (!linhas.length) {
            const celula = corpo.insertRow().insertCell();
            celula.colSpan = cabecalho.length;
            celula.textContent = textoVazio;
        }
        tabela.replaceChildren(cab, corpo);
    }

    function dataValida(iso, dias = [1, 2, 3, 4, 5], erro = "Selecione uma data de segunda a sexta-feira.") {
        const data = new Date(iso + "T00:00:00Z");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(data.getTime()) ||
            data.toISOString().slice(0, 10) !== iso || !dias.includes(data.getUTCDay())) throw new Error(erro);
        return iso;
    }

    function dataReuniao(data) {
        const dia = new Date(dataValida(data) + "T00:00:00Z");
        dia.setUTCDate(dia.getUTCDate() + (dia.getUTCDay() === 5 ? 3 : 1));
        return dia.toISOString().slice(0, 10);
    }

    function textoData(iso) {
        return typeof iso === "string" && /^\d{4}-\d{2}-\d{2}/.test(iso)
            ? iso.slice(0, 10).split("-").reverse().join("/") : "—";
    }

    function recursoOpcao(linha) {
        return [String(linha[0]), linha[0] + " · " + linha[1]];
    }

    function situacao(form) {
        const ativo = campoFormulario(form, "ativo", "Situação", "select");
        opcoes(ativo, [["true", "Ativo"], ["false", "Inativo"]], null);
        return ativo;
    }

    function setoresOpcao(catalogo) {
        return catalogo.setores.filter(linha => linha[0]).map(([codigo, nome]) => [codigo, nome]);
    }

    async function usuarios(ui) {
        const sec = secao(ui.destino, "Novo usuário");
        let editando = null;
        const {form, acoes, aviso} = formulario(sec, "Salvar usuário", async form => {
            const senha = q(form, "senha").value;
            const dados = {
                matricula: q(form, "matricula").value.trim(), nome: q(form, "nome").value.trim(),
                perfil: q(form, "perfil").value, ativo: q(form, "ativo").value === "true"
            };
            if (!editando && usuariosAtuais.some(usuario => usuario.matricula === dados.matricula)) {
                throw new Error("Essa matrícula já existe. Use Editar na lista.");
            }
            if (senha) dados.senha = senha;
            await ui.chamar("salvarUsuario", dados);
            novo();
            await atualizar();
        });
        const matricula = campoFormulario(form, "matricula", "Matrícula", "text", {pattern:"[0-9]{1,20}", inputMode:"numeric", maxLength:20});
        const nome = campoFormulario(form, "nome", "Nome");
        const perfil = campoFormulario(form, "perfil", "Perfil", "select");
        opcoes(perfil, Object.entries(perfis));
        const ativo = situacao(form);
        const senha = campoFormulario(form, "senha", "Senha inicial", "password", {maxLength:256, autocomplete:"new-password"});
        const voltar = botao("Novo usuário", () => { novo(); mensagem(aviso, ""); matricula.focus(); });
        voltar.hidden = true;
        acoes.prepend(voltar);
        const listaUsuarios = secao(ui.destino, "Usuários cadastrados");
        const cab = ["Matrícula", "Nome", "Perfil", "Situação", "Ação"];
        const grade = tabela(listaUsuarios, cab, [], "Carregando…");
        let usuariosAtuais = [];
        function novo() {
            editando = null;
            form.reset();
            matricula.readOnly = false;
            senha.required = true;
            senha.disabled = false;
            perfil.disabled = false;
            ativo.disabled = false;
            senha.parentElement.firstChild.textContent = "Senha inicial";
            sec.querySelector("h2").textContent = "Novo usuário";
            voltar.hidden = true;
        }
        function editar(usuario) {
            editando = usuario;
            const principal = usuario.matricula === "00001";
            matricula.value = usuario.matricula;
            matricula.readOnly = true;
            nome.value = usuario.nome;
            perfil.value = usuario.perfil;
            perfil.disabled = principal;
            ativo.value = String(usuario.ativo === true);
            ativo.disabled = principal;
            senha.value = "";
            senha.required = false;
            senha.disabled = principal;
            senha.parentElement.firstChild.textContent = principal ? "Senha" : "Nova senha provisória (opcional)";
            sec.querySelector("h2").textContent = "Editar usuário";
            voltar.hidden = false;
            mensagem(aviso, principal ? "A senha do administrador principal é alterada pelo próprio acesso." : "");
            nome.focus();
        }
        async function atualizar() {
            try {
                usuariosAtuais = await ui.chamar("listarUsuarios");
                lista(grade, cab, usuariosAtuais.map(usuario => [
                    usuario.matricula, usuario.nome, perfis[usuario.perfil] || usuario.perfil,
                    usuario.ativo ? "Ativo" : "Inativo", botao("Editar", () => editar(usuario))
                ]), "Nenhum usuário encontrado.");
            } catch (erro) {
                if (erro.name === "AbortError") throw erro;
                lista(grade, cab, [], erro.message || "Não foi possível atualizar a lista.");
            }
        }
        await atualizar();
    }

    function editarCadastro(ui, destino, config) {
        const card = secao(destino, config.titulo);
        const {form, aviso} = formulario(card, "Salvar", async form => {
            const dados = config.campos(form);
            await ui.chamar(config.acao, dados);
            ui.atualizarPainel();
            const atualizado = await ui.chamar("catalogos").catch(erro => {
                if (erro.name === "AbortError") throw erro;
                return null;
            });
            if (!atualizado) return "Registro salvo. Reabra Cadastros para atualizar a lista.";
            preencher(atualizado);
        });
        config.montar(form);
        const grid = tabela(card, config.cabecalho, []);
        function preencher(catalogo) {
            lista(grid, config.cabecalho, catalogo[config.lista].filter(linha => linha[0]).map(linha => [
                ...config.resumo(linha), botao("Editar", () => {
                    config.editar(form, linha);
                    mensagem(aviso, "");
                    form.querySelector("input, select").focus();
                })
            ]), "Nenhum registro cadastrado.");
        }
        preencher(config.catalogo);
    }

    async function cadastros(ui) {
        const catalogo = await ui.chamar("catalogos");
        const setores = setoresOpcao(catalogo);
        const indicadores = catalogo.rotulosPerdas || {};
        editarCadastro(ui, ui.destino, {
            titulo: "Recursos", catalogo, lista:"recursos", acao:"salvarRecurso",
            cabecalho:["Código MES", "Descrição", "Setor", "Situação", "Ação"],
            montar(form) {
                campoFormulario(form, "codigo", "Código MES");
                campoFormulario(form, "descricao", "Descrição");
                opcoes(campoFormulario(form, "setor", "Setor", "select"), setores);
                situacao(form);
            },
            campos(form) { return {codigo: q(form,"codigo").value, descricao:q(form,"descricao").value,
                setor:q(form,"setor").value, ativo:q(form,"ativo").value === "true"}; },
            resumo: ([codigo, descricao, setor, ativo]) => [codigo, descricao, perfis[setor] || setor,
                ativo === true || ativo === "SIM" ? "Ativo" : "Inativo"],
            editar(form, [codigo, descricao, setor, ativo]) {
                q(form,"codigo").value = codigo;
                q(form,"descricao").value = descricao;
                q(form,"setor").value = setor;
                q(form,"ativo").value = String(ativo === true || ativo === "SIM");
            }
        });

        editarCadastro(ui, ui.destino, {
            titulo:"Classificação de perdas", catalogo, lista:"classificacoes", acao:"salvarClassificacaoPerda",
            cabecalho:["Código do motivo", "Descrição", "Categoria", "Ação"],
            montar(form) {
                campoFormulario(form,"codigo","Código do motivo");
                campoFormulario(form,"descricao","Descrição do motivo");
                opcoes(campoFormulario(form,"categoria","Categoria","select"),
                    Object.entries(indicadores).filter(([codigo]) => codigo !== "TOTAL"));
            },
            campos(form) { return {codigo:q(form,"codigo").value, descricao:q(form,"descricao").value,
                categoria:q(form,"categoria").value}; },
            resumo: ([codigo, descricao, categoria]) => [codigo, descricao, indicadores[categoria] || categoria || "Pendente"],
            editar(form, [codigo, descricao, categoria]) {
                q(form,"codigo").value = codigo;
                q(form,"descricao").value = descricao;
                q(form,"categoria").value = categoria;
            }
        });

        function indicadoresDoSetor(form) {
            const permitidos = ["TOTAL", ...(catalogo.categoriasPerdasPorSetor?.[q(form,"setor").value] || [])];
            opcoes(q(form,"indicador"), permitidos.map(codigo => [codigo, indicadores[codigo]]));
        }
        editarCadastro(ui, ui.destino, {
            titulo:"Metas dos indicadores", catalogo, lista:"metas", acao:"salvarMetaIndicador",
            cabecalho:["Setor", "Indicador", "Vigência", "Meta", "Ação"],
            montar(form) {
                const setor = campoFormulario(form,"setor","Setor","select");
                opcoes(setor, setores);
                campoFormulario(form,"indicador","Indicador","select");
                campoFormulario(form,"vigencia","Vigente desde","date");
                campoFormulario(form,"meta","Meta (%)","number",{min:0,max:100,step:"any"});
                indicadoresDoSetor(form);
                setor.addEventListener("change", () => indicadoresDoSetor(form));
            },
            campos(form) { return {setor:q(form,"setor").value, indicador:q(form,"indicador").value,
                vigenteDesde:q(form,"vigencia").value, percentual:q(form,"meta").valueAsNumber / 100}; },
            resumo: ([setor, indicador, vigencia, meta]) => [perfis[setor] || setor, indicadores[indicador] || indicador,
                textoData(vigencia), numero.format(Number(meta) * 100) + "%"],
            editar(form, [setor, indicador, vigencia, meta]) {
                q(form,"setor").value = setor;
                indicadoresDoSetor(form);
                q(form,"indicador").value = indicador;
                q(form,"vigencia").value = String(vigencia).slice(0,10);
                q(form,"meta").value = Math.round(Number(meta) * 1e8) / 1e6;
            }
        });
    }

    async function planejamento(ui) {
        const catalogo = await ui.chamar("catalogos");
        const setores = setoresOpcao(catalogo);
        const card = secao(ui.destino, "Planejado por setor");
        if (!setores.length) {
            card.append(el("p", "Nenhum setor cadastrado."));
            return;
        }

        const filtros = el("div", null, "operacao-form planejamento-filtros");
        const tipo = campo(filtros, "tipo", "Tipo", "select");
        opcoes(tipo, [["DIARIO", "Diário"], ["SEMANAL", "Semanal"]], null);
        const data = campo(filtros, "data", "Data de referência", "date");
        card.append(filtros);
        const abas = el("div", null, "operacao-acoes planejamento-setores");
        abas.setAttribute("role", "group");
        abas.setAttribute("aria-label", "Setores");
        card.append(abas);

        const avisoConsulta = el("p");
        avisoConsulta.setAttribute("role", "status");
        avisoConsulta.hidden = true;
        const recarregar = botao("Recarregar dados", async () => {
            if (recorte?.rascunho.size && !await confirmarAcao("Recarregar planejamento?",
                "Os valores ainda não salvos deste setor e período serão descartados.")) return;
            recorte?.rascunho.clear();
            carregar();
        });
        recarregar.hidden = true;
        card.append(avisoConsulta, recarregar);

        let setor = setores[0][0];
        let consulta = 0;
        let recorte = null;
        let elementos = [];
        const rascunhos = new Map();
        const datasPorTipo = new Map();
        const botoesSetor = setores.map(([codigo, nome]) => {
            const controle = botao(nome, () => {
                if (setor === codigo) return;
                setor = codigo;
                carregar();
            });
            abas.append(controle);
            return [codigo, controle];
        });
        const {form, aviso, enviar} = formulario(card, "Salvar planejamento", async () => {
            const atual = recorte;
            const alteracoes = elementos.map(item => atual.rascunho.get(item.recurso)).filter(Boolean);
            if (!alteracoes.length) return "Nenhuma alteração para salvar.";
            for (const controle of [tipo, data, ...botoesSetor.map(([, botao]) => botao), ...elementos.map(item => item.entrada)]) {
                controle.disabled = true;
            }
            ui.atualizarPainel();
            try {
                const retorno = await ui.chamar("salvarPlanejamentoSetor", {
                    tipo: atual.tipo, data: atual.data, setor: atual.setor, alteracoes
                });
                for (const item of elementos) {
                    const alteracao = atual.rascunho.get(item.recurso);
                    if (alteracao) item.planejado = alteracao.quantidade;
                }
                atual.rascunho.clear();
                recarregar.hidden = true;
                atualizarTotais();
                return retorno.quantidade === 1 ? "1 recurso salvo." :
                    retorno.quantidade ? retorno.quantidade + " recursos salvos." : "Planejamento já estava atualizado.";
            } catch (erro) {
                recarregar.hidden = false;
                throw erro;
            } finally {
                for (const controle of [tipo, data, ...botoesSetor.map(([, botao]) => botao), ...elementos.map(item => item.entrada)]) {
                    controle.disabled = false;
                }
            }
        });
        form.classList.add("planejamento-form");
        const acoes = form.lastElementChild;
        const preenchidos = el("span", null, "planejamento-contagem");
        acoes.prepend(preenchidos);
        const nota = el("p", "Vazio fica pendente. Digite 0 quando não houver produção planejada.", "planejamento-nota");
        const cab = ["Máquina", "Produzido", "Planejado", "Atraso"];
        const grade = tabela(form, cab, []);
        grade.classList.add("planejamento-grade");
        const rodape = grade.createTFoot();
        const linhaTotal = rodape.insertRow();
        const rotuloTotal = el("th", "Total do setor");
        rotuloTotal.scope = "row";
        linhaTotal.append(rotuloTotal);
        const totalProduzido = linhaTotal.insertCell();
        const totalPlanejado = linhaTotal.insertCell();
        const totalAtraso = linhaTotal.insertCell();
        form.prepend(nota, grade.parentElement);
        form.hidden = true;

        function dataInicial(reuniao) {
            if (!reuniao) return "";
            const referencia = new Date(reuniao + "T00:00:00Z");
            if (!Number.isFinite(referencia.getTime())) return "";
            const recuo = [2, 3, 1, 1, 1, 1, 1][referencia.getUTCDay()];
            referencia.setUTCDate(referencia.getUTCDate() - recuo);
            return referencia.toISOString().slice(0, 10);
        }

        function somar(valores, parcial = false) {
            const numeros = valores.filter(Number.isFinite);
            if (!numeros.length) return "—";
            return numero.format(numeros.reduce((a, b) => a + b, 0)) +
                (parcial || numeros.length < valores.length ? " (parcial)" : "");
        }

        function atualizarTotais() {
            const planejados = [];
            const atrasos = [];
            for (const item of elementos) {
                const quantidade = Number.isFinite(item.entrada.valueAsNumber) && item.entrada.validity.valid
                    ? item.entrada.valueAsNumber : null;
                const atraso = quantidade !== null && item.producao?.completo && Number.isFinite(item.producao.valor)
                    ? Math.min(0, item.producao.valor - quantidade) : null;
                planejados.push(quantidade);
                atrasos.push(atraso);
                item.atraso.textContent = atraso === null ? "—" : numero.format(atraso);
                item.atraso.classList.toggle("text-danger", atraso < 0);
            }
            totalProduzido.textContent = somar(elementos.map(item => item.producao?.valor),
                elementos.some(item => !item.producao?.completo));
            totalPlanejado.textContent = somar(planejados);
            totalAtraso.textContent = somar(atrasos);
            preenchidos.textContent = planejados.filter(Number.isFinite).length + " de " + elementos.length + " preenchidos";
        }

        function mostrarRecursos(ativos, periodo) {
            const dadosPorRecurso = new Map((periodo.setores.find(item => item.codigo === recorte.setor)?.recursos || [])
                .map(item => [item.recurso, item]));
            const linhas = ativos.map(([recurso, descricao]) => {
                const dados = dadosPorRecurso.get(recurso);
                const planejado = dados?.planejado?.valor ?? null;
                const producao = dados?.producao;
                const rascunho = recorte.rascunho.get(recurso);
                const entrada = el("input");
                Object.assign(entrada, {type: "number", inputMode: "decimal", min: "0", step: "any",
                    value: (rascunho ? rascunho.quantidade : planejado) ?? "", readOnly: periodo.encerrado});
                entrada.setAttribute("aria-label", "Planejado de " + recurso);
                const atraso = el("span");
                const item = {recurso, producao, planejado, entrada, atraso};
                elementos.push(item);
                entrada.addEventListener("input", () => {
                    if (entrada.validity.valid) {
                        const quantidade = entrada.value === "" ? null : entrada.valueAsNumber;
                        const anterior = recorte.rascunho.has(recurso) ? recorte.rascunho.get(recurso).anterior : item.planejado;
                        if (quantidade === item.planejado) recorte.rascunho.delete(recurso);
                        else recorte.rascunho.set(recurso, {recurso, quantidade, anterior});
                    }
                    mensagem(aviso, "");
                    atualizarTotais();
                });
                const nome = recurso + (descricao && descricao !== recurso ? " · " + descricao : "");
                const produzido = Number.isFinite(producao?.valor)
                    ? numero.format(producao.valor) + (producao.completo ? "" : " (parcial)") : "—";
                return [nome, produzido, entrada, atraso];
            });
            lista(grade, cab, linhas, "Nenhuma máquina ativa neste setor.");
            grade.append(rodape);
            rodape.hidden = !linhas.length;
            atualizarTotais();
            form.hidden = false;
            const editavel = !periodo.encerrado && linhas.length > 0;
            nota.hidden = !editavel;
            acoes.hidden = !editavel;
            enviar.disabled = !editavel;
            if (periodo.encerrado) mensagem(avisoConsulta, "Período encerrado. Planejamento disponível para consulta.");
        }

        async function carregar() {
            const atual = ++consulta;
            form.hidden = true;
            recarregar.hidden = true;
            mensagem(aviso, "");
            elementos = [];
            recorte = null;
            const filtros = {tipo: tipo.value, data: data.value, setor};
            for (const [codigo, botao] of botoesSetor) botao.setAttribute("aria-pressed", String(codigo === setor));
            if (!filtros.data) {
                mensagem(avisoConsulta, "Selecione a data de referência.");
                return;
            }
            try {
                const semanal = filtros.tipo === "SEMANAL";
                const inicio = semanal
                    ? dataValida(filtros.data, [1], "O planejamento semanal começa na segunda-feira.")
                    : dataValida(filtros.data);
                const proxima = new Date(inicio + "T00:00:00Z");
                proxima.setUTCDate(proxima.getUTCDate() + 7);
                const reuniao = semanal ? proxima.toISOString().slice(0, 10) : dataReuniao(inicio);
                mensagem(avisoConsulta, "Carregando planejamento…");
                const relatorio = await ui.chamar("relatorio", {dataReuniao: reuniao, setor: filtros.setor});
                if (atual !== consulta) return;
                const periodo = relatorio.periodos.find(item => item.tipo === filtros.tipo && item.inicio === inicio);
                if (!periodo) throw new Error("Período indisponível.");
                const chave = JSON.stringify(filtros);
                if (!rascunhos.has(chave)) rascunhos.set(chave, new Map());
                recorte = {...filtros, rascunho: rascunhos.get(chave)};
                const ativos = catalogo.recursos.filter(linha => linha[2] === filtros.setor &&
                    (linha[3] === true || linha[3] === "SIM")).sort((a, b) =>
                    String(a[0]).localeCompare(String(b[0]), "pt-BR", {numeric: true}));
                mensagem(avisoConsulta, "");
                mostrarRecursos(ativos, periodo);
            } catch (erro) {
                if (atual === consulta && erro.name !== "AbortError") {
                    mensagem(avisoConsulta, erro.message, "warning");
                    recarregar.hidden = false;
                }
            }
        }

        data.value = dataInicial(ui.dataReuniao());
        datasPorTipo.set("DIARIO", data.value);
        data.addEventListener("change", () => {
            datasPorTipo.set(tipo.value, data.value);
            carregar();
        });
        tipo.addEventListener("change", () => {
            const semanal = tipo.value === "SEMANAL";
            let valor = datasPorTipo.get(tipo.value);
            if (valor === undefined && data.value) {
                const segunda = new Date(data.value + "T00:00:00Z");
                segunda.setUTCDate(segunda.getUTCDate() - ((segunda.getUTCDay() + 6) % 7));
                valor = segunda.toISOString().slice(0, 10);
            }
            data.value = valor || "";
            data.parentElement.firstChild.textContent = semanal
                ? "Segunda-feira da semana planejada" : "Data de referência";
            carregar();
        });
        carregar();
    }

    function importacoes(ui) {
        const card = el("section", null, "card operacao-card");
        const campos = el("div", null, "operacao-form");
        card.append(campos);
        ui.destino.append(card);
        let fila = Promise.resolve();

        function campoDeArquivo(tipo, rotulo) {
            const grupo = el("div");
            const arquivo = campo(grupo, tipo, rotulo, "file", {required: false});
            const aviso = el("p", null, "operacao-resumo");
            aviso.setAttribute("role", "status");
            aviso.hidden = true;
            grupo.append(aviso);
            campos.append(grupo);
            arquivo.addEventListener("change", () => {
                const selecionado = arquivo.files[0];
                if (!selecionado) return;
                arquivo.disabled = true;
                grupo.setAttribute("aria-busy", "true");
                mensagem(aviso, "Aguardando importação…");
                fila = fila.then(async () => {
                    if (!ui.ativa()) return;
                    mensagem(aviso, "Lendo relatório…");
                    await importarArquivoMes(ui, selecionado, tipo, aviso);
                }).catch(erro => {
                    if (ui.ativa() && erro.name !== "AbortError") {
                        mensagem(aviso, erro.message || "Não foi possível importar o relatório.", "error");
                    }
                }).finally(() => {
                    arquivo.value = "";
                    arquivo.disabled = false;
                    grupo.removeAttribute("aria-busy");
                });
            });
        }

        campoDeArquivo("PERDAS", "Quantidade de refugo por operador");
        campoDeArquivo("PRODUCAO", "Produção por máquina e turno");
    }

    async function importarArquivoMes(ui, arquivo, tipo, aviso) {
        const dados = await MES.ler(arquivo, tipo);
        const catalogo = await ui.chamar("catalogos");
        const nomesSetores = new Map(setoresOpcao(catalogo));
        const recursosPorCodigo = new Map();
        for (const linha of catalogo.recursos) {
            const codigo = String(linha[0]).trim().toUpperCase();
            if (!recursosPorCodigo.has(codigo)) recursosPorCodigo.set(codigo, []);
            recursosPorCodigo.get(codigo).push(linha);
        }
        const lotes = new Map();
        const problemasCadastro = new Map();
        const diasIgnorados = new Set();

        for (const registro of dados.registros) {
            if ([0, 6].includes(new Date(registro.data + "T00:00:00Z").getUTCDay())) {
                diasIgnorados.add(registro.data);
                continue;
            }
            const fichas = recursosPorCodigo.get(registro.recurso) || [];
            const ficha = fichas[0];
            const setor = ficha?.[2];
            if (fichas.length !== 1 || ficha[0] !== registro.recurso || !nomesSetores.has(setor)) {
                if (!ui.macro && fichas.length === 0) continue;
                let motivo = "Código ausente";
                if (fichas.length > 1) motivo = "Código duplicado";
                else if (ficha && ficha[0] !== registro.recurso) motivo = "Ajuste o código para o formato do MES";
                else if (ficha) motivo = setor
                    ? 'Setor "' + String(setor).trim() + '" precisa do CODIGO_SETOR da aba SETORES'
                    : "Preencha o setor";
                if (!problemasCadastro.has(motivo)) problemasCadastro.set(motivo, new Set());
                problemasCadastro.get(motivo).add(registro.recurso);
                continue;
            }
            const chave = registro.data + "|" + setor;
            if (!lotes.has(chave)) lotes.set(chave, {tipo, setor, data: registro.data, arquivo: arquivo.name, registros: []});
            lotes.get(chave).registros.push(registro);
        }

        if (problemasCadastro.size) {
            const detalhes = [...problemasCadastro].map(([motivo, codigos]) =>
                motivo + " — " + [...codigos].sort().join(", ") + ".");
            throw new Error("Confira a aba RECURSOS. " + detalhes.join(" "));
        }
        if (!lotes.size && !dados.registros.length && tipo === "PERDAS" && ui.setorial && nomesSetores.size === 1 &&
            dados.datasVazias.length === 1) {
            const data = dataValida(dados.datasVazias[0]);
            const [setor] = nomesSetores.keys();
            const confirmou = await confirmarAcao("Registrar dia sem refugo?",
                "O relatório de " + textoData(data) + " está vazio. Confirme que o seu setor ficou sem refugo.");
            if (!confirmou) {
                mensagem(aviso, "Importação cancelada.");
                return;
            }
            lotes.set(data + "|" + setor, {tipo, setor, data, arquivo: arquivo.name, registros: []});
        }
        if (!lotes.size) {
            const texto = diasIgnorados.size && dados.registros.every(registro => diasIgnorados.has(registro.data))
                ? "O relatório contém somente datas de sábado ou domingo, fora do calendário do Pré-GD."
                : ui.setorial ? "O arquivo não contém registros vinculados ao seu setor."
                    : "O arquivo não contém registros de produção ou refugo para os setores cadastrados.";
            throw new Error(texto);
        }
        if ([...lotes.values()].some(lote => JSON.stringify(lote).length > 7900000)) {
            throw new Error("Um dos lotes é muito grande para importar. Divida o arquivo por data ou setor.");
        }

        mensagem(aviso, "Importando…");
        let linhas = 0;
        const datas = new Set();
        const setores = new Set();
        const motivos = new Set();
        const problemas = [];
        for (const lote of [...lotes.values()].sort((a, b) => a.data.localeCompare(b.data))) {
            const nomeSetor = nomesSetores.get(lote.setor);
            try {
                const retorno = await gravarLoteMes(ui, lote, nomeSetor);
                if (!retorno) {
                    problemas.push(textoData(lote.data) + " em " + nomeSetor + " — substituição cancelada.");
                    continue;
                }
                datas.add(lote.data);
                setores.add(lote.setor);
                linhas += retorno.quantidade;
                for (const codigo of retorno.codigosDePerdaPendentes || []) motivos.add(codigo);
                ui.atualizarPainel();
            } catch (erro) {
                if (erro.name === "AbortError") throw erro;
                problemas.push(textoData(lote.data) + " em " + nomeSetor + " — " + erro.message);
            }
        }
        const partes = [];
        if (datas.size) {
            partes.push(linhas
                ? numero.format(linhas) + (linhas === 1 ? " linha importada" : " linhas importadas") +
                    " em " + (datas.size === 1 ? textoData([...datas][0]) : datas.size + " datas") +
                    (setores.size > 1 ? " · " + setores.size + " setores." : ".")
                : "Dia sem refugo registrado em " + textoData([...datas][0]) + ".");
        }
        if (motivos.size) partes.push("Motivos de refugo sem classificação — " + [...motivos].sort().join(", ") + ".");
        if (diasIgnorados.size) partes.push("Datas fora do calendário ignoradas — " +
            [...diasIgnorados].sort().map(textoData).join(", ") + ".");
        partes.push(...problemas);
        mensagem(aviso, partes.join(" "), motivos.size || problemas.length || diasIgnorados.size ? "warning" : "success");
    }

    async function gravarLoteMes(ui, lote, nomeSetor) {
        let retorno = await ui.chamar("importarMes", lote);
        while (retorno.status === "CONFIRMAR_SUBSTITUICAO") {
            const tipo = lote.tipo === "PERDAS" ? "refugo" : "produção";
            const confirmou = await confirmarAcao("Substituir importação?",
                "Já existe um lote de " + tipo + " para " + textoData(lote.data) + " em " + nomeSetor + ".");
            if (!confirmou) return null;
            retorno = await ui.chamar("importarMes", {...lote, substituirId: retorno.importacaoAtual});
        }
        if (retorno.status === "RECURSOS_PENDENTES") {
            throw new Error("Recursos pendentes — " + retorno.recursos.join(", ") + ".");
        }
        if (retorno.status !== "IMPORTADO") throw new Error("O servidor não confirmou a importação.");
        return retorno;
    }

    async function ops(ui) {
        const catalogo = await ui.chamar("catalogos");
        const cab = ["OP", "Produto", "Recurso", "Previsão", "Entrega", "Fim real", "Gatilho", "Ação"];
        const card = secao(ui.destino,"OPs em atraso");
        const {form} = formulario(card,"Consultar OPs",async () => {
            await consultar();
            return false;
        });
        const data = campoFormulario(form,"data","Sexta-feira","date");
        const setor = campoFormulario(form,"setor","Setor","select");
        opcoes(setor,setoresOpcao(catalogo),ui.setorial ? null : "Selecione");
        setor.disabled = ui.setorial;
        const resumo = el("p",null,"operacao-resumo");
        card.append(resumo);
        const grid = tabela(card,cab,[],"Selecione a sexta-feira e o setor.");
        const edicao = el("div");
        ui.destino.append(edicao);
        function chave() {
            return {data:dataValida(data.value,[5],"As OPs são registradas na sexta-feira."),setor:setor.value};
        }
        async function salvarAtualizar(acao,dados) {
            await ui.chamar(acao,dados);
            ui.atualizarPainel();
            try {
                await consultar();
                resumo.textContent += " · Alteração salva.";
            } catch (erro) {
                if (erro.name === "AbortError") throw erro;
                resumo.textContent = "Alteração salva. Consulte novamente para atualizar a lista.";
            }
        }
        function edicaoOp(op = {}) {
            const anterior = edicao.querySelector("#edicaoOp");
            anterior?.remove();
            const sec = secao(edicao,op.NUMERO_OP ? "Editar OP " + op.NUMERO_OP : "Cadastrar OP em atraso");
            sec.id = "edicaoOp";
            const {form,acoes} = formulario(sec,"Salvar OP", async form => {
                await salvarAtualizar("salvarOpAtraso",{...chave(),numero:q(form,"numero").value,
                    produto:q(form,"produto").value,descricao:q(form,"descricao").value,recurso:q(form,"recurso").value,
                    dataPrevisao:q(form,"previsao").value,dataEntrega:q(form,"entrega").value,dataRealFim:q(form,"fim").value});
            });
            campoFormulario(form,"numero","Número da OP","text",{value:op.NUMERO_OP || "",readOnly:Boolean(op.NUMERO_OP)});
            campoFormulario(form,"produto","Código do produto","text",{value:op.CODIGO_PRODUTO || ""});
            campoFormulario(form,"descricao","Descrição do produto","text",{value:op.DESCRICAO_PRODUTO || ""});
            const recurso = campoFormulario(form,"recurso","Recurso","select");
            opcoes(recurso,catalogo.recursos.filter(linha=>linha[2] === setor.value).map(recursoOpcao));
            recurso.value = op.CODIGO_RECURSO || "";
            campoFormulario(form,"previsao","Data prevista","date",{value:op.DATA_PREVISAO || ""});
            campoFormulario(form,"entrega","Data de entrega","date",{value:op.DATA_ENTREGA || ""});
            campoFormulario(form,"fim","Fim real, se houver","date",{value:op.DATA_REAL_FIM || "",required:false});
            if (op.NUMERO_OP) {
                acoes.prepend(botao("Remover OP",async evento => {
                    const controle = evento.currentTarget;
                    if (!await confirmarAcao("Remover OP " + op.NUMERO_OP + "?","A OP será removida deste recorte de sexta-feira.")) return;
                    const aviso = acoes.querySelector('[role="status"]');
                    controle.disabled = true;
                    try { await salvarAtualizar("removerOpAtraso",{...chave(),numero:op.NUMERO_OP}); }
                    catch (erro) { if (erro.name !== "AbortError") mensagem(aviso,erro.message,"error"); }
                    finally { controle.disabled = false; }
                },"danger"));
            }
            form.querySelector("input").focus();
        }
        function editarGatilho(op) {
            edicao.querySelector("#edicaoOp")?.remove();
            const sec = secao(edicao,"Gatilho da OP " + op.NUMERO_OP);
            sec.id = "edicaoOp";
            const {form} = formulario(sec,"Salvar gatilho",async form => {
                await salvarAtualizar("salvarGatilhoOp",{...chave(),numero:op.NUMERO_OP,gatilho:q(form,"gatilho").value});
            });
            campoFormulario(form,"gatilho","Motivo do atraso da OP","textarea",{value:op.GATILHO || ""}).focus();
        }
        async function consultar() {
            const recorte = chave();
            if (!recorte.setor) throw new Error("Selecione um setor.");
            edicao.replaceChildren();
            const relatorio = await ui.chamar("relatorio",{dataReuniao:dataReuniao(recorte.data),setor:recorte.setor});
            if (data.value !== recorte.data || setor.value !== recorte.setor) return;
            const periodo = relatorio.periodos.find(item => item.tipo === "DIARIO" && item.inicio === recorte.data);
            const dados = periodo?.setores[0]?.opsEmAtraso;
            const detalhes = dados?.detalhes || [];
            resumo.textContent = "OPs previstas: " + (dados?.totalPrevistas ?? "Sem dados") +
                " · OPs em atraso: " + (dados?.quantidade ?? "Sem dados") + (periodo?.encerrado ? " · Encerrado" : "");
            lista(grid,cab,detalhes.map(op => {
                const acoes = el("div",null,"operacao-acoes-linha");
                if (!periodo?.encerrado && !ui.setorial) acoes.append(botao("Editar",()=>edicaoOp(op)));
                if (!periodo?.encerrado && (ui.macro || ui.setorial)) acoes.append(botao("Gatilho",()=>editarGatilho(op)));
                return [op.NUMERO_OP,op.CODIGO_PRODUTO + " · " + op.DESCRICAO_PRODUTO,op.CODIGO_RECURSO,
                    textoData(op.DATA_PREVISAO),textoData(op.DATA_ENTREGA),textoData(op.DATA_REAL_FIM),op.GATILHO || "—",acoes];
            }),"Nenhuma OP em atraso registrada.");
            if (periodo?.encerrado || ui.setorial) return;
            const previstas = secao(edicao,"OPs previstas");
            const {form,acoes} = formulario(previstas,"Salvar total",async form => {
                await salvarAtualizar("salvarOpsPrevistas",{...chave(),total:q(form,"total").valueAsNumber,
                    confirmadoSemAtraso:q(form,"semAtraso").checked});
            });
            campoFormulario(form,"total","Total de OPs previstas","number",{min:0,step:1,value:dados?.totalPrevistas ?? ""});
            campoFormulario(form,"semAtraso","Setor confirmou ausência de OPs em atraso","checkbox",
                {required:false,checked:dados?.quantidade === 0});
            acoes.prepend(botao("Cadastrar OP em atraso",()=>edicaoOp()));
        }
        form.addEventListener("change",() => {
            edicao.replaceChildren();
            resumo.textContent = "";
            lista(grid,cab,[],"Consulte o novo recorte.");
        });
    }

    async function justificativas(ui) {
        const catalogo = await ui.chamar("catalogos");
        const card = secao(ui.destino,"Justificativas de produção");
        const {form} = formulario(card,"Consultar atrasos",async form => {
            const data = dataValida(q(form,"data").value);
            const setor = q(form,"setor").value;
            resultados.replaceChildren();
            const dados = await ui.chamar("relatorio",{dataReuniao:dataReuniao(data),setor});
            if (data !== q(form,"data").value || setor !== q(form,"setor").value) return false;
            const periodo = dados.periodos.find(item=>item.tipo === "DIARIO" && item.inicio === data);
            const atrasados = periodo?.setores[0]?.recursos.filter(item=>item.atraso?.valor < 0) || [];
            if (!atrasados.length) return "Nenhum recurso abaixo do planejado com dados completos nesta data.";
            for (const item of atrasados) {
                const sec = secao(resultados,item.recurso + " · " + item.descricao);
                sec.append(el("p","Planejado " + numero.format(item.planejado.valor) + " · Produzido " +
                    numero.format(item.producao.valor) + " · Atraso " + numero.format(item.atraso.valor)));
                if (periodo.encerrado) {
                    sec.append(el("p",item.justificativa || "Sem justificativa registrada."));
                    continue;
                }
                const {form: gravacao} = formulario(sec,"Salvar justificativa",async form => {
                    await ui.chamar("salvarJustificativa",{data,recurso:item.recurso,justificativa:q(form,"motivo").value});
                    ui.atualizarPainel();
                });
                campoFormulario(gravacao,"motivo","Justificativa","textarea",{value:item.justificativa || ""});
            }
            return atrasados.length + " recurso(s) abaixo do planejado.";
        });
        campoFormulario(form,"data","Data de referência","date");
        const setor = campoFormulario(form,"setor","Setor","select");
        opcoes(setor,setoresOpcao(catalogo),ui.setorial ? null : "Selecione");
        setor.disabled = ui.setorial;
        const resultados = el("div");
        ui.destino.append(resultados);
        form.addEventListener("change",()=>resultados.replaceChildren());
    }

    function baixar(arquivo, extensao) {
        if (typeof arquivo?.base64 !== "string" || !arquivo.base64.startsWith("UEs") ||
            typeof arquivo.nome !== "string" || !arquivo.nome.endsWith(extensao) ||
            /[\\/]/.test(arquivo.nome)) throw new Error("O servidor não retornou um arquivo válido.");
        const bytes = Uint8Array.from(atob(arquivo.base64),letra=>letra.charCodeAt(0));
        const blob = new Blob([bytes],{type:arquivo.mime});
        const url = URL.createObjectURL(blob);
        const a = el("a");
        a.href = url;
        a.download = arquivo.nome;
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
    }

    function exportacoes(ui) {
        const ppt = secao(ui.destino,"PowerPoint da reunião");
        const {form: formPpt} = formulario(ppt,"Baixar PowerPoint",async form => {
            const dataReuniao = dataValida(q(form,"data").value);
            baixar(await ui.chamar("exportarPptx",{dataReuniao}),".pptx");
        },"PowerPoint enviado para download.");
        campoFormulario(formPpt,"data","Data da reunião","date",{value:ui.dataReuniao()});

        const xlsx = secao(ui.destino,"Backup em Excel");
        const {form: formXlsx} = formulario(xlsx,"Baixar Excel",async form => {
            const arquivo = await ui.chamar("exportarXlsx",{mes:q(form,"mes").value});
            baixar(arquivo,".xlsx");
        },"Excel enviado para download.");
        campoFormulario(formXlsx,"mes","Mês de referência","month",{pattern:"[0-9]{4}-[0-9]{2}",placeholder:"AAAA-MM"});
    }

    function confirmarAcao(titulo, texto) {
        const dialogo = document.getElementById("dialogoOperacao");
        const form = dialogo.querySelector("form");
        dialogo.querySelector("h2").textContent = titulo;
        dialogo.querySelector("p").textContent = texto;
        dialogo.returnValue = "";
        return new Promise(resolve => {
            dialogo.addEventListener("close",() => resolve(dialogo.returnValue === "confirmar"),{once:true});
            dialogo.showModal();
            form.querySelector('button[value="cancelar"]').focus();
        });
    }

    function encerramento(ui) {
        const reuniao = secao(ui.destino,"Encerrar reunião");
        const {form: formReuniao} = formulario(reuniao,"Registrar reunião apresentada",async (form,status) => {
            const dataReuniao = dataValida(q(form,"data").value);
            const confirmado = await confirmarAcao("Encerrar reunião de " + textoData(dataReuniao) + "?",
                "Os períodos da reunião ficarão disponíveis para consulta e exportação. Os lançamentos e as importações desses períodos serão bloqueados.");
            if (!confirmado) { mensagem(status,"Encerramento cancelado."); return false; }
            const retorno = await ui.chamar("registrarReuniaoApresentada",{dataReuniao});
            ui.atualizarPainel();
            return retorno.periodosEncerrados ? retorno.periodosEncerrados + " período(s) encerrado(s)." : "Os períodos já estavam encerrados.";
        });
        campoFormulario(formReuniao,"data","Data da reunião","date",{value:ui.dataReuniao()});

        const limpeza = secao(ui.destino,"Limpeza mensal");
        const resultado = el("div");
        const {form: formLimpeza} = formulario(limpeza,"Verificar mês",async form => {
            const mes = q(form,"mes").value;
            resultado.replaceChildren();
            const plano = await ui.chamar("preverLimpeza",{mes});
            if (mes !== q(form,"mes").value) return false;
            resultado.append(el("p",plano.total + " registro(s) para excluir · " +
                plano.lotesArquivados + " lote(s) de importação para arquivar."));
            if (plano.semanasPendentes.length) resultado.append(el("p","Semanas a encerrar, pela segunda-feira de início: " +
                plano.semanasPendentes.map(textoData).join(", ") + "."));
            if (!plano.mesConcluido) resultado.append(el("p","A limpeza fica disponível após o término do mês."));
            if (!plano.liberado || (!plano.total && !plano.lotesArquivados)) return "Prévia consultada.";
            let comprovante = null;
            formulario(resultado,"Baixar backup integral",async () => {
                const arquivo = await ui.chamar("exportarXlsx",{mes});
                if (!arquivo?.comprovante) throw new Error("O servidor não retornou o comprovante do backup integral.");
                baixar(arquivo,".xlsx");
                comprovante = arquivo.comprovante;
                aplicar.form.hidden = false;
            },"Excel enviado para download. Confira e salve o arquivo antes de limpar.");
            const aplicar = formulario(resultado,"Limpar mês",async (form,status) => {
                const confirmacaoMes = q(form,"confirmacao").value.trim();
                if (confirmacaoMes !== mes) throw new Error("Digite o mês exatamente como " + mes + ".");
                const confirmado = await confirmarAcao("Excluir registros de " + mes + "?",
                    "Esta ação remove os registros operacionais do mês conforme a prévia. Prossiga somente depois de salvar o Excel e os PowerPoints.");
                if (!confirmado) { mensagem(status,"Limpeza cancelada."); return false; }
                const retorno = await ui.chamar("limparMes",{mes,confirmacaoMes,
                    backupSalvo:q(form,"excel").checked,powerPointsArquivados:q(form,"ppts").checked,comprovante});
                resultado.replaceChildren(el("p",retorno.removidos + " registro(s) excluído(s) · " +
                    retorno.lotesArquivados + " lote(s) arquivado(s).","message message-success"));
                ui.atualizarPainel();
                return false;
            });
            campoFormulario(aplicar.form,"confirmacao","Digite " + mes);
            campoFormulario(aplicar.form,"excel","Conferi e salvei o backup integral em Excel","checkbox");
            campoFormulario(aplicar.form,"ppts","Arquivei os PowerPoints do mês","checkbox");
            aplicar.enviar.className = "btn btn-danger";
            aplicar.form.hidden = true;
            return "Prévia consultada.";
        });
        campoFormulario(formLimpeza,"mes","Mês a verificar","month",{pattern:"[0-9]{4}-[0-9]{2}",placeholder:"AAAA-MM"});
        limpeza.append(resultado);
        formLimpeza.addEventListener("change",()=>resultado.replaceChildren());
    }

    const renderizar = {
        usuarios,cadastros,importacoes,planejamento,ops,justificativas,
        arquivos:exportacoes,encerramento
    };

    function habilitadas() {
        if (!contexto || contexto.sessao.modo !== "OPERACIONAL") return [];
        const perfil = contexto.sessao.usuario.perfil;
        return paginas.filter(([, , permitidos]) => permitidos.includes(perfil));
    }

    function fecharPagina() {
        telaAtiva++;
        conteudo.replaceChildren();
        const dialogo = document.getElementById("dialogoOperacao");
        if (dialogo.open) dialogo.close("cancelar");
    }

    function preparar(sessoes) {
        fecharPagina();
        contexto = sessoes;
        return habilitadas();
    }

    async function abrir(pagina) {
        fecharPagina();
        const item = habilitadas().find(([chave]) => chave === pagina);
        if (!item) return false;
        titulo.textContent = item[1];
        const operacao = telaAtiva;
        const atual = contexto;
        const ativa = () => contexto === atual && telaAtiva === operacao;
        const destino = el("div");
        const carregando = el("p","Carregando…","message message-info");
        carregando.setAttribute("role","status");
        conteudo.append(carregando,destino);
        const ui = {
            destino,ativa,dataReuniao:atual.dataReuniao,atualizarPainel:atual.atualizarPainel,
            macro: atual.sessao.usuario.perfil === "MACRO",
            setorial: perfisSetoriais.includes(atual.sessao.usuario.perfil),
            async chamar(acao,dados) {
                if (!ativa()) throw new DOMException("Tela fechada.","AbortError");
                const retorno = await atual.requisitar(acao,dados);
                if (!ativa()) throw new DOMException("Tela fechada.","AbortError");
                return retorno;
            }
        };
        try {
            await renderizar[pagina](ui);
        } catch (erro) {
            if (ativa() && erro.name !== "AbortError") {
                mensagem(carregando,erro.message || "Não foi possível carregar esta tela.","error");
                conteudo.append(botao("Tentar novamente",()=>abrir(pagina)));
                return true;
            }
        }
        carregando.remove();
        return true;
    }

    function encerrar() {
        fecharPagina();
        contexto = null;
        raiz.hidden = true;
    }

    return Object.freeze({preparar,abrir,fecharPagina,encerrar,nomePerfil:perfil=>perfis[perfil] || perfil});
})();
