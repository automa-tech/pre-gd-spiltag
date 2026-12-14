const API = Object.freeze({

    async requisitar(acao, dados = {}, token = null) {

        const solicitacao = {
            acao: acao,
            dados: dados
        };

        if (token) {
            solicitacao.token = token;
        }

        const controller = new AbortController();

        const timeout = setTimeout(() => {
            controller.abort();
        }, 120000);

        try {

            const resposta = await fetch(CONFIG.API_URL, {
                method: "POST",
                headers: {
                    "Content-Type": "text/plain;charset=UTF-8"
                },
                body: JSON.stringify(solicitacao),
                redirect: "follow",
                cache: "no-store",
                signal: controller.signal
            });

            if (!resposta.ok) {
                throw new Error(
                    "Servidor indisponível. Código: " + resposta.status
                );
            }

            const conteudo = await resposta.text();

            let retorno;

            try {
                retorno = JSON.parse(conteudo);
            } catch {
                throw new Error(
                    "O servidor retornou uma resposta inválida."
                );
            }

            if (retorno.ok !== true) {

                const erro = new Error(
                    retorno.mensagem || "Não foi possível concluir a operação."
                );

                erro.codigo = retorno.codigo || "ERRO_API";

                throw erro;
            }

            return retorno.resultado;

        } catch (erro) {

            if (erro.name === "AbortError") {
                throw new Error(
                    "Tempo limite de comunicação excedido."
                );
            }

            if (erro instanceof TypeError) {
                throw new Error(
                    "Falha de comunicação com o servidor. Verifique sua conexão."
                );
            }

            throw erro;

        } finally {
            clearTimeout(timeout);
        }
    }

});
