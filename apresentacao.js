const APRESENTACAO = (() => {
    "use strict";

    const porId = id => document.getElementById(id);
    const dialogo = porId("apresentacao");
    const anterior = porId("slideAnterior");
    const seguinte = porId("slideSeguinte");
    const conteudo = porId("conteudoSlide");
    let slides = [];
    let indice = 0;

    function exibir(posicao) {
        if (!slides.length) return;
        indice = Math.min(slides.length - 1, Math.max(0, posicao));
        const slide = slides[indice];
        porId("tituloSlide").textContent = slide.titulo;
        porId("referenciaSlide").textContent = slide.referencia;
        porId("numeroSlide").textContent = (indice + 1) + " / " + slides.length;
        conteudo.replaceChildren();
        if (slide.setor) {
            conteudo.append(slide.ops ? RESULTADO.ops(slide.setor.opsEmAtraso) : RESULTADO.setor(slide.setor, slide.diario));
        }
        anterior.disabled = indice === 0;
        seguinte.disabled = indice === slides.length - 1;
        porId("slideAtual").scrollTop = 0;
    }

    function abrir(relatorio, codigo, tipo) {
        slides = relatorio.periodos.flatMap(periodo => {
            const diario = periodo.tipo === "DIARIO";
            const referencia = (diario ? "Diário · " : "Semanal · ") + RESULTADO.data(periodo.inicio) +
                (periodo.inicio === periodo.fim ? "" : " a " + RESULTADO.data(periodo.fim));
            return periodo.setores.flatMap(setor => {
                const base = {titulo: setor.nome, setor, tipo: periodo.tipo, diario, referencia};
                return setor.opsEmAtraso ? [base, {...base, ops: true}] : [base];
            });
        });
        if (!slides.length) slides = [{titulo:"Sem resultados", referencia:RESULTADO.data(relatorio.dataReuniao)}];
        const posicao = slides.findIndex(slide => slide.tipo === tipo && slide.setor?.codigo === codigo);
        if (!dialogo.open) dialogo.showModal();
        exibir(posicao);
        if (dialogo.requestFullscreen) dialogo.requestFullscreen().catch(() => {});
    }

    function fechar() {
        if (dialogo.open) dialogo.close();
        slides = [];
        conteudo.replaceChildren();
    }

    dialogo.addEventListener("close", () => {
        if (document.fullscreenElement === dialogo) document.exitFullscreen().catch(() => {});
        if (!dialogo.open) fechar();
    });
    anterior.addEventListener("click", () => exibir(indice - 1));
    seguinte.addEventListener("click", () => exibir(indice + 1));
    porId("fecharApresentacao").addEventListener("click", fechar);
    dialogo.addEventListener("keydown", evento => {
        if (evento.target.closest(".table-container")) return;
        const posicoes = {ArrowLeft: indice - 1, ArrowRight: indice + 1, Home: 0, End: slides.length - 1};
        if (Object.hasOwn(posicoes, evento.key)) {
            evento.preventDefault();
            exibir(posicoes[evento.key]);
        }
    });

    return Object.freeze({abrir, fechar});
})();
