import { FundoGrafico } from "@/components/fundo-grafico"

/**
 * Boas-vindas do HTO com o SUS: tela de espera do painel e final do aviso da senha.
 * Os tamanhos seguem o espaço disponível (cqw/cqh). `atraso`: segundos até começar a entrar.
 */
export function BoasVindasSus({ atraso = 0 }: { atraso?: number }) {
  const em = (s: number) => ({ animationDelay: `${atraso + s}s` })
  return (
    <div className="absolute inset-0 overflow-hidden [container-type:size]">
      <div className="bv-efeito absolute inset-0" style={em(0)}><FundoGrafico forte /></div>
      <div className="relative flex h-full flex-col items-center justify-center gap-[3.5cqh] px-[5cqw] pb-[22cqh] text-center">
        <img src="/images/hto-20nova.png" alt="" className="bv-chega h-[14cqh] w-auto object-contain" style={em(0.4)} />
        <h2 className="bv-chega text-balance font-black font-space leading-[1.05] tracking-tight text-[#0B1F4D] text-[min(6.5cqw,12cqh)]" style={em(0.7)}>
          Seja bem-vindo(a)<br />ao <span className="text-primary">HTO Caxias</span>
        </h2>
        <p className="bv-abre rounded-full bg-primary px-10 py-3 font-black font-space text-white shadow-2xl shadow-primary/40 text-[min(3cqw,4.5cqh)]" style={em(0.5)}>Atendimento pelo SUS</p>
        <p className="bv-chega text-balance font-semibold leading-snug text-slate-600 text-[min(2.4cqw,3.6cqh)]" style={em(1.4)}>
          Saúde é direito de todos e dever do Estado.<br />O SUS é nosso: aqui você é atendido com respeito e cuidado.
        </p>
      </div>
      <style>{`
        .bv-efeito{opacity:0;animation:bv-surge 1.2s ease-out forwards}
        @keyframes bv-surge{to{opacity:1}}
        .bv-chega{opacity:0;animation:bv-chega .8s cubic-bezier(.2,.9,.3,1.2) forwards}
        @keyframes bv-chega{from{opacity:0;transform:translateY(34px) scale(.92)}to{opacity:1;transform:none}}
        .bv-abre{opacity:0;animation:bv-abre .8s cubic-bezier(.2,.9,.3,1.2) forwards}
        @keyframes bv-abre{from{opacity:0;transform:scale(.3,.8)}30%{opacity:1}to{opacity:1;transform:none}}
      `}</style>
    </div>
  )
}
