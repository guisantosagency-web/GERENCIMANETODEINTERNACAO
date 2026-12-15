// Service worker do Painel de Chamada (escopo /painel).
// Existe para o painel poder ser instalado como app na tela inicial da TV.
// Não guarda nada em cache: o painel sempre carrega a versão atual do sistema.
// Se a internet cair ao abrir o app, mostra um aviso e tenta de novo sozinho.

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()))

const PAGINA_OFFLINE = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="15"><title>Painel de Chamada</title></head>
<body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#020617;color:#94a3b8;font-family:sans-serif;text-align:center">
<div><h1 style="color:#fff;font-size:3rem;margin:0">Painel de Chamada</h1>
<p style="font-size:1.5rem">Sem conexão com o sistema. Tentando novamente...</p></div></body></html>`

self.addEventListener("fetch", event => {
  if (event.request.mode !== "navigate") return
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(PAGINA_OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })
    )
  )
})
