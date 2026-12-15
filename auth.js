const AUTH = (() => {

    const CHAVE = "pre_gd_sessao";

    function obterSessao() {
        try {
            return JSON.parse(sessionStorage.getItem(CHAVE));
        } catch {
            limparSessao();
            return null;
        }
    }

    function salvarSessao(sessao) {
        sessionStorage.setItem(CHAVE, JSON.stringify(sessao));
        return sessao;
    }

    function limparSessao() {
        sessionStorage.removeItem(CHAVE);
    }

    async function entrar(matricula, senha, modo = "OPERACIONAL") {

        limparSessao();

        const sessao = await API.requisitar("entrar", {
            matricula: String(matricula).trim(),
            senha: senha,
            modo: modo
        });

        if (!sessao || !sessao.token || !sessao.usuario) {
            throw new Error("Sessão inválida.");
        }

        return salvarSessao(sessao);
    }

    async function requisitar(acao, dados = {}) {

        const sessao = obterSessao();

        if (!sessao || !sessao.token) {
            const erro = new Error("Entre para continuar.");
            erro.codigo = "SESSAO_INVALIDA";
            throw erro;
        }

        try {

            return await API.requisitar(
                acao,
                dados,
                sessao.token
            );

        } catch (erro) {

            if (erro.codigo === "SESSAO_INVALIDA") {
                limparSessao();
            }

            throw erro;
        }
    }

    async function validarSessao() {

        const sessao = obterSessao();

        if (!sessao || !sessao.token) {
            return null;
        }

        try {

            const retorno = await requisitar("sessao");

            return salvarSessao({
                token: sessao.token,
                usuario: retorno.usuario,
                modo: retorno.modo,
                expiraEm: retorno.expiraEm
            });

        } catch (erro) {

            if (erro.codigo === "SESSAO_INVALIDA") {
                return null;
            }

            throw erro;
        }
    }

    async function trocarSenha(atual, nova, confirmacao) {

        if (typeof nova !== "string" || nova.length === 0) {
            throw new Error("Informe a nova senha.");
        }

        if (nova.length > 256 || new TextEncoder().encode(nova).length > 256) {
            throw new Error("A nova senha deve ter até 256 bytes.");
        }

        if (nova !== confirmacao) {
            throw new Error("As senhas não coincidem.");
        }

        if (atual === nova) {
            throw new Error(
                "A nova senha deve ser diferente da atual."
            );
        }

        const retorno = await requisitar("trocarSenha", {
            atual: atual,
            nova: nova
        });

        limparSessao();

        return retorno;
    }

    async function sair() {

        try {

            if (obterSessao()) {
                await requisitar("sair");
            }

        } finally {
            limparSessao();
        }
    }

    function usuarioAtual() {
        return obterSessao()?.usuario || null;
    }

    function exigeTrocaSenha() {
        return usuarioAtual()?.trocarSenha === true;
    }

    return Object.freeze({
        entrar,
        sair,
        trocarSenha,
        validarSessao,
        obterSessao,
        limparSessao,
        usuarioAtual,
        exigeTrocaSenha,
        requisitar
    });

})();
