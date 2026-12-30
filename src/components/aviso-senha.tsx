import { BoasVindasSus } from "@/components/boas-vindas-sus"
import { FundoGrafico } from "@/components/fundo-grafico"

/** Aviso animado em tela cheia do painel: "já pegou sua senha?". */
export const AVISO_SENHA_DURACAO_MS = 22000

const TITULO = "Chegou agora? Já pegou sua senha?"
const FRASE = "Se não, dirija-se ao guichê ao lado da porta de vidro e retire a sua senha"

// cada passo acende junto com a cena; `em` é o segundo em que ele entra
const PASSOS = [
  { em: 3.5, texto: "Vá até o guichê" },
  { em: 6, texto: "Ao lado da porta de vidro" },
  { em: 9.4, texto: "Retire a sua senha" },
]

export function AvisoSenha() {
  return (
    <div role="status" className="as-tela fixed inset-0 z-20 flex flex-col overflow-hidden bg-white text-[#0B1F4D]">
      <FundoGrafico limpo />

      {/* título sendo escrito, letra por letra */}
      <h2 className="as-sai relative px-[4vw] pt-[8vh] text-balance text-center font-black font-space leading-tight tracking-tight text-[clamp(2.5rem,min(6vw,11vh),9rem)]">
        <span className="sr-only">{TITULO}</span>
        <span aria-hidden>
          {TITULO.split(" ").map((palavra, p, todas) => {
            const antes = todas.slice(0, p).join(" ").length + (p ? 1 : 0)
            return (
              <span key={p}>
                <span className="inline-block whitespace-nowrap">
                  {[...palavra].map((l, i) => (
                    <span key={i} className="as-letra" style={{ animationDelay: `${0.3 + (antes + i) * 0.07}s` }}>{l}</span>
                  ))}
                </span>{" "}
              </span>
            )
          })}
        </span>
      </h2>

      {/* passo a passo */}
      <ol className="relative mt-[4vh] grid shrink-0 grid-cols-3 gap-[1.5vw] px-[4vw]">
        {PASSOS.map((p, i) => (
          <li key={p.texto} className="as-passo-item flex items-center gap-[1vw] rounded-3xl bg-white p-[2vh] shadow-xl shadow-primary/15 ring-2 ring-primary/20" style={{ animationDelay: `${p.em}s, 12.8s`, "--dx": `${(1 - i) * 104}%` } as React.CSSProperties}>
            <span aria-hidden className="grid h-[8vh] w-[8vh] shrink-0 place-items-center rounded-2xl bg-primary font-black font-space text-white text-[4.5vh]">{i + 1}</span>
            <span className="text-balance font-black font-space leading-tight text-[clamp(1.25rem,min(2.2vw,4vh),3rem)]">{p.texto}</span>
          </li>
        ))}
      </ol>

      {/* cena: o boneco caminha até o guichê ao lado da porta de vidro */}
      <svg aria-hidden viewBox="0 0 1600 560" preserveAspectRatio="xMidYMax meet" className="as-vira-logo relative mt-[2vh] min-h-0 w-full flex-1">
        <line x1="0" y1="520" x2="1600" y2="520" stroke="#C9D8F5" strokeWidth="6" />

        {/* o guichê (x=1160 no desenho) fica no centro da tela (800) */}
        <g transform="translate(-360 0)">
        {/* porta de vidro */}
        <rect x="1330" y="110" width="200" height="410" rx="10" fill="#DBE7FD" stroke="#1E3A8A" strokeWidth="10" />
        <line x1="1430" y1="115" x2="1430" y2="515" stroke="#1E3A8A" strokeWidth="6" />
        <path d="M1352 250l50-90M1352 300l35-62M1455 440l50-90" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
        <rect x="1408" y="300" width="10" height="56" rx="5" fill="#1E3A8A" />
        <rect x="1442" y="300" width="10" height="56" rx="5" fill="#1E3A8A" />
        <text x="1430" y="90" textAnchor="middle" fontSize="34" fontWeight="700" fill="#1E3A8A">Porta de vidro</text>

        {/* guichê */}
        <rect x="1040" y="170" width="240" height="70" rx="20" fill="#1d4ed8" />
        <text x="1160" y="219" textAnchor="middle" fontSize="42" fontWeight="800" fill="#fff">GUICHÊ</text>
        <rect x="1060" y="240" width="14" height="140" fill="#1E3A8A" />
        <rect x="1246" y="240" width="14" height="140" fill="#1E3A8A" />
        <circle cx="1160" cy="300" r="34" fill="#0B1F4D" />
        <path d="M1105 380c0-70 110-70 110 0z" fill="#1d4ed8" />
        <rect x="1030" y="380" width="260" height="140" rx="14" fill="#1E3A8A" />
        {/* a senha sai quando o boneco chega */}
        <g className="as-senha">
          <rect x="962" y="270" width="110" height="70" rx="10" fill="#fff" stroke="#1d4ed8" strokeWidth="6" />
          <text x="1017" y="318" textAnchor="middle" fontSize="28" fontWeight="800" fill="#1d4ed8">SENHA</text>
        </g>

        {/* boneco */}
        <g className="as-anda">
          <g className="as-sobe" stroke="#0B1F4D" strokeWidth="30" strokeLinecap="round" fill="none">
            <line className="as-perna" x1="0" y1="390" x2="0" y2="505" />
            <line className="as-perna as-outra" x1="0" y1="390" x2="0" y2="505" />
            <line className="as-braco as-outra" x1="0" y1="290" x2="0" y2="380" strokeWidth="24" />
            <line x1="0" y1="290" x2="0" y2="390" stroke="#1d4ed8" strokeWidth="64" />
            <line className="as-braco as-pega" x1="0" y1="290" x2="0" y2="380" strokeWidth="24" />
            <circle cx="0" cy="210" r="46" fill="#0B1F4D" stroke="none" />
          </g>
        </g>
        </g>
      </svg>

      <p className="sr-only">{FRASE}.</p>
      <div className="h-[6vh] shrink-0" />

      {/* fechamento: a tela de boas-vindas surge sobre o mesmo fundo */}
      <BoasVindasSus atraso={13} />

      <style>{`
        /* transição: título sobe, cartões se juntam e viram a faixa do SUS, a cena sobe e vira o logo */
        .as-sai{animation:as-sai .7s ease-in 12.8s forwards}
        @keyframes as-sai{to{opacity:0;transform:translateY(-40px)}}
        .as-vira-logo{transform-origin:50% 0;animation:as-vira-logo 1s ease-in-out 12.8s forwards}
        @keyframes as-vira-logo{60%{opacity:.7}to{opacity:0;transform:translateY(-48vh) scale(.18)}}
        @keyframes as-junta{55%{opacity:1;transform:translate(var(--dx),0) scale(.8)}to{opacity:0;transform:translate(var(--dx),14vh) scale(.5)}}
        /* o boneco estica o braço, pega a senha e traz para junto de si */
        .as-braco.as-pega{animation:as-passo .8s ease-in-out 1s 10 alternate-reverse,as-pega 2.2s ease-in-out 9.8s forwards}
        @keyframes as-pega{0%{transform:rotate(0)}45%,60%{transform:rotate(-92deg)}100%{transform:rotate(-45deg)}}
        .as-tela{animation:as-entra ${AVISO_SENHA_DURACAO_MS}ms ease-in-out forwards}
        @keyframes as-entra{0%,95%{opacity:1}100%{opacity:0}}
        .as-letra{opacity:0;animation:as-letra .25s ease-out forwards}
        @keyframes as-letra{from{opacity:0;filter:blur(6px)}to{opacity:1;filter:none}}
        .as-passo-item{opacity:0;animation:as-passo-item .7s cubic-bezier(.2,.9,.3,1.3) forwards,as-junta 1s ease-in-out forwards}
        @keyframes as-passo-item{from{opacity:0;transform:translateY(40px) scale(.9)}to{opacity:1;transform:none}}
        .as-anda{transform:translateX(890px);animation:as-anda 8s linear 1s both}
        @keyframes as-anda{from{transform:translateX(150px)}to{transform:translateX(890px)}}
        .as-perna{transform-origin:0 390px;animation:as-passo .8s ease-in-out 1s 10 alternate}
        .as-braco{transform-origin:0 290px;animation:as-passo .8s ease-in-out 1s 10 alternate-reverse}
        .as-outra{animation-direction:alternate-reverse}
        .as-braco.as-outra{animation-direction:alternate}
        @keyframes as-passo{from{transform:rotate(28deg)}to{transform:rotate(-28deg)}}
        .as-sobe{animation:as-sobe .4s ease-in-out 1s 20 alternate}
        @keyframes as-sobe{to{transform:translateY(-12px)}}
        .as-senha{opacity:0;animation:as-senha .7s cubic-bezier(.2,.9,.3,1.4) 9.1s forwards,as-leva 1s ease-in-out 11.1s forwards}
        @keyframes as-leva{from{transform:none}to{transform:translate(-45px,50px)}}
        @keyframes as-senha{from{opacity:0;transform:translateY(60px)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion:reduce){.as-anda,.as-perna,.as-braco,.as-sobe{animation:none}.as-letra,.as-senha{animation:none;opacity:1}.as-passo-item{animation:as-sai .1s 12.8s forwards;opacity:1}}
      `}</style>
    </div>
  )
}
