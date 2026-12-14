"use strict";

const PREFIXO_CACHE = "pre-gd-spiltag-";

self.addEventListener("install", event => {

    event.waitUntil(self.skipWaiting());

});

self.addEventListener("activate", event => {

    event.waitUntil(

        caches.keys()
            .then(chaves => {

                return Promise.all(

                    chaves
                        .filter(chave =>
                            chave.startsWith(PREFIXO_CACHE)
                        )
                        .map(chave => caches.delete(chave))

                );

            })
            .then(() => self.clients.claim())

    );

});

self.addEventListener("fetch", event => {

    // Requisições externas seguem normalmente.
    if (event.request.method !== "GET") {
        return;
    }

    const url = new URL(event.request.url);

    if (url.origin !== self.location.origin) {
        return;
    }

    // Somente arquivos do próprio sistema.
    if (!url.href.startsWith(self.registration.scope)) {
        return;
    }

    // Prioriza sempre a versão online.
    event.respondWith(

        fetch(event.request, {
            cache: "no-store"
        })

    );

});
